/**
 * 신체·마음 「컨디션 단계」 — 홈 카드 2장 + 상세 시트가 같이 쓰는 순수 계산.
 *
 * 사용자 확정(2026-09-12): 단계 5개(휴식 필요·조금 지침·보통·좋음·매우 좋음), 숫자는 노출하지 않고
 * 단계와 변화만 보여준다. 점수·순위 없음. 대화 「내용」은 절대 재료로 쓰지 않는다(횟수만).
 *
 * 재료 → 신호(−1/0/+1) → 합계 → 단계. 문턱값은 임의 설정이고 실데이터가 쌓이면 손볼 자리(한 곳).
 */

export type Level = 1 | 2 | 3 | 4 | 5;
export type Signal = -1 | 0 | 1;

export const LEVEL_LABEL: Record<Level, string> = { 1: "휴식 필요", 2: "조금 지침", 3: "보통", 4: "좋음", 5: "매우 좋음" };
/**
 * 단계 색 — 낮은 단계에 경고색(빨강)을 쓰지 않는다. 평가가 아니라 상태다.
 * bg = 카드 배경(아주 옅게) · bar = 바·범례(파스텔 — 2026-09-12 사용자: MZ·여성 사용자가 많으니 부드럽게) · fg = 글자(읽히도록 조금 진하게).
 * 살구 → 크림 → 라벤더 → 민트 → 하늘 순(좋음/매우 좋음이 같은 초록 계열이면 안 갈려서 매우 좋음은 하늘색). 라벤더는 앱 브랜드색(보라)과 같은 결.
 */
export const LEVEL_COLOR: Record<Level, { bg: string; bar: string; fg: string }> = {
  1: { bg: "#fdeee7", bar: "#f5bfae", fg: "#a1614f" },
  2: { bg: "#fdf5e3", bar: "#f3d99a", fg: "#8f6d2a" },
  3: { bg: "#eeeef9", bar: "#c9c6ee", fg: "#5f5a9c" },
  4: { bg: "#e4f5ec", bar: "#a9dfc7", fg: "#3b7a5c" },
  5: { bg: "#e3f0fb", bar: "#9cc7ee", fg: "#2f5f8e" },
};

/** 신호 합계(−3~+3)를 5단계로. −2 이하 = 휴식 필요 … +2 이상 = 매우 좋음 */
export function levelFromSum(sum: number): Level {
  if (sum <= -2) return 1;
  if (sum === -1) return 2;
  if (sum === 0) return 3;
  if (sum === 1) return 4;
  return 5;
}

export interface BodyInput {
  /** 이번 주 몸풀기(앱에서 함께한 스트레칭) 횟수 */
  stretchCount: number;
  /** 움직인 시간이 평소 대비 어떤지(실데이터 연동 전엔 0 = 평소 수준) */
  moveVsUsual: Signal;
  /** 걸음이 평소 대비 어떤지 */
  stepsVsUsual: Signal;
}

export interface MindInput {
  /** 이번 주 「오늘의 마음카드」을 기록한 날 수 */
  pictureDays: number;
  /** 그중 무거운 날 수 — SAM 기분 ≤2 (sam.ts samWeight) */
  heavyDays: number;
  /** 「전문가가 만든 AI 상담 챗봇 로봇」 횟수 — 내용이 아니라 횟수만 */
  chatCount: number;
  /** 이번 주 위험어 안내가 한 번이라도 떴는지 */
  riskFlagged: boolean;
}


export function stretchSignal(n: number): Signal { return n >= 3 ? 1 : n >= 1 ? 0 : -1; }
export function bodyLevel(b: BodyInput): Level {
  return levelFromSum(stretchSignal(b.stretchCount) + b.moveVsUsual + b.stepsVsUsual);
}

