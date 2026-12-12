import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BACKGROUNDS, FOREST_PATH, HAIR_SWATCHES, TOP_SWATCHES, TUTORIAL, afterChoose, canGo, characterOf, counselorChoices,
  distToPolyline, greeting, josa, lineMs, lookKey, nameOf, treeSpots,
} from "./walk-flow";

describe("마음 산책 흐름", () => {
  it("문 → 벨 → 갈림길 → (처음) 상담사 고르기 → 등장 → 걷기 → 앉기 → 대화 → 배웅 → 문", () => {
    const order = ["door", "opening", "choose", "pick", "meet", "walk", "sit", "talk", "closing", "door"] as const;
    for (let i = 0; i < order.length - 1; i++) expect(canGo(order[i], order[i + 1])).toBe(true);
  });
  it("순서를 건너뛰지 못한다(문 앞에서 바로 대화 · 걷다가 바로 배웅 등)", () => {
    expect(canGo("door", "talk")).toBe(false);
    expect(canGo("walk", "closing")).toBe(false);
    expect(canGo("choose", "walk")).toBe(false);
  });
  it("나가기는 어느 단계에서든 문 앞으로", () => {
    for (const p of ["opening", "choose", "pick", "meet", "walk", "sit", "talk", "closing"] as const) expect(canGo(p, "door")).toBe(true);
  });
  it("상담사는 처음 한 번만 고른다", () => {
    expect(afterChoose(null)).toBe("pick");
    expect(afterChoose("noeul")).toBe("meet");
  });
  it("내 모습과 같은 사람은 상담사로 고를 수 없다", () => {
    const c = counselorChoices("bada");
    expect(c).not.toContain("bada");
    expect(c).toHaveLength(5);
  });
  it("배경 넷이 모두 열려 있고, 목적지가 보일 때 하는 말이 저마다 있다", () => {
    expect(BACKGROUNDS.filter((b) => b.ready).map((b) => b.id)).toEqual(["forest", "beach", "flowers", "campfire"]);
    expect(new Set(BACKGROUNDS.map((b) => b.near)).size).toBe(4);
  });
});

describe("내 모습 꾸미기(기본판)", () => {
  it("머리색·옷 색 첫 칸은 「기본」(그 사람 원래 색)", () => {
    expect(HAIR_SWATCHES[0]).toEqual({ id: null, name: "기본" });
    expect(TOP_SWATCHES[0]).toEqual({ id: null, name: "기본" });
    for (const s of [...HAIR_SWATCHES.slice(1), ...TOP_SWATCHES.slice(1)]) expect(s.id).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("모습·색이 같으면 같은 열쇠(캐릭터를 다시 만들지 않는다)", () => {
    expect(lookKey("bada")).toBe(lookKey("bada", { hair: null, top: null }));
    expect(lookKey("bada", { hair: "#6b4a32", top: null })).not.toBe(lookKey("bada"));
  });
});

describe("상담사 말", () => {
  it("공간 캐릭터와 대화 말투 캐릭터는 같은 사람", () => {
    expect(characterOf("noeul")).toBe("counselor");
    expect(characterOf("haneul")).toBe("cheer");
    expect(nameOf("bada")).toBe("바다");
  });
  it("첫 인사는 AI 라는 걸 밝히고, 받침에 맞게 말한다", () => {
    expect(greeting("노을", false)).toContain("저는 노을이에요");
    expect(greeting("바다", false)).toContain("저는 바다예요");
    expect(greeting("솔", false)).toContain("AI 마음 동행");
    expect(josa("솔", "이", "가")).toBe("이");
  });
  it("튜토리얼에 나가기·저장 안 됨·AI 한계가 들어 있다", () => {
    const all = TUTORIAL.join(" ");
    expect(all).toMatch(/나가기/);
    expect(all).toMatch(/사라져요/);
    expect(all).toMatch(/AI/);
  });
  it("한 줄 띄우는 시간은 3.5~9초", () => {
    expect(lineMs("짧아")).toBe(3500);
    expect(lineMs("가".repeat(200))).toBe(9000);
  });
});

describe("숲", () => {
  it("나무는 길에서 1.8m 안에 서지 않고, 같은 씨앗이면 늘 같은 자리", () => {
    const a = treeSpots(FOREST_PATH, 60), b = treeSpots(FOREST_PATH, 60);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(40);
    for (const [x, z] of a) expect(distToPolyline(FOREST_PATH, x, z)).toBeGreaterThanOrEqual(1.8);
  });
});

describe("시험판 경로 — 운영에서 안 열린다", () => {
  it("/walk 는 VERCEL_ENV=production 이면 404", () => {
    const page = readFileSync(join(process.cwd(), "src/app/walk/page.tsx"), "utf8");
    expect(page).toMatch(/if \(!WALK_RELEASED && process\.env\.VERCEL_ENV === "production"\) notFound\(\);/);
  });
  it("시험판 화면은 대화를 저장하지 않는다(localStorage·chat-store 저장 함수를 쓰지 않음)", () => {
    const ui = readFileSync(join(process.cwd(), "src/features/wellness/walk/WalkProto.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(ui).not.toMatch(/localStorage/);
    expect(ui).not.toMatch(/writeChatStore/);
    expect(ui).toMatch(/riskLevel\(t\) === 2/);
  });
});

describe("듣는 쪽 상담 — 끼어들지 않고 모인 말을 한 번에", () => {
  it("모인 말은 빈 줄 없이 이어 붙이고, 맞장구는 돌아가며, 안내 문구 조사가 맞다", async () => {
    const f = await import("./walk-flow");
    expect(f.joinPending(["학부모 민원이 있었어요", "  ", "세 번이나요 "])).toBe("학부모 민원이 있었어요\n세 번이나요");
    expect(new Set([0, 1, 2, 3].map(f.backchannel)).size).toBe(4);
    expect(f.LISTEN_HINT("노을")).toContain("노을이 기다릴게요");
    expect(f.LISTEN_HINT("바다")).toContain("바다가 기다릴게요");
    expect(f.LISTEN_PAUSE_MS).toBeGreaterThanOrEqual(2000);
  });
  it("마음 산책 대화는 서버에 듣는 쪽(mode listen)으로 묻고, 위험한 말은 기다리지 않는다", () => {
    const src = readFileSync(new URL("./WalkProto.tsx", import.meta.url), "utf8");
    expect(src).toContain('mode: "listen"');
    const send = src.slice(src.indexOf("const sendText"), src.indexOf("const ask ="));
    expect(send.indexOf("riskLevel(t) === 2")).toBeLessThan(send.indexOf("pendingRef.current.push"));
  });
});

