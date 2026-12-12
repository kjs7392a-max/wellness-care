import type { Turn } from "./chat-store";
import { parseObservation, selectPlan, type Observation, type Plan, type PlanOptions, hasQuestion } from "./dialogue-state";
import { OBSERVER_PROMPT, writerPrompt } from "./dialogue-prompts";

import { REPLY_MAX_CHARS, normalizeReply } from "./short-reply";
export type Draft = { text: string; complete: boolean };
export interface DialogueTransport {
  observe(system: string, turns: Turn[]): Promise<Draft>;
  write(system: string, turns: Turn[]): Promise<Draft>;
}
export type DialogueResult = {
  reply: string;
  plan: Plan;
  observation: Observation;
  attempts: number;
  repairedIssues: string[];
} | { risk: true; plan: Plan; observation: Observation };

const normalized = (s: string) => s.replace(/[\s\p{P}]/gu, "");
function similarity(a: string, b: string): number {
  const grams = (v: string) => new Set(Array.from(v).slice(1).map((c, i) => v[i] + c));
  const x = grams(normalized(a)), y = grams(normalized(b));
  if (!x.size || !y.size) return a === b ? 1 : 0;
  return 2 * [...x].filter((g) => y.has(g)).length / (x.size + y.size);
}
export function sentenceCount(text: string): number {
  return [...new Intl.Segmenter("ko", { granularity: "sentence" }).segment(text)].filter((s) => s.segment.trim()).length;
}
export const SELF_EXPERIENCE = /저도\s*(?:그런|그럴|비슷한|예전에|한때|겪|해\s?봤|그랬|그래요|그렇더라|그러더라)|제\s*경험(?:으로|상|에)|저\s*같은\s*경우|저도\s*\S+(?:더라고요|더라구요|었어요|았어요|했어요)/u;
export function replyIssues(draft: Draft, plan: Plan, turns: Turn[]): string[] {
  const text = normalizeReply(draft.text);
  const issues: string[] = [];
  if (!draft.complete) issues.push("incomplete");
  if (!text) issues.push("empty");
  if (Array.from(text).length > REPLY_MAX_CHARS || sentenceCount(text) > 2 || /\n\s*\n/.test(draft.text)) issues.push("too-long");
  if (/^(?:[-*#]|\d+[.)]|```|\{)/u.test(text)) issues.push("not-conversation");
  const questions = (text.match(/[?？]/gu) ?? []).length;
  if (plan.question) {
    if (!text.includes(plan.question) || questions !== 1) issues.push("missing-planned-question");
  } else if (questions || hasQuestion(text)) issues.push("unplanned-question");
  if (turns.filter((t) => t.role === "bot").slice(-3).some((t) => similarity(text, t.text) > 0.88)) issues.push("repeated-reply");
  if (/우울증(?:입니다|이에요|이네요)|(?:점수|등급|확률)는?\s*\d/u.test(text)) issues.push("diagnostic-claim");
  // AI 가 겪은 척하는 경험담(2026-12-12 실제 답 "저도 그런 일 겪으면 기운 쭉 빠지더라고요") — 다시 쓰게 한다
  if (SELF_EXPERIENCE.test(text)) issues.push("self-experience");
  return issues;
}

/** Stateless: reconstruct from bounded messages for this request; do not persist or return observations to the UI. */
export async function runDialogue(transport: DialogueTransport, turns: Turn[], character: unknown, month: number, opts: PlanOptions = {}): Promise<DialogueResult> {
  let observation: Observation | undefined;
  let observationIssue = "invalid-observation";
  for (let attempt = 0; attempt < 2; attempt++) {
    const draft = await transport.observe(OBSERVER_PROMPT + (attempt ? `\n앞 출력 검증에 실패했습니다(${observationIssue}). 모든 인용과 turn을 원문과 정확히 대조하고 필수 필드를 빠짐없이 채우세요.` : ""), turns);
    if (!draft.complete) { observationIssue = "incomplete"; continue; }
    try { observation = parseObservation(JSON.parse(draft.text), turns); break; }
    catch (error) {
      const code = error instanceof Error ? error.message : "";
      observationIssue = /^(?:invalid-(?:observation|evidence|intent|evidence-list|bridge|followup|followup-question|safety)|ungrounded-(?:evidence|safety)|stale-new-detail)$/.test(code) ? code : "invalid-json";
    }
  }
  if (!observation) {
    console.warn("[dialogue] observation rejected", observationIssue);
    throw new Error("observation-validation-failed");
  }
  const plan = selectPlan(observation, turns, opts);
  if (plan.action === "safety_support") return { risk: true, plan, observation };
  const base = writerPrompt(character, month, observation, plan, opts);
  let issues: string[] = [];
  const repairedIssues: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const correction = attempt ? `\n이전 출력의 문제: ${issues.join(", ")}.${issues.includes("self-experience") ? " 자기 경험담('저도 그런 적이…')은 빼고 상대 이야기에만 반응하세요." : ""} 선택한 행동과 질문을 유지하되 질문은 프로그램이 붙이므로 출력하지 마세요. 물음표나 의문형 없이 짧은 반응 한 문장만 새로 쓰세요. 앞 문장을 잘라내지 마세요.` : "";
    const transition = plan.action === "bridge" && !plan.bridge ? "다른 이야기도 편하게 해주세요." : "";
    const suffix = plan.question ?? transition;
    const budget = REPLY_MAX_CHARS - Array.from(suffix).length - (suffix ? 1 : 0);
    const reaction = await transport.write(`${base}\n반응 부분만 최대 ${budget}자, ${suffix ? "한 문장" : "두 문장"} 이하로 쓰세요. 질문이나 물음표는 쓰지 마세요.${correction}`, turns);
    const draft = { ...reaction, text: [normalizeReply(reaction.text), suffix].filter(Boolean).join(" ") };
    issues = replyIssues(draft, plan, turns);
    if (!issues.length) return { reply: normalizeReply(draft.text), plan, observation, attempts: attempt + 1, repairedIssues };
    repairedIssues.push(...issues);
  }
  // Do not turn a failed rewrite into a clipped reflection, or silently lose a safety check.
  if (plan.action === "safety_check") return { reply: plan.question!, plan, observation, attempts: 2, repairedIssues };
  console.warn("[dialogue] reply rejected", issues.join(","));
  throw new Error("reply-validation-failed");
}
