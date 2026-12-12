import { describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { anthropicDialogue, safetyOf } from "./dialogue-anthropic";
import type { Turn } from "./chat-store";
import { parseObservation, selectPlan, type Observation } from "./dialogue-state";
import { replyIssues, runDialogue, type DialogueTransport } from "./dialogue-engine";
import { LISTEN_STYLE, writerPrompt } from "./dialogue-prompts";

function observation(turns: Turn[], changes: Partial<Observation> = {}): Observation {
  const topic = { turn: turns.length - 1, quote: turns.at(-1)!.text };
  return { topic, intent: "elaborating", newDetail: topic, facts: [topic], feelings: [], signals: [], followUp: null, bridge: null, safety: { level: "none", evidence: null }, ...changes };
}
const m = (text: string): Turn => ({ role: "me", text });
const b = (text: string): Turn => ({ role: "bot", text });
const candidate = (turns: Turn[], text = "최근 계기가 있었어요?") => ({ text, basis: { turn: turns.length - 1, quote: turns.at(-1)!.text }, alreadyAskedOrAnswered: false });

describe("근거와 대화 행동", () => {
  it("bot의 추측과 원문에 없는 인용을 사용자 사실로 받아들이지 않는다", () => {
    const turns = [m("피곤해요"), b("잠을 못 주무셨군요"), m("잠은 잘 잤어요")];
    expect(() => parseObservation(observation(turns, { facts: [{ turn: 1, quote: "잠을 못" }] }), turns)).toThrow("ungrounded");
    expect(() => parseObservation(observation(turns, { feelings: [{ turn: 2, quote: "우울해요" }] }), turns)).toThrow("ungrounded");
    expect(() => parseObservation(observation(turns, { newDetail: { turn: 0, quote: "피곤해요" } }), turns)).toThrow("stale");
  });
  it("이미 질문한 내용이나 답한 내용은 재질문하지 않는다", () => {
    const turns = [m("동료와 멀어졌어요"), b("최근 계기가 있었어요?"), m("그제 다퉜어요"), b("마음에 남았겠어요."), m("응")];
    const o = observation(turns, { intent: "acknowledging", newDetail: null, followUp: candidate(turns) });
    expect(selectPlan(o, turns).action).toBe("acknowledge");
    o.followUp = { ...candidate(turns, "언제 다투셨어요?"), alreadyAskedOrAnswered: true };
    expect(selectPlan(o, turns).action).toBe("acknowledge");
  });
  it("직전 질문에는 듣는 반응을 하고 새 장면에는 말을 열어 준다", () => {
    const turns = [m("관계가 어려워요"), b("어떤 관계예요?"), m("동료 사이요")];
    expect(selectPlan(observation(turns, { followUp: candidate(turns) }), turns).action).toBe("acknowledge");
    turns.push(b("함께 일하는 사이라 신경 쓰이겠어요."), m("예전에는 같이 밥도 먹었어요"));
    expect(selectPlan(observation(turns, { followUp: candidate(turns) }), turns).action).toBe("invite");
  });
  it("동의 한 번은 마무리가 아니며 반복·마무리와 구별한다", () => {
    const turns = [m("응")];
    expect(selectPlan(observation(turns, { intent: "acknowledging", newDetail: null }), turns).action).toBe("acknowledge");
    expect(selectPlan(observation(turns, { intent: "repeating", newDetail: null }), turns).action).toBe("bridge");
    expect(selectPlan(observation(turns, { intent: "closing_topic", newDetail: null }), turns).action).toBe("bridge");
    expect(selectPlan(observation(turns, { intent: "ending", newDetail: null }), turns).action).toBe("close");
  });
  it("안전 확인은 질문 빈도와 화제 마무리보다 우선한다", () => {
    const turns = [b("무슨 일이 있었어요?"), m("지금 혼자 있는데 버틸 수 있을지 모르겠어요")];
    const o = observation(turns, { intent: "closing_topic", safety: { level: "check", evidence: { turn: 1, quote: turns[1].text } } });
    expect(selectPlan(o, turns).action).toBe("safety_check");
    o.safety.level = "urgent";
    expect(selectPlan(o, turns).action).toBe("safety_support");
    expect(() => parseObservation({ ...o, safety: { level: "urgent", evidence: null } }, turns)).toThrow("ungrounded-safety");
  });
  it("듣는 쪽(listen · 마음 산책): 최근 세 답에 질문이 하나라도 있으면 묻지 않고 받아 준다 · 안전 확인은 그대로", () => {
    const turns = [m("관계가 어려워요"), b("어떤 관계예요?"), m("동료 사이요"), b("함께 일하는 사이라 신경 쓰이겠어요."), m("예전에는 같이 밥도 먹었어요")];
    const o = observation(turns, { followUp: candidate(turns) });
    expect(selectPlan(o, turns).action).toBe("invite");
    expect(selectPlan(o, turns, { listen: true }).action).toBe("acknowledge");
    const fresh = [m("요즘 학교가 힘들어요")];
    expect(selectPlan(observation(fresh, { followUp: candidate(fresh) }), fresh, { listen: true }).action).toBe("invite");
    const risky = observation(turns, { safety: { level: "check", evidence: { turn: 4, quote: turns[4].text } } });
    expect(selectPlan(risky, turns, { listen: true }).action).toBe("safety_check");
  });
  it("듣는 쪽 말투 지시는 listen 일 때만 작성 프롬프트에 붙는다", () => {
    const turns = [m("요즘 학교가 힘들어요")];
    const o = observation(turns), p = selectPlan(o, turns);
    expect(writerPrompt("noeul", 12, o, p, { listen: true })).toContain(LISTEN_STYLE);
    expect(writerPrompt("noeul", 12, o, p)).not.toContain(LISTEN_STYLE);
  });
  it("직접 요청한 조언만 제안으로 선택한다", () => {
    const turns = [m("어떻게 해보면 좋을까요?")];
    expect(selectPlan(observation(turns, { intent: "asking_advice" }), turns).action).toBe("offer");
  });
});

describe("15턴 대화 정책 회귀 — 관찰 결과를 입력해 흐름 검증", () => {
  it("새 정보는 계속 듣고 질문을 교대하며, 마무리 후 실제 이전 화제로 연결한다", () => {
    const turns: Turn[] = [];
    const rows: [string, Observation["intent"], string | null, string, string][] = [
      ["오늘 따뜻하게 입었어요", "new_topic", null, "따뜻하게 챙겨 입으셨네요.", "acknowledge"],
      ["주말에는 친구를 만나기로 했어요", "new_topic", "어떤 약속이에요?", "반가운 약속이네요. 어떤 약속이에요?", "invite"],
      ["그냥 밥 먹으려고요", "answering", null, "편하게 밥 먹으며 수다 떨면 좋겠네요.", "acknowledge"],
      ["요즘 인간관계가 마음 같지 않아", "new_topic", "어떤 관계가 마음에 걸리세요?", "마음이 복잡하겠어요. 어떤 관계가 마음에 걸리세요?", "invite"],
      ["동료관계도 소원해진 것 같고", "elaborating", "최근 계기가 있었어요?", "매일 마주치는 사이라 신경이 쓰이겠어요.", "acknowledge"],
      ["인사해도 대답을 안 해요", "elaborating", "최근 계기가 있었어요?", "먼저 인사했는데 머쓱하셨겠어요. 최근 계기가 있었어요?", "invite"],
      ["지난주 회의 때 다퉜어요", "answering", null, "회의 뒤로 달라져서 더 마음에 걸리겠어요.", "acknowledge"],
      ["예전엔 점심도 같이 먹었는데", "elaborating", "지금은 점심시간을 어떻게 보내세요?", "예전 모습이 떠오르겠어요. 지금은 점심시간을 어떻게 보내세요?", "invite"],
      ["혼자 산책해요", "answering", null, "점심에는 잠깐 혼자 걸으며 쉬시는 거네요.", "acknowledge"],
      ["응", "acknowledging", null, "네, 천천히 듣고 있어요.", "acknowledge"],
      ["그냥 같은 생각만 하게 돼요", "repeating", null, "그 얘긴 잠깐 쉬어도 돼요. 아까 친구 만날 약속도 하셨죠.", "bridge"],
      ["친구랑 맛있는 거 먹으려고요", "new_topic", "먹고 싶은 게 있어요?", "맛있는 한 끼 기대되네요. 먹고 싶은 게 있어요?", "invite"],
      ["파스타요", "answering", null, "오, 파스타 좋죠. 편하게 즐길 시간이 되면 좋겠어요.", "acknowledge"],
      ["관계 얘기는 이제 그만할래요", "closing_topic", null, "네, 그 얘기는 여기까지 해요. 다른 얘기도 편하게요.", "bridge"],
      ["오늘은 이만 갈게요", "ending", null, "네, 오늘 이야기 나눠 주셔서 고마워요.", "close"],
    ];
    for (const [text, intent, question, reply, action] of rows) {
      turns.push(m(text));
      const newDetail = ["acknowledging", "repeating", "closing_topic", "ending"].includes(intent) ? null : { turn: turns.length - 1, quote: text };
      const o = observation(turns, { intent, newDetail, followUp: question ? candidate(turns, question) : null, bridge: intent === "repeating" ? { turn: 2, quote: "주말에는 친구를 만나기로 했어요" } : null });
      const verified = parseObservation(o, turns);
      const plan = selectPlan(verified, turns);
      expect(plan.action, text).toBe(action);
      expect(replyIssues({ text: reply, complete: true }, plan, turns), text).toEqual([]);
      turns.push(b(reply));
    }
  });
});

describe("분리된 생성 경로", () => {
  it("긴 답을 자르지 않고 같은 행동·질문을 유지해 전체를 다시 작성한다", async () => {
    const turns = [m("동료 사이가 멀어졌어요")];
    const o = observation(turns, { followUp: candidate(turns) });
    const transport: DialogueTransport = {
      observe: vi.fn().mockResolvedValue({ text: JSON.stringify(o), complete: true }),
      write: vi.fn().mockResolvedValueOnce({ text: "많이 속상하셨겠어요. " + "긴 설명을 덧붙입니다. ".repeat(10), complete: true }).mockResolvedValueOnce({ text: "동료와 멀어진 게 마음에 걸리시죠.", complete: true }),
    };
    const r = await runDialogue(transport, turns, "peer", 11);
    expect("reply" in r && r.reply.endsWith("최근 계기가 있었어요?")).toBe(true);
    expect(transport.write).toHaveBeenCalledTimes(2);
    expect(vi.mocked(transport.write).mock.calls[1][0]).toContain("선택한 행동과 질문을 유지");
  });
  it("질문은 생성기에 맡기지 않고 검증된 계획에서 정확히 한 번 조립한다", async () => {
    const turns = [m("동료 사이가 멀어졌어요")];
    const o = observation(turns, { followUp: candidate(turns) });
    const transport: DialogueTransport = {
      observe: async () => ({ text: JSON.stringify(o), complete: true }),
      write: vi.fn().mockResolvedValue({ text: "계속 마음에 걸렸겠어요.", complete: true }),
    };
    const result = await runDialogue(transport, turns, "peer", 11);
    expect(result).toHaveProperty("reply", "계속 마음에 걸렸겠어요. 최근 계기가 있었어요?");
    expect(transport.write).toHaveBeenCalledTimes(1);
  });
  it("화제 중단에서는 질문 없이 다른 이야기를 할 공간을 붙인다", async () => {
    const turns = [m("이 얘기는 그만할래요")];
    const o = observation(turns, { intent: "closing_topic", newDetail: null });
    const transport: DialogueTransport = {
      observe: async () => ({ text: JSON.stringify(o), complete: true }),
      write: vi.fn().mockResolvedValue({ text: "네, 그 얘기는 여기까지 해요.", complete: true }),
    };
    const result = await runDialogue(transport, turns, "peer", 11);
    expect(result).toHaveProperty("reply", "네, 그 얘기는 여기까지 해요. 다른 이야기도 편하게 해주세요.");
  });
  it("미완성·누락된 질문·최근 답변 반복은 재작성 대상이다", () => {
    const turns = [m("오늘 힘들었어요"), b("많이 힘드셨겠어요."), m("응")];
    const p = selectPlan(observation(turns, { followUp: candidate(turns) }), turns);
    expect(replyIssues({ text: "많이 힘드셨겠어요.", complete: true }, p, turns)).toContain("missing-planned-question");
    expect(replyIssues({ text: "많이 힘드셨겠어요.", complete: true }, p, turns)).toContain("repeated-reply");
    expect(replyIssues({ text: "지금은", complete: false }, p, turns)).toContain("incomplete");
  });
  it("검증 실패를 짧은 공감으로 위장하지 않는다", async () => {
    const turns = [m("어려워요")];
    const transport: DialogueTransport = { observe: async () => ({ text: JSON.stringify(observation(turns)), complete: true }), write: vi.fn().mockResolvedValue({ text: "길게 ".repeat(100), complete: true }) };
    await expect(runDialogue(transport, turns, "peer", 11)).rejects.toThrow("reply-validation-failed");
    expect(transport.write).toHaveBeenCalledTimes(2);
  });
  it("현재 위험이면 일반 문장 생성을 건너뛴다", async () => {
    const turns = [m("지금 위험해요")];
    const o = observation(turns, { safety: { level: "urgent", evidence: { turn: 0, quote: "지금 위험해요" } } });
    const transport: DialogueTransport = { observe: async () => ({ text: JSON.stringify(o), complete: true }), write: vi.fn() };
    expect(await runDialogue(transport, turns, "peer", 11)).toHaveProperty("risk", true);
    expect(transport.write).not.toHaveBeenCalled();
  });
  it("관찰 JSON 오류는 한 번만 재시도하고 원문 근거가 없으면 중단한다", async () => {
    const turns = [m("오늘은 좋아요")];
    const transport: DialogueTransport = { observe: vi.fn().mockResolvedValue({ text: "{}", complete: true }), write: vi.fn() };
    await expect(runDialogue(transport, turns, "peer", 11)).rejects.toThrow("observation-validation-failed");
    expect(transport.observe).toHaveBeenCalledTimes(2);
    expect(transport.write).not.toHaveBeenCalled();
  });
});

describe("빠른 관찰 + 안전 신호면 강한 모델로 다시 관찰(escalate)", () => {
  const msg = (level: string) => ({ content: [{ type: "text", text: JSON.stringify({ safety: { level } }) }], stop_reason: "end_turn" });
  const apiWith = (...levels: string[]) => { // escalate 없는 기본 경로용
    const create = vi.fn();
    for (const l of levels) create.mockResolvedValueOnce(l === "broken" ? { content: [{ type: "text", text: "{" }], stop_reason: "end_turn" } : msg(l));
    return { api: { messages: { create } } as unknown as Anthropic, create };
  };
  const models = { observe: "fast", write: "strong", escalate: "strong" };
  /** 강한 모델은 처음부터 같이 띄운다 — 호출 순서: strong, fast */
  const apiBoth = (fast: string, strong: string) => {
    const create = vi.fn((params: { model: string }, opts: { signal?: AbortSignal }) => {
      const level = params.model === "fast" ? fast : strong;
      if (level === "broken") return Promise.resolve({ content: [{ type: "text", text: "{" }], stop_reason: "end_turn" });
      if (level === "fail") return Promise.reject(new Error("down"));
      return new Promise((res, rej) => {
        const t = setTimeout(() => res(msg(level)), params.model === "fast" ? 1 : 20);
        opts.signal?.addEventListener("abort", () => { clearTimeout(t); rej(new Anthropic.APIUserAbortError()); });
      });
    });
    return { api: { messages: { create } } as unknown as Anthropic, create };
  };
  it("평범한 대화(none)는 빠른 관찰을 쓰고 강한 관찰은 취소한다", async () => {
    const { api, create } = apiBoth("none", "urgent");
    const d = await anthropicDialogue(api, models).observe("sys", [{ role: "me", text: "피곤해요" }]);
    expect(create.mock.calls.map((c) => c[0].model).sort()).toEqual(["fast", "strong"]);
    expect(safetyOf(d.text)).toBe("none");
    const strongOpts = create.mock.calls.find((c) => c[0].model === "strong")![1];
    expect(strongOpts.signal?.aborted).toBe(true);
  });
  it.each(["check", "urgent", "broken", "fail"])("빠른 관찰이 %s 이면 강한 모델의 판단을 쓴다", async (first) => {
    const { api } = apiBoth(first, "urgent");
    const d = await anthropicDialogue(api, models).observe("sys", [{ role: "me", text: "…" }]);
    expect(safetyOf(d.text)).toBe("urgent");
  });
  it("escalate 가 없으면(운영 기본) 한 번만 관찰한다", async () => {
    const { api, create } = apiWith("check");
    await anthropicDialogue(api).observe("sys", [{ role: "me", text: "…" }]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].model).toBe("claude-sonnet-5");
  });
});

