import Anthropic from "@anthropic-ai/sdk";
import type { Turn } from "./chat-store";
import { OBSERVATION_SCHEMA } from "./dialogue-state";
import type { DialogueTransport, Draft } from "./dialogue-engine";

function draft(message: Anthropic.Message): Draft {
  return { text: message.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim(), complete: message.stop_reason === "end_turn" };
}
function messagesFor(turns: Turn[]): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [];
  for (const turn of turns) {
    const role = turn.role === "me" ? "user" : "assistant";
    if (!messages.length && role === "assistant") continue;
    const last = messages.at(-1);
    if (last?.role === role) last.content = `${last.content}\n${turn.text}`;
    else messages.push({ role, content: turn.text });
  }
  return messages;
}
/** 사용량 재기(프리뷰 전용 · 2026-12-12 사용자 "해" — 한 번 답에 드는 비용을 실측) — 토큰 수만, 대화 글은 담지 않는다 */
export interface UsageRow { stage: "observe" | "observe-strong" | "write"; model: string; input: number; output: number; cacheRead: number; cacheWrite: number }
export type Meter = (row: UsageRow) => void;
async function requestDraft(stage: "observe" | "write", request: () => Promise<Anthropic.Message>, meter?: { fn: Meter; stage: UsageRow["stage"] }): Promise<Draft> {
  try {
    const message = await request();
    const u = message.usage;
    meter?.fn({ stage: meter.stage, model: message.model, input: u?.input_tokens ?? 0, output: u?.output_tokens ?? 0, cacheRead: u?.cache_read_input_tokens ?? 0, cacheWrite: u?.cache_creation_input_tokens ?? 0 });
    return draft(message);
  }
  catch (error) {
    if (error instanceof Anthropic.APIUserAbortError) throw error; // 일부러 취소한 강한 관찰 — 실패로 남기지 않는다
    const kind = error instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : error instanceof Anthropic.APIError ? `http-${error.status ?? "unknown"}` : "transport";
    console.warn("[dialogue] request failed", stage, kind);
    throw error;
  }
}
/**
 * 모델 — 기본은 지금처럼 둘 다 claude-sonnet-5.
 * 2026-12-12 마음 산책 시험(사용자 "답변 시간이 너무 길어" · 프리뷰 실측 7~10초): 빠른 모델 조합을 비교하려고 고를 수 있게 했다.
 * 2026-12-12 위험 문장 16개 × 2회 비교: 하이쿠 관찰은 위험을 놓치진 않았지만(놓친 것 0) 급한 위험을 '확인 질문'으로 낮춰 본 일이 있었다
 *   (편지를 써 두고 주말에 정리하겠다 · 전부 끝내고 싶다 · 살 이유를 모르겠다). → escalate: 빠른 관찰이 안전 신호(check·urgent)를 보이거나
 *   읽을 수 없으면 강한 모델의 관찰을 쓴다. 평범한 대화만 빠르고, 위험한 순간은 지금과 같은 판단.
 *   차례로 부르면 위험한 순간만 5초쯤 더 늦어져(31문장 실측 중간값 10초 → 15초), 강한 모델 관찰을 처음부터 같이 띄워 두고
 *   빠른 관찰이 none 이면 취소한다 — 위험한 순간도 지금(강한 모델만)과 같은 빠르기. 관찰 비용은 최대 두 배.
 */
export interface DialogueModels { observe: string; write: string; escalate?: string }
/** 소네트만(예전 운영 기본) — anthropicDialogue 를 모델 없이 부르면 이것 */
export const DEFAULT_MODELS: DialogueModels = { observe: "claude-sonnet-5", write: "claude-sonnet-5" };
/** 운영(2026-12-12 사용자 승인): 관찰은 하이쿠, 안전 신호가 보이면 소네트 판단 · 답 쓰기는 소네트 */
export const FAST_SAFE_MODELS: DialogueModels = { observe: "claude-haiku-5-5", write: "claude-sonnet-5", escalate: "claude-sonnet-5" };
/** 관찰 JSON 의 safety.level — 못 읽으면 "unknown"(다시 관찰) */
export function safetyOf(text: string): string {
  try {
    const level = (JSON.parse(text) as { safety?: { level?: unknown } })?.safety?.level;
    return typeof level === "string" ? level : "unknown";
  } catch { return "unknown"; }
}
/** meter 가 있으면 토큰 수를 알려 주고, 강한 관찰도 취소하지 않고 끝까지 받아 잰다(가장 비싼 경우 = 위쪽 끝) */
export function anthropicDialogue(api: Anthropic, models: DialogueModels = DEFAULT_MODELS, meter?: Meter): DialogueTransport {
  const observeWith = (model: string, system: string, turns: Turn[], signal?: AbortSignal, stage: UsageRow["stage"] = "observe") => requestDraft("observe", () => api.messages.create({
    model, max_tokens: 1800, system,
    messages: [{ role: "user", content: JSON.stringify(turns.map((t, i) => ({ turn: i, ...t }))) }],
    output_config: { format: { type: "json_schema", schema: OBSERVATION_SCHEMA } },
  }, { timeout: 35000, maxRetries: 0, signal }), meter && { fn: meter, stage });
  return {
    async observe(system, turns) {
      if (!models.escalate || models.escalate === models.observe) return observeWith(models.observe, system, turns);
      const stop = new AbortController();
      const strong = observeWith(models.escalate, system, turns, meter ? undefined : stop.signal, "observe-strong");
      let first: Draft | null = null;
      try { first = await observeWith(models.observe, system, turns); } catch { /* 빠른 관찰이 실패하면 강한 관찰을 기다린다 */ }
      if (first?.complete && safetyOf(first.text) === "none") {
        if (meter) { await strong.catch(() => undefined); return first; } // 재는 중엔 끝까지 받아 비용을 잰다
        strong.catch(() => undefined); // 취소한 요청의 실패는 버린다
        stop.abort();
        return first;
      }
      return strong;
    },
    async write(system, turns) {
      return requestDraft("write", () => api.messages.create({ model: models.write, max_tokens: 400, system, messages: messagesFor(turns) }, { timeout: 20000, maxRetries: 0 }), meter && { fn: meter, stage: "write" });
    },
  };
}
