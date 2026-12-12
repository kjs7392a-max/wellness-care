import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WALK_RELEASED, walkOpenHere } from "./walk-gate";

describe("마음 산책 문 — 실제 앱 마음 쉼터에 열려 있다(2026-12-12)", () => {
  it("열려 있으면 어디서나 보인다 · 닫으면(false) 실제 앱에선 숨는 규칙은 그대로", () => {
    expect(WALK_RELEASED).toBe(true);
    expect(walkOpenHere("production", "wellness-care-zeta.vercel.app")).toBe(true);
    expect(walkOpenHere("preview", "wellness-care-git-walk-proto-kjs7392a-2011s-projects.vercel.app")).toBe(true);
  });
  it("마음 쉼터(마을 아래 메뉴 · 목록 카드)는 walkOpenHere 로만 보이고, 문 앞 나가기로 쉼터에 돌아온다", () => {
    const sheet = readFileSync(join(process.cwd(), "src/features/wellness/SpaceSheet.tsx"), "utf8");
    expect(sheet).toContain("setWalkOpen(walkOpenHere())");
    expect(sheet).toMatch(/\{walkOpen && \(\s*<div data-space-walk/);
    expect(sheet).toContain('<WalkView initialMe={profile?.avatar ?? "haneul"} onExit={() => setWalking(false)} />');
    expect(sheet).toContain("onWalk={walkOpen ? startWalk : undefined}"); // 마을 아래 메뉴
    const village = readFileSync(join(process.cwd(), "src/features/village/Village.tsx"), "utf8");
    expect(village).toMatch(/\{onWalk&&<button data-village-walk/);
    const ui = readFileSync(join(process.cwd(), "src/features/wellness/walk/WalkProto.tsx"), "utf8");
    expect(ui).toContain("if (onExit) onExit();");
  });
});