export function heavySignal(pictureDays: number, heavyDays: number): Signal {
  if (pictureDays <= 0) return 0;
  const r = heavyDays / pictureDays;
  return r >= 0.4 ? -1 : r >= 0.2 ? 0 : 1;
}
export function recordSignal(pictureDays: number): Signal { return pictureDays >= 4 ? 1 : pictureDays >= 2 ? 0 : -1; }

/** 기록이 없으면 단계를 매기지 않는다(null) — 「아직 기록이 적어요」 */
export function mindLevel(m: MindInput): Level | null {
  if (m.riskFlagged) return 1;
  if (m.pictureDays <= 0 && m.chatCount <= 0) return null;
  // 대화 횟수는 단계를 올리지도 내리지도 않는다 — 털어놓은 횟수로 마음을 재지 않는다. 근거 줄에만 적는다.
  return levelFromSum(heavySignal(m.pictureDays, m.heavyDays) + recordSignal(m.pictureDays));
}

export interface Change {
  prev: Level | null;
  now: Level | null;
  dir: "up" | "down" | "same" | "none";
  text: string;
}
export function change(prev: Level | null, now: Level | null): Change {
  if (now === null) return { prev, now, dir: "none", text: "아직 기록이 적어요" };
  if (prev === null) return { prev, now, dir: "none", text: "이번 주부터 기록을 시작했어요" };
  const dir = now > prev ? "up" : now < prev ? "down" : "same";
  const text = dir === "same" ? "지난주와 같아요" : `지난주 ${LEVEL_LABEL[prev]} → 이번 주 ${LEVEL_LABEL[now]}`;
  return { prev, now, dir, text };
}

type Bucket = "low" | "mid" | "high";
const bucket = (l: Level | null): Bucket => (l === null || l === 3 ? "mid" : l <= 2 ? "low" : "high");

/**
 * 홈 「이번 주 흐름」 전용 3분류 — 2026-11-19 사용자 지시: "휴식 필요 · 보통 · 좋음 3분류만".
 * 묶음: 1 휴식 필요 · 2·3 보통(조금 지침 = 보통, 2026-11-19 사용자 지시) · 4·5 좋음. 단계 계산(5단계)은 그대로 두고 **보여 주는 칸만** 묶는다.
 * ⚠ 위 `bucket`(제안 문구, ≤2 = low)과 경계가 다르다 — 의도된 차이. 하나로 합치지 말 것.
 * 기록 없는 날(null)은 「보통」으로 채우지 않고 null 그대로 — 화면엔 「기록 없음」.
 * 🚫 이 박스에 5단계 라벨(조금 지침·매우 좋음)을 되살리지 말 것.
 */
export type FlowTier = "rest" | "mid" | "good";
export const FLOW_TIERS: readonly FlowTier[] = ["rest", "mid", "good"];
export const FLOW_LABEL: Record<FlowTier, string> = { rest: "휴식 필요", mid: "보통", good: "좋음" };
/** 색은 5단계 색에서 그대로 빌린다(휴식 필요=1 살구 · 보통=3 라벤더 · 좋음=4 민트). */
export const FLOW_COLOR: Record<FlowTier, { bg: string; bar: string; fg: string }> = { rest: LEVEL_COLOR[1], mid: LEVEL_COLOR[3], good: LEVEL_COLOR[4] };
/** 바 채움(%) — 3칸 */
export const FLOW_FILL: Record<FlowTier, number> = { rest: 33, mid: 67, good: 100 };
export function flowTier(l: Level | null): FlowTier | null {
  if (l === null) return null;
  return l === 1 ? "rest" : l <= 3 ? "mid" : "good";
}

