/**
 * 마음 산책 0단계 시험판(2026-12-12 사용자 "일단 시작해 보자" → "배경이 2D 같아 · 캐릭터도 귀엽게") — 흐름·대사·길 규칙만(순수 · 테스트 walk-flow.test.ts).
 * 기획: Claude Docs 「마음 산책 상담 기획 초안」 — 문 → 벨 → 배경 고르기 → 상담사 등장 → 함께 걷기(튜토리얼) → 앉아서 대화 → 배웅.
 * 그리기는 walk-stage.ts(three.js) · 화면은 WalkProto.tsx.
 *
 * 0단계에서 일부러 줄인 것(1단계에서 채운다):
 *   · 내 모습 = 귀여운 캐릭터(walk-chibi.ts) 6명 중 하나 — 부품형이라 꾸미기(머리·옷·소품)는 2단계에 그대로 붙인다.
 *   · 배경 넷(숲길·바닷가·꽃밭 언덕·밤 모닥불) — 길 모양은 같고, 땅·나무·물·빛·목적지가 다르다.
 *   · 말하기 = 브라우저 음성 인식(1단계 · 벤치 대화) · 상담사 말 = 기기 음성 읽기 · 글쓰기도 그대로.
 *   · 🚫 저장 없음 — 대화도 조약돌도 이 화면을 닫으면 사라진다(시험판).
 */
import type { CharacterId } from "../characters";
import { AVATARS, type AvatarId } from "../space-avatars";

export type WalkPhase = "door" | "opening" | "choose" | "pick" | "meet" | "walk" | "sit" | "talk" | "closing";

export type BackgroundId = "forest" | "beach" | "flowers" | "campfire";
export interface Background { id: BackgroundId; name: string; mood: string; ready: boolean; /** 목적지가 보일 때 상담사 말 */ near: string }
/** 갈림길 표지판 — 2026-12-12 사용자 "숲길만 되는 거야? 다른 곳은?" → 넷 다 연다 */
export const BACKGROUNDS: readonly Background[] = [
  { id: "forest", name: "숲길", mood: "차분하게 생각을 고르고 싶을 때", ready: true, near: "저기 보이는 벤치에서 잠깐 앉았다 가요." },
  { id: "beach", name: "바닷가", mood: "답답한 마음을 탁 트고 싶을 때", ready: true, near: "저기 바다가 보이는 통나무에 잠깐 앉았다 가요." },
  { id: "flowers", name: "꽃밭 언덕", mood: "따뜻한 위로가 필요할 때", ready: true, near: "저기 큰 나무 아래 돗자리에 잠깐 앉아요." },
  { id: "campfire", name: "밤 모닥불", mood: "하루를 조용히 정리하고 싶을 때", ready: true, near: "저기 모닥불 앞에 잠깐 앉았다 가요." },
];
export const nearLine = (id: BackgroundId) => (BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0]).near;

/**
 * 내 모습 꾸미기(1단계 기본판 · 2026-12-12) — 6명 중 고른 모습에 머리색·옷 색만 바꾼다(null = 그 사람 기본색).
 * 부품형 꾸미기(머리 모양·옷 모양·소품)는 2단계.
 */
