/**
 * 마음 산책 — 상담사 목소리 고르기(기기 내장 음성 · Web Speech API).
 * 2026-12-12 사용자 "상담사가 남자면 남자 목소리가 나와야지" — 예전엔 누구든 가장 자연스러운 한국어 목소리(대개 유나 · 여성)에
 * 높낮이만 살짝 바꿔 읽었다. 이제 남성 상담사는 기기에 있는 남성 한국어 목소리를 먼저 고른다.
 *
 * 기기마다 있는 목소리(2026-12-12 사용자 맥 크롬 실측 · 그 밖은 알려진 이름):
 *   - 맥·아이폰: 유나(여) · Reed(남, 어른) · Eddy(남, 젊음) · Rocko(남) · Grandpa(남, 노인) · Flo·Sandy·Shelley·Grandma(여)
 *   - 윈도 엣지: InJoon·Hyunsu(남, Natural) · SunHi(여, Natural) · Heami(여)
 *   - 안드로이드 크롬: 대개 한국어 하나(여성)뿐 → 남성 목소리가 없으면 같은 목소리를 낮게(pitch) 읽는다(male:false 로 알린다).
 * 순수 함수 — walk-voice.test.ts.
 */
import { pickKoreanVoice, type VoiceLike } from "../meditation-voice";

export interface VoicePick<V> {
  voice: V | null;
  pitch: number;
  rate: number;
  /** 진짜 남성 목소리를 찾았는지(남성 상담사인데 false 면 여성 목소리를 낮춰 읽는 중) */
  male: boolean;
}

const isKorean = (v: VoiceLike) => v.lang.replace("_", "-").toLowerCase().startsWith("ko");
/** 알려진 남성 한국어 목소리 — 점수가 높을수록 먼저 */
const MALE: readonly [RegExp, number][] = [
  [/injoon|인준/i, 100],
  [/hyunsu|현수/i, 95],
  [/\bmale\b|남성|남자/i, 90],
  [/reed/i, 70],
  [/eddy/i, 65],
  [/rocko/i, 50],
  [/ko-kr-x-ko[cd]/i, 40], // 안드로이드 구글 음성 일부(기기에 따라 이름이 드러난다)
  [/grandpa|할아버지/i, 15],
];
export const isMaleVoice = (v: VoiceLike) => MALE.some(([re]) => re.test(v.name));

function maleScore(v: VoiceLike, age: number): number {
  let s = 0;
  for (const [re, n] of MALE) if (re.test(v.name)) s = Math.max(s, n);
  if (!s) return 0;
  if (/natural|neural|premium|enhanced|향상|프리미엄/i.test(v.name)) s += 10;
  if (age <= 30 && /eddy/i.test(v.name)) s += 10; // 30대는 젊은 목소리
  return s;
}

/**
 * 상담사(성별·나이)에 맞는 목소리. 여성은 지금까지처럼 가장 자연스러운 여성 목소리(남성 목소리는 빼고 고른다).
 * 남성은 남성 목소리 → 없으면 가장 자연스러운 목소리를 낮게.
 */
export function pickCounselorVoice<V extends VoiceLike>(voices: readonly V[], who: { gender: "f" | "m"; age: number }): VoicePick<V> {
  const ko = voices.filter(isKorean);
  if (who.gender === "m") {
    let best: V | null = null, bestS = 0;
    for (const v of ko) { const s = maleScore(v, who.age); if (s > bestS) { best = v; bestS = s; } }
    if (best) return { voice: best, pitch: who.age >= 50 ? 0.93 : 1, rate: 1, male: true };
    return { voice: pickKoreanVoice(ko), pitch: 0.78, rate: 0.98, male: false };
  }
  const female = ko.filter((v) => !isMaleVoice(v));
  return { voice: pickKoreanVoice(female.length ? female : ko), pitch: who.age <= 20 ? 1.06 : who.age >= 40 ? 0.97 : 1.02, rate: 1, male: false };
}