/** 홈 카드 아래 한 줄 — 몸×마음 9조합. 지시가 아니라 제안, 하나만. */
export function suggestion(body: Level | null, mind: Level | null): string {
  const key = `${bucket(body)}-${bucket(mind)}`;
  const T: Record<string, string> = {
    "high-high": "좋은 흐름이에요. 지금 하던 대로만 이어가 보세요.",
    "high-mid": "가볍게 몸을 풀며 유지해 보세요.",
    "high-low": "몸은 괜찮은데 마음이 먼저 지쳤어요. 오늘은 「전문가가 만든 AI 상담 챗봇 로봇」에 잠깐 들러 보세요.",
    "mid-high": "마음이 편한 주예요. 1분 기지개로 몸도 따라가게 해 보세요.",
    "mid-mid": "무난한 한 주예요. 퇴근 전 1분 몸풀기 하나만 더해 보세요.",
    "mid-low": "마음이 조금 무거운 주예요. 오늘은 숨 고르기 1분이면 충분해요.",
    "low-high": "마음은 괜찮은데 몸이 지쳤어요. 앉은 자리에서 하는 낮은 강도로만 풀어 주세요.",
    "low-mid": "몸이 먼저 쉬고 싶어 하는 주예요. 오늘은 잠들기 전 이완 호흡만 해도 돼요.",
    "low-low": "몸도 마음도 쉬어가야 하는 주예요. 아무것도 안 해도 괜찮아요.",
  };
  return T[key];
}

/** 근거 줄 — 숫자는 횟수·일수 같은 '한 일'만 적고, 점수는 안 적는다 */
export function bodyEvidence(b: BodyInput, prevStretch: number | null): string[] {
  const usual = (s: Signal, what: string) => (s === 0 ? `${what} 평소 수준` : s > 0 ? `${what} 평소보다 많음` : `${what} 평소보다 조금 적음`);
  return [
    `몸풀기 ${b.stretchCount}회` + (prevStretch !== null ? ` (지난주 ${prevStretch}회)` : ""),
    usual(b.moveVsUsual, "움직인 시간"),
    usual(b.stepsVsUsual, "걸음"),
  ];
}
export function mindEvidence(m: MindInput): string[] {
  if (m.riskFlagged) return ["이번 주는 쉬어가도 되는 주예요."];
  return [
    `오늘의 마음카드 ${m.pictureDays}일 기록`,
    `무거운 결 ${m.heavyDays}일`,
    `「전문가가 만든 AI 상담 챗봇 로봇」 ${m.chatCount}번`,
  ];
}

/**
 * 종합 컨디션 — 신체·마음을 합친 하나(홈 카드 주인공, 2026-09-12 사용자 확정).
 * 규칙: 두 단계의 평균, 어중간하면 낮은 쪽으로(좋음 4 + 보통 3 = 3.5 → 보통). 한쪽이 없으면 있는 쪽.
 * 위험어 안내가 뜬 주는 마음이 1 이라 종합도 낮아진다 — 그 위에 따로 무조건 1 로 못박는다.
 */
/**
 * 종합 = **둘이 같으면 그대로, 다르면 낮은 쪽.**
 *
 * ⚠★ 2026-09-13 까지 여기가 `Math.floor((body + mind) / 2)`(가운데 값)였다.
 *   그런데 화면의 「어떻게 정했나요」 각주는 그때도 **"다르면 낮은 쪽에 맞춰요"** 라고 적고 있었다 —
 *   **앱이 설명하는 규칙과 앱이 쓰는 규칙이 달랐다.** 주간 일별 보기를 만들고 나서야 드러났다
 *   (신체 조금 지침 + 마음 좋음 → 각주대로면 「조금 지침」인데 화면은 「보통」이라 적었고,
 *    가운데 값이라 한 주가 통째로 「보통」으로 뭉개졌다 — 사용자 지적 "주간이 전부 보통").
 * 🚫 가운데 값으로 되돌리지 말 것. 되돌린다면 각주 문장도 같이 고쳐야 한다.
 *
 * 낮은 쪽을 쓰는 이유 = 몸이 지쳤으면 마음이 가벼워도 오늘은 지친 날로 본다(쉬라고 권하는 쪽으로 기운다).
 */