export interface Swatch { id: string | null; name: string }
export const HAIR_SWATCHES: readonly Swatch[] = [
  { id: null, name: "기본" }, { id: "#3a2a22", name: "짙은 갈색" }, { id: "#6b4a32", name: "갈색" },
  { id: "#a37552", name: "밝은 갈색" }, { id: "#8c8781", name: "잿빛" },
];
export const TOP_SWATCHES: readonly Swatch[] = [
  { id: null, name: "기본" }, { id: "#f2df8f", name: "노랑" }, { id: "#a9c2e8", name: "하늘" }, { id: "#f1c5b6", name: "분홍" },
  { id: "#a8d5b0", name: "연두" }, { id: "#c9b8ea", name: "보라" }, { id: "#2e3b5e", name: "남색" },
];
export type WalkAge = 20 | 30 | 40 | 50 | 60;
export type WalkHairStyle = "default" | "long" | "bob" | "shortBob" | "short" | "sidePart" | "crop";
export const WALK_AGES: readonly WalkAge[] = [20, 30, 40, 50, 60];
export const WALK_HAIR_STYLES: readonly { id: WalkHairStyle; label: string }[] = [
  { id: "default", label: "기본" }, { id: "long", label: "긴머리" },
  { id: "bob", label: "단발" }, { id: "shortBob", label: "짧은 단발" },
  { id: "short", label: "숏컷" }, { id: "sidePart", label: "가르마" },
  { id: "crop", label: "짧은 스포츠" },
];
export interface LookColors { hair: string | null; top: string | null; age?: WalkAge; style?: WalkHairStyle }
/** 같은 모습인지(캐릭터를 다시 만들지) 가르는 열쇠 */
export function lookKey(avatar: AvatarId, c: LookColors = { hair: null, top: null }): string {
  return `${avatar}|${c.hair ?? "-"}|${c.top ?? "-"}|${c.age ?? "base"}|${c.style ?? "default"}`;
}

/** 공간 캐릭터(아바타) → 마음의 대화 캐릭터(대화 말투) — 같은 사람이다 */
export function characterOf(avatar: AvatarId): CharacterId {
  return (AVATARS.find((a) => a.id === avatar) ?? AVATARS[0]).look;
}
export function nameOf(avatar: AvatarId): string {
  return (AVATARS.find((a) => a.id === avatar) ?? AVATARS[0]).name;
}

/** 받침이 있으면 첫째, 없으면 둘째 — "노을이에요" / "바다예요" */
export function josa(name: string, withFinal: string, without: string): string {
  const c = name.charCodeAt(name.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return without;
  return (c - 0xac00) % 28 === 0 ? without : withFinal;
}

/** 상담사 첫 인사 — AI 라는 걸 처음부터 밝힌다(기획 「정한 원칙」 AI 고지) */
export function greeting(name: string, revisit: boolean): string {
  if (revisit) return "다시 와 주셨네요. 오늘도 같이 걸어요.";
  return `안녕하세요, 저는 ${name}${josa(name, "이에요", "예요")}. AI 마음 동행이에요. 오늘 같이 걸으면서 이야기 나눠요.`;
}

/** 걷는 동안의 튜토리얼(첫 방문) — 기획 「튜토리얼 대본」의 0단계판(음성 입력 줄은 글쓰기로) */
export const TUTORIAL: readonly string[] = [
  "같이 걸어요. 길은 제가 안내할게요. 편하게 따라오시면 돼요.",
  "도착하면 아래 마이크 단추를 누르고 편하게 말씀하세요. 글로 써 주셔도 돼요.",
  "그만하고 싶을 땐 언제든 왼쪽 위 나가기를 누르시면 돼요.",
  "지금은 시험판이라 여기서 나눈 이야기는 화면을 닫으면 사라져요.",
  "저는 AI라서 상담 선생님을 대신하진 못해요. 많이 힘드실 땐 바로 상담 선생님과 이어 드릴게요.",
];
/** 재방문이면 튜토리얼 대신 */
export const REVISIT_WALK: readonly string[] = ["오늘 하루는 어떠셨어요? 걸으면서 천천히 떠올려 보세요."];
/** 목적지가 보일 때 · 앉고 나서 · 마무리 */
export const NEAR_LINE = "저기 보이는 벤치에서 잠깐 앉았다 가요.";
export const SIT_LINE = "그럼 오늘은 어떤 이야기를 해 볼까요?";
export const CLOSING_LINE = "오늘 이야기 나눠 주셔서 고마워요. 다음에 또 같이 걸어요.";
/** 목적지까지 이만큼(m) 남으면 NEAR_LINE */
export const NEAR_DIST = 9;

/** 한 줄을 띄워 두는 시간(ms) — 읽는 속도(한 글자 0.13초) · 3.5~9초 */
export function lineMs(text: string): number {
  return Math.round(Math.min(9000, Math.max(3500, [...text].length * 130)));
}

/**
 * 숲길(m · y 는 늘 0) — 시작(갈림길) → 굽이굽이 → 끝(벤치 앞). 약 40m · 걸음 0.9m/s 로 45초쯤.
 * x 오른쪽 · z 화면 안쪽이 -.
 */
export const FOREST_PATH: readonly [number, number][] = [
  [0, 0], [2.5, -5], [1.5, -11], [5, -17], [4, -23], [7.5, -29], [8, -35], [10, -39],
];
export const WALK_SPEED = 0.9;

/** 두 사람이 나란히 걸을 때 길 가운데서 옆으로 떨어진 거리(m) — 상담사는 왼쪽, 나는 오른쪽 */
export const SIDE_OFFSET = 0.38;

/** 단계가 바뀔 수 있는 길 — 화면에서 잘못된 순서로 넘어가지 않게 */
const NEXT: Record<WalkPhase, readonly WalkPhase[]> = {
  door: ["opening"],
  opening: ["choose"],
  choose: ["pick", "meet"],
  pick: ["meet"],
  meet: ["walk"],
  walk: ["sit"],
  sit: ["talk"],
  talk: ["closing"],
  closing: ["door"],
};
/** 나가기는 어디서든 문 앞으로 */
export function canGo(from: WalkPhase, to: WalkPhase): boolean {
  return to === "door" || NEXT[from].includes(to);
}

/** 갈림길 다음 — 처음이면 상담사 고르기, 고른 적 있으면 바로 상담사 등장 */
export function afterChoose(counselor: AvatarId | null): WalkPhase {
  return counselor ? "meet" : "pick";
}

/** 상담사로 고를 수 있는 사람 — 내 모습과 같은 사람은 뺀다 */
export function counselorChoices(me: AvatarId): AvatarId[] {
  return AVATARS.map((a) => a.id).filter((id) => id !== me);
}

/** 나무 자리 — 길에서 1.8m 안은 비운다 · 같은 씨앗이면 늘 같은 숲(결정적) */
export function treeSpots(path: readonly [number, number][], count: number, seed = 7, margin = 14, minPath = 1.8, gap = 1.6): [number, number, number][] {
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const xs = path.map((p) => p[0]), zs = path.map((p) => p[1]);
  const minX = Math.min(...xs) - margin, maxX = Math.max(...xs) + margin, minZ = Math.min(...zs) - margin, maxZ = Math.max(...zs) + margin * 0.5;
  const out: [number, number, number][] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
    if (distToPolyline(path, x, z) < minPath) continue;
    if (out.some(([ox, oz]) => (ox - x) ** 2 + (oz - z) ** 2 < gap ** 2)) continue;
    out.push([x, z, 0.75 + rnd() * 0.6]);
  }
  return out;
}

