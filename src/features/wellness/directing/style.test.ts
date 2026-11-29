import { describe, expect, it } from "vitest";
import { MAKEUP_QUESTIONS } from "./makeup";
import { OUTFIT_QUESTIONS } from "./outfit";
import { occasionForScene, styleComplete, styleQuestions } from "./style";

describe("오늘의 스타일 — 메이크업·코디 한 번에(2026-11-29)", () => {
  it("코디 일정 네 개가 모두 메이크업 외출 목적의 실제 선택지로, 글자도 같은 짝으로 옮겨진다", () => {
    const scene = OUTFIT_QUESTIONS.find((q) => q.key === "scene")!;
    for (const g of ["female", "male"] as const) {
      const occ = MAKEUP_QUESTIONS[g].find((q) => q.key === "occasion")!;
      for (const o of scene.options) {
        const id = occasionForScene(g, o.id);
        const target = occ.options.find((x) => x.id === id);
        expect(target, `${g} ${o.id}`).toBeDefined();
        // 같은 뜻끼리 — 글자가 같거나(출근·데이트·여유있는 외출) 둘 다 「모임」
        expect(target!.label === o.label || (target!.label.includes("모임") && o.label.includes("모임")), `${g} ${o.id}: ${target!.label} ↔ ${o.label}`).toBe(true);
      }
    }
  });
  it("6문항 = 일정 · 컨디션 · 기분 · 질감 · 톤 · 고민(외출 목적은 묻지 않는다)", () => {
    for (const g of ["female", "male"] as const) {
      expect(styleQuestions(g).map((x) => x.q.key)).toEqual(["scene", "condition", "mood", "texture", "tone", "concern"]);
    }
  });
  it("다 골라야 완료", () => {
    const o = { scene: "work", condition: "normal", mood: "calm" };
    const m = { texture: "dry", tone: "warm", concern: "none", occasion: "daily" };
    expect(styleComplete(m, o)).toBe(true);
    expect(styleComplete({ ...m, tone: undefined }, o)).toBe(false);
    expect(styleComplete(m, { ...o, mood: undefined })).toBe(false);
  });
});
