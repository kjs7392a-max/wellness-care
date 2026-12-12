import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WALK_RELEASED, walkOpenHere } from "./walk-gate";

describe("마음 산책 문 — 실제 앱엔 아직 닫혀 있다", () => {
  it("운영 표시나 실제 앱 주소면 숨기고, 시험판·내 컴퓨터에선 보인다", () => {
    expect(WALK_RELEASED).toBe(false);
    expect(walkOpenHere("production", "anything.example")).toBe(false);
    expect(walkOpenHere(undefined, "wellness-care-zeta.vercel.app")).toBe(false);
    expect(walkOpenHere("preview", "wellness-care-git-walk-proto-kjs7392a-2011s-projects.vercel.app")).toBe(true);
    expect(walkOpenHere(undefined, "localhost")).toBe(true);
    expect(walkOpenHere(undefined, "")).toBe(false); // 서버 그리기
  });
  it("마음 쉼터 카드는 walkOpenHere 로만 보이고, 앱 화면 틀 안에서 열려 문 앞 나가기로 쉼터에 돌아온다", () => {
    const sheet = readFileSync(join(process.cwd(), "src/features/wellness/SpaceSheet.tsx"), "utf8");
    expect(sheet).toContain("setWalkOpen(walkOpenHere())");
    expect(sheet).toMatch(/\{walkOpen && \(\s*<div data-space-walk/);
    expect(sheet).toContain("<WalkView embedded initialMe={profile?.avatar ?? null} onExit={() => setWalking(false)} />");
    const ui = readFileSync(join(process.cwd(), "src/features/wellness/walk/WalkProto.tsx"), "utf8");
    expect(ui).toContain("if (onExit) onExit();");
  });
});