/** 점에서 꺾은선까지 거리 */
export function distToPolyline(path: readonly [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

/**
 * 듣는 쪽 상담(2026-12-12 사용자 "상담사는 들어주고, 말하는 사람이 계속 자기 마음을 열어 놔야 한다").
 * - 말이 끝나도 바로 끼어들지 않는다: 마지막 말 뒤 LISTEN_PAUSE_MS 동안 더 말하거나(마이크) 쓰는 중이면 기다렸다가, 모인 말을 한 번에 듣고 답한다.
 * - 기다리는 동안 상담사는 끄덕이고 짧은 맞장구(소리 없이 말풍선만)를 보인다.
 * - 답은 짧게(서버 mode "listen" — 질문은 드물게, 자기 이야기·조언 없이).
 */
export const LISTEN_PAUSE_MS = 2600;
export const LISTEN_NOD_MS = 2400;
export const BACKCHANNELS = ["음…", "네…", "음, 네…", "네, 듣고 있어요."] as const;
export const backchannel = (n: number) => BACKCHANNELS[Math.abs(n) % BACKCHANNELS.length];
/** 기다리는 동안 모인 말 — 한 번에 보낸다 */
export const joinPending = (parts: readonly string[]) => parts.map((p) => p.trim()).filter(Boolean).join("\n");
export const LISTEN_HINT = (name: string) => `더 하실 말이 있으면 이어서 말하거나 써 주세요. ${name}${josa(name, "이", "가")} 기다릴게요.`;