export function overallLevel(body: Level | null, mind: Level | null, riskFlagged = false): Level | null {
  if (riskFlagged) return 1;
  if (body === null && mind === null) return null;
  if (body === null) return mind;
  if (mind === null) return body;
  return Math.min(body, mind) as Level;
}

// ── 하루 단위 (홈 = 어제) ─────────────────────────────────────────────────────────────
// 2026-09-12 사용자 확정: 홈은 「어제」의 종합 컨디션(달력상 어제 — 일요일에도 몸풀기·대화를 하니 '지난 금요일'로 바꾸지 않는다),
// 이번 주 종합은 기록 탭. 규칙 구조는 주간과 같고 재료만 하루치.

export interface DayBodyInput {
  /** 어제 앱에서 함께한 스트레칭 횟수 */
  stretchCount: number;
  moveVsUsual: Signal;
  stepsVsUsual: Signal;
}
export interface DayMindInput {
  /**
   * 그날 「오늘의 마음카드」(SAM 기분) — heavy(≤2) / neutral(3) / light(≥4) / none(기록 없음).
   * ★ 낱말은 `samWeight` 와 같은 것을 쓴다(2026-09-13 주간 일별 보기에서 3점 날을 「기록 없음」으로 적을 뻔했다).
   */
  pick: "heavy" | "neutral" | "light" | "none";
  chatCount: number;
  riskFlagged: boolean;
}

export function dayStretchSignal(n: number): Signal { return n >= 2 ? 1 : n >= 1 ? 0 : -1; }
export function dayBodyLevel(b: DayBodyInput): Level {
  return levelFromSum(dayStretchSignal(b.stretchCount) + b.moveVsUsual + b.stepsVsUsual);
}
/** 기록이 하나도 없으면 단계 없음. 대화는 횟수만 근거에 적고 단계엔 영향 없음(주간과 같은 원칙). */
export function dayMindLevel(m: DayMindInput): Level | null {
  if (m.riskFlagged) return 1;
  if (m.pick === "none" && m.chatCount <= 0) return null;
  const pickSignal: Signal = m.pick === "heavy" ? -1 : m.pick === "light" ? 1 : 0; // neutral·none 은 0
  // 하루엔 재료가 하나뿐이라 ±1 이 곧 단계 한 칸(보통 기준 좋음/조금 지침). 매우 좋음·휴식 필요는 하루로는 안 나온다.
  return levelFromSum(pickSignal);
}

export function dayBodyEvidence(b: DayBodyInput): string[] {
  const usual = (s: Signal, what: string) => (s === 0 ? `${what} 평소 수준` : s > 0 ? `${what} 평소보다 많음` : `${what} 평소보다 조금 적음`);
  return [`스트레칭 ${b.stretchCount}번`, usual(b.moveVsUsual, "움직인 시간"), usual(b.stepsVsUsual, "걸음")];
}
export function dayMindEvidence(m: DayMindInput): string[] {
  if (m.riskFlagged) return ["어제는 많이 힘든 날이었어요. 오늘은 쉬어가도 됩니다."];
  const pick = m.pick === "heavy" ? "오늘의 마음카드: 무거운 결"
    : m.pick === "light" ? "오늘의 마음카드: 가벼운 결"
    : m.pick === "neutral" ? "오늘의 마음카드: 그저 그런 결"
    : "오늘의 마음카드: 기록 없음";
  return [pick, `「전문가가 만든 AI 상담 챗봇 로봇」 ${m.chatCount}번`];
}

/** 「어제 · 9월 11일(금)」 — 홈 카드 제목용 */
export function yesterdayLabel(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const dow = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return `어제 · ${d.getMonth() + 1}월 ${d.getDate()}일(${dow})`;
}

/** 최근 며칠 흐름 문장 — "보통 → 좋음 → 보통" (숫자 없음, 이름만) */
export function flowText(levels: (Level | null)[]): string {
  return levels.map((l) => (l ? LEVEL_LABEL[l] : "—")).join(" → ");
}
