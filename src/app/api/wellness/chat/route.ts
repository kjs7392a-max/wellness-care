import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { riskLevel, RISK_REPLY } from "@/features/wellness/risk";
import { HISTORY_LIMIT, type Turn } from "@/features/wellness/chat-store";
import { runDialogue } from "@/features/wellness/dialogue-engine";
import { anthropicDialogue, DEFAULT_MODELS, FAST_SAFE_MODELS, type UsageRow } from "@/features/wellness/dialogue-anthropic";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Server-only observation → policy → writing. No conversation/state payload is logged or persisted. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    const value: unknown = await req.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid-body");
    body = value as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "bad request" }, { status: 400 }); }
  if (typeof body.message !== "string" || !body.message.trim()) return NextResponse.json({ error: "empty" }, { status: 400 });
  const message = body.message.trim();
  if (message.length > 8000) return NextResponse.json({ error: "message too long" }, { status: 400 });
  // Existing immediate safety gate remains ahead of all model calls.
  if (riskLevel(message) === 2) return NextResponse.json({ risk: true, reply: RISK_REPLY });
  const history: Turn[] = [];
  for (const raw of Array.isArray(body.history) ? body.history.slice(-HISTORY_LIMIT) : []) {
    if (!raw || typeof raw !== "object") continue;
    const t = raw as Record<string, unknown>;
    if ((t.role !== "me" && t.role !== "bot") || typeof t.text !== "string" || !t.text.trim() || t.text.length > 8000) continue;
    history.push({ role: t.role, text: t.text.trim() });
  }
  try {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("missing-key");
    const month = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", month: "numeric" }).format(new Date()));
    // 2026-12-12 사용자 승인: 운영도 빠른 관찰(하이쿠) + 안전 신호면 소네트 판단 — 평범한 대화 9초 → 3초대, 위험 판단은 그대로(31문장 × 2회 시험).
    // 비교 시험(프리뷰 전용): speed = "strong"(예전처럼 소네트만) | "fast"(둘 다 하이쿠)
    const trial = process.env.VERCEL_ENV !== "production" ? body.speed : undefined;
    const models = trial === "strong" ? DEFAULT_MODELS
      : trial === "fast" ? { observe: "claude-haiku-5-5", write: "claude-haiku-5-5" } : FAST_SAFE_MODELS;
    // 사용량 재기(프리뷰 전용 · usage: true) — 모델별 토큰 수만 돌려준다(대화 글·관찰 내용은 담지 않는다)
    const rows: UsageRow[] = [];
    const meter = process.env.VERCEL_ENV !== "production" && body.usage === true ? (r: UsageRow) => { rows.push(r); } : undefined;
    const result = await runDialogue(anthropicDialogue(new Anthropic({ apiKey }), models, meter), [...history, { role: "me", text: message }], body.character, month, { listen: body.mode === "listen" });
    const usage = meter ? { usage: rows } : {};
    if ("risk" in result) return NextResponse.json({ risk: true, reply: RISK_REPLY, ...usage });
    return NextResponse.json({ reply: result.reply, ...usage });
  } catch {
    // Do not log SDK errors: they can contain request/response text. No fabricated fallback conversation.
    console.warn("[wellness/chat] dialogue unavailable");
    return NextResponse.json({ fallback: true });
  }
}
