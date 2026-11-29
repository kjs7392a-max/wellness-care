/**
 * 「오늘의 스타일」 — 오늘의 메이크업(남성 데일리케어)과 오늘의 코디를 한 번의 퀵 체크로(2026-11-29 사용자 확정).
 * 두 체크에 겹치던 「외출 목적」(메이크업)과 「오늘 일정」(코디)을 하나로 묻는다 — 코디 일정 답을 메이크업 목적 값으로 옮긴다.
 * 추천 규칙(makeup.ts · outfit.ts)은 그대로. 순수 · 테스트 style.test.ts
 */
import { MAKEUP_QUESTIONS, type MakeupAnswers, type MakeupQuestion } from "./makeup";
import { OUTFIT_QUESTIONS, type OutfitAnswers, type OutfitQuestion } from "./outfit";
import type { Gender } from "./profile";

/** 코디 일정(scene) → 메이크업 외출 목적(occasion). 선택지 글자가 같은 짝끼리(출근·데이트·여유있는 외출·모임). */
const OCCASION_FOR_SCENE: Readonly<Record<Gender, Readonly<Record<string, string>>>> = {
  female: { work: "daily", date: "special", casual: "casual", gathering: "gathering" },
  male: { work: "business", date: "date", casual: "casual", gathering: "gathering" },
};

export function occasionForScene(gender: Gender, scene: string): string | undefined {
  return OCCASION_FOR_SCENE[gender][scene];
}

/** 한 화면에 묻는 6문항 — 일정(공통) · 몸 컨디션 · 기분(코디) · 피부 질감 · 톤 · 고민(메이크업). */
export type StyleQuestion =
  | { from: "outfit"; q: OutfitQuestion }
  | { from: "makeup"; q: MakeupQuestion };

export function styleQuestions(gender: Gender): StyleQuestion[] {
  const outfit = (k: OutfitQuestion["key"]) => OUTFIT_QUESTIONS.find((q) => q.key === k)!;
  const makeup = (k: MakeupQuestion["key"]) => MAKEUP_QUESTIONS[gender].find((q) => q.key === k)!;
  return [
    { from: "outfit", q: outfit("scene") },
    { from: "outfit", q: outfit("condition") },
    { from: "outfit", q: outfit("mood") },
    { from: "makeup", q: makeup("texture") },
    { from: "makeup", q: makeup("tone") },
    { from: "makeup", q: makeup("concern") },
  ];
}

/** 6문항을 다 골랐는가 — 외출 목적은 일정에서 옮겨 오므로 일정이 있으면 채워진다. */
export function styleComplete(m: Partial<MakeupAnswers>, o: Partial<OutfitAnswers>): boolean {
  return !!(o.scene && o.condition && o.mood && m.texture && m.tone && m.concern && m.occasion);
}