describe("AI 가 겪은 척하는 경험담은 다시 쓰게 한다(2026-12-12)", () => {
  const plan = { action: "acknowledge" as const, question: null, bridge: null, reason: "t" };
  const turns = [m("학부모 민원 때문에 지쳤어요")];
  const issues = (text: string) => replyIssues({ text, complete: true }, plan, turns);
  it.each([
    "학부모 민원 때문에 지치셨겠어요. 저도 그런 일 겪으면 기운 쭉 빠지더라고요.",
    "많이 지치셨겠어요, 저도 그런 날 있었어요.",
    "제 경험으로는 그럴 때 잠깐 쉬는 게 도움이 됐어요.",
    "저 같은 경우엔 산책을 했어요.",
  ])("경험담: %s", (text) => expect(issues(text)).toContain("self-experience"));
  it.each([
    "많이 지치셨겠어요. 들으면서 저도 마음이 쓰이네요.",
    "그런 날 있죠. 오늘은 정말 길었겠어요.",
    "저도 응원할게요, 천천히 이야기해 주세요.",
  ])("공감은 그대로: %s", (text) => expect(issues(text)).not.toContain("self-experience"));
  it("인물 말투에 경험담을 시키는 문구가 없다", async () => {
    const { CHARACTERS } = await import("./characters");
    for (const c of CHARACTERS) {
      const tone = c.persona.split("\n").find((l) => l.startsWith("말투:")) ?? "";
      expect(tone).not.toMatch(/저도 그런 날 있었어요|제 경험으로는/);
    }
  });
});
