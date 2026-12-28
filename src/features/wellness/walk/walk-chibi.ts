/**
 * 마음 산책 귀여운 캐릭터(2026-12-12 사용자 "캐릭터도 귀엽게") — 2~3등신 · 부품형(머리·옷·안경) · 동작은 코드로.
 * 색·옷·안경·흰머리는 space-avatars.ts 의 AVATARS 정의를 그대로 쓴다(마음의 대화 캐릭터 6명과 같은 사람).
 * 부품형이라 2단계 「내 모습 꾸미기」(머리 모양·색, 옷, 소품)를 여기에 붙인다.
 * 좌표: 발밑 = (0,0,0) · 앞 = +z · 키 약 1.3m.
 */
import * as THREE from "three";
import type { AvatarDef, AvatarId } from "../space-avatars";
import type { WalkAge, WalkHairStyle } from "./walk-flow";

export type HairStyle = "long" | "bob" | "shortBob" | "short" | "sidePart" | "crop";
/** 사람별 머리 모양(나이·성별에 맞춰) */
export const HAIR_OF: Record<string, HairStyle> = {
  haneul: "long", saebyeok: "bob", sol: "shortBob", bada: "short", noeul: "sidePart", baram: "crop",
};

let gradientMap: THREE.DataTexture | null = null;
/** 만화 같은 3단 명암 */
export function toonGradient(): THREE.DataTexture {
  if (gradientMap) return gradientMap;
  const d = new Uint8Array([95, 95, 95, 255, 170, 170, 170, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  gradientMap = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat);
  gradientMap.minFilter = THREE.NearestFilter; gradientMap.magFilter = THREE.NearestFilter; gradientMap.needsUpdate = true;
  return gradientMap;
}
export const toon = (color: THREE.ColorRepresentation) => new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });

let softMap: THREE.DataTexture | null = null;
/** 피부용 부드러운 명암(그림자가 옅고 단계가 촘촘) — 2026-12-12 사용자 "얼굴을 더 부드럽고 자연스럽게" */
function softGradient(): THREE.DataTexture {
  if (softMap) return softMap;
  const v = [176, 204, 226, 242, 252, 255], d = new Uint8Array(v.flatMap((x) => [x, x, x, 255]));
  softMap = new THREE.DataTexture(d, v.length, 1, THREE.RGBAFormat);
  softMap.minFilter = THREE.LinearFilter; softMap.magFilter = THREE.LinearFilter; softMap.needsUpdate = true;
  return softMap;
}

// 외곽선 — 검정 대신 따뜻한 갈색 · 얇게(얼굴은 더 얇게)
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x6a4e40, side: THREE.BackSide });

/**
 * 얼굴 그림(캔버스) — 눈(두 개의 반짝임 · 위 눈꺼풀 선 · 여성은 속눈썹 끝) · 눈썹 · 코 · 볼터치 · 입.
 * 머리 앞쪽 구면 조각에 입힌다(FACE_PHI·FACE_THETA 범위가 캔버스 전체). 상태 4가지: 눈 뜸/감음 × 입 다묾/벌림.
 */
const FACE_W = 640, FACE_H = 400;
const FACE_PHI = 2.0, FACE_THETA0 = 0.95, FACE_THETA = 1.25;
function faceCanvas(o: { closed: boolean; open: boolean; female: boolean; brow: string; age?: WalkAge; identity?: AvatarId }): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = FACE_W; c.height = FACE_H;
  const g = c.getContext("2d")!;
  // 볼터치(부드러운 번짐)
  for (const x of [104, 536]) {
    const r = g.createRadialGradient(x, 308, 2, x, 308, 42);
    r.addColorStop(0, "rgba(255,132,132,0.45)"); r.addColorStop(1, "rgba(255,132,132,0)");
    g.fillStyle = r; g.beginPath(); g.ellipse(x, 308, 48, 36, 0, 0, Math.PI * 2); g.fill();
  }
  // 얼굴별 눈썹 방향과 간격을 조금씩 다르게 — 동일한 얼굴 복제 느낌을 줄인다.
  const browTilt = o.identity === "bada" ? -10 : o.identity === "noeul" ? 5 : o.identity === "haneul" ? -5 : 0;
  g.strokeStyle = o.brow; g.globalAlpha = 0.78; g.lineCap = "round"; g.lineWidth = o.age && o.age >= 50 ? 7 : 8;
  for (const x of [192, 448]) {
    g.beginPath(); g.moveTo(x - 26, 150 + browTilt); g.quadraticCurveTo(x, 134 + browTilt / 2, x + 26, 147 - browTilt); g.stroke();
  }
  g.globalAlpha = 1;
  // 코 — 아주 옅은 점
  g.fillStyle = "rgba(170,95,75,0.28)"; g.beginPath(); g.ellipse(320, 290, 6, 4.5, 0, 0, Math.PI * 2); g.fill();
  // 연령 표현: 표정과 얼굴 비율을 유지한 채 눈가·이마의 선만 단계적으로 추가.
  const maturity = Math.max(0, Math.floor(((o.age ?? 20) - 20) / 10));
  if (maturity >= 2) {
    g.strokeStyle = `rgba(115,75,65,${maturity >= 4 ? 0.33 : 0.22})`; g.lineWidth = maturity >= 4 ? 3 : 2;
    for (const x of [122, 518]) {
      for (let j=0;j<Math.min(3,maturity-1);j++) {
        const dir = x < 320 ? -1 : 1;
        g.beginPath(); g.moveTo(x, 235+j*12); g.quadraticCurveTo(x+dir*15, 235+j*12-5, x+dir*30, 237+j*12); g.stroke();
      }
    }
  }
  // 기존 부드러운 눈 화풍은 유지하되 눈매·크기·간격을 캐릭터마다 구분.
  // 눈매는 과장하지 않고 20대의 둥근 인상과 50~60대의 차분한 인상을 대비시킨다.
  const shape = o.identity === "haneul" ? { spread: 12, width: 1.05, height: 1.07 }
    : o.identity === "bada" ? { spread: 1, width: 1.02, height: 0.90 }
    : o.identity === "sol" ? { spread: -6, width: 0.94, height: 0.88 }
    : o.identity === "baram" ? { spread: -8, width: 0.97, height: 0.87 }
    : o.identity === "noeul" ? { spread: 2, width: 0.98, height: 0.91 }
    : { spread: 4, width: 1, height: 1 };
  const eyeH = Math.max(0.78, shape.height - maturity * 0.045);
  for (const [baseX, outer] of [[192, -1], [448, 1]] as const) {
    const x = baseX + outer * shape.spread;
    const y = 240;
    if (o.closed) {
      g.strokeStyle = "#3b2a24"; g.lineWidth = 7; g.lineCap = "round";
      g.beginPath(); g.moveTo(x - 34, y + 2); g.quadraticCurveTo(x, y + 24, x + 34, y + 2); g.stroke();
      continue;
    }
    const iris = g.createLinearGradient(0, y - 50, 0, y + 50);
    iris.addColorStop(0, "#1f1512"); iris.addColorStop(0.5, "#38241e"); iris.addColorStop(1, "#8a5c45");
    g.fillStyle = iris; g.beginPath(); g.ellipse(x, y, 39 * shape.width, 49 * eyeH, 0, 0, Math.PI * 2); g.fill();
    // 반짝임 — 큰 것 위, 작은 것 아래
    g.fillStyle = "rgba(255,255,255,0.97)"; g.beginPath(); g.ellipse(x - 13, y - 19, 14, 15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,0.82)"; g.beginPath(); g.arc(x + 14, y + 19, 6.5, 0, Math.PI * 2); g.fill();
    // 위 눈꺼풀 선(+ 여성은 바깥 끝 속눈썹)
    g.strokeStyle = "#2b1d18"; g.lineWidth = 7; g.lineCap = "round";
    g.beginPath(); g.ellipse(x, y + 3, 42 * shape.width, 52 * eyeH, 0, Math.PI * 1.13, Math.PI * 1.87); g.stroke();
    if (o.female) {
      g.lineWidth = 5; g.beginPath();
      g.moveTo(x + outer * 37, y - 26); g.quadraticCurveTo(x + outer * 49, y - 34, x + outer * 53, y - 43); g.stroke();
    }
  }
  // 50~60대의 눈 아래 미세한 주름·피부결(표정은 유지).
  if (maturity >= 3) {
    g.strokeStyle = `rgba(137,91,76,${maturity === 4 ? 0.28 : 0.15})`;
    g.lineWidth = 2.4;
    for (const x of [192, 448]) {
      g.beginPath(); g.moveTo(x - 30, 305); g.quadraticCurveTo(x, 313, x + 30, 305); g.stroke();
    }
    if (maturity >= 4) {
      g.beginPath(); g.moveTo(246, 145); g.quadraticCurveTo(320, 140, 394, 145); g.stroke();
    }
  }
  // 입
  if (o.open) {
    g.fillStyle = "#7d3832"; g.beginPath(); g.ellipse(320, 336, 15, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#e58a8a"; g.beginPath(); g.ellipse(320, 342, 9, 5, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.strokeStyle = "#8a4a42"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.moveTo(305, 330); g.quadraticCurveTo(320, 342, 335, 330); g.stroke();
  }
  return c;
}

export interface ChibiPose {
  /** 걷는 중(0~1로 부드럽게 바뀐다) */
  walking: boolean;
  /** 앉음 */
  seated: boolean;
  /** 앉을 때 바닥(돗자리·풀밭)에 — 다리를 앞으로 쭉 편다 */
  floor?: boolean;
  /** 말하는 중(입이 움직인다) */
  talking: boolean;
  /** 시범 불당 절의 세부 관절 포즈. 다른 공간에서는 미사용. */
  /** V3 최초 버전의 간단한 허리 숙임(0~1). 기존 캐릭터 기본 동작은 유지. */
  simpleBow?: number;
  fullProstration?: {
    standing:number;
    prayer:number;
    kneeling:number;
    prostrate:number;
    palmsUp:number;
  };
}

export class Chibi {
  root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private hipL = new THREE.Group(); private hipR = new THREE.Group();
  private kneeL = new THREE.Group(); private kneeR = new THREE.Group();
  private armL = new THREE.Group(); private armR = new THREE.Group();
  private palmL: THREE.Mesh | null = null; private palmR: THREE.Mesh | null = null;
  private faceTex: THREE.CanvasTexture[] = [];
  private faceMat!: THREE.MeshToonMaterial;
  private faceK = 0;
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private phase = 0; private walkW = 0; private sitW = 0; private floorW = 0; private t = 0;
  private blinkIn = 2 + Math.random() * 3; private blinkT = 0;
  private nodT = 0; private waveT = 0;
  pose: ChibiPose = { walking: false, seated: false, talking: false };
  /** 걸음 빠르기(m/s) — 다리 흔드는 빠르기를 맞춘다 */
  speed = 0.9;

  /** over = 내 모습 꾸미기 색(머리·윗옷 · null 이면 그 사람 기본색) */
  constructor(public id: AvatarId, def: AvatarDef, over: { hair?: string | null; top?: string | null; age?: WalkAge; style?: WalkHairStyle } = {}) {
    const m = (c: THREE.ColorRepresentation) => { const x = toon(c); this.mats.push(x); return x; };
    const g = <T extends THREE.BufferGeometry>(x: T) => { this.geos.push(x); return x; };
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, outline = false, k = 1.045) => {
      const me = new THREE.Mesh(geo, mat); me.castShadow = true;
      if (outline) { const o = new THREE.Mesh(geo, OUTLINE); o.scale.setScalar(k); me.add(o); }
      return me;
    };
    const skin = new THREE.MeshToonMaterial({ color: def.skin, gradientMap: softGradient() }); this.mats.push(skin);
    const hairC = new THREE.Color(over.hair ?? def.hair);
    if (!over.hair) {
      if (over.age && over.age >= 50) hairC.lerp(new THREE.Color(over.age >= 60 ? "#c4c2bd" : "#8e8b85"), over.age >= 60 ? 0.65 : 0.30);
      if (def.gray) hairC.lerp(new THREE.Color(def.gray), def.id === "baram" ? 0.55 : 0.3);
      hairC.lerp(new THREE.Color(0x6a4a36), 0.2); // 새까만 머리는 딱딱해 보여 살짝 갈색 쪽으로
    }
    // 살구색 옷이 살빛과 거의 같으면(새벽 블라우스 · 꾸미기 살구색) 밝은 바닷가에서 맨살처럼 보인다 → 조금 짙고 또렷하게
    const skinC = new THREE.Color(def.skin);
    const apart = (c: THREE.ColorRepresentation) => {
      const x = new THREE.Color(c);
      if (Math.hypot(x.r - skinC.r, x.g - skinC.g, x.b - skinC.b) < 0.16) x.offsetHSL(-0.01, 0.18, -0.1);
      return x;
    };
    const hair = m(hairC), shirt = m(apart(over.top ?? def.shirt)), inner = m(apart(def.inner)), pants = m(def.pants), shoe = m(0x4a3b33);

    this.root.add(this.body);
    // ---- 다리(골반 0.30) ----
    const thigh = g(new THREE.CapsuleGeometry(0.058, 0.09, 4, 10)), shin = g(new THREE.CapsuleGeometry(0.052, 0.07, 4, 10));
    const shoeGeo = g(new THREE.SphereGeometry(0.07, 12, 8));
    for (const [hip, knee, x] of [[this.hipL, this.kneeL, 0.075], [this.hipR, this.kneeR, -0.075]] as const) {
      hip.position.set(x, 0.3, 0); this.body.add(hip);
      const th = mesh(thigh, pants, true); th.position.y = -0.075; hip.add(th);
      knee.position.y = -0.15; hip.add(knee);
      const sh = mesh(shin, pants, true); sh.position.y = -0.06; knee.add(sh);
      const s = mesh(shoeGeo, shoe, true); s.scale.set(0.95, 0.62, 1.3); s.position.set(0, -0.13, 0.025); knee.add(s);
    }
    // ---- 몸통 ----
    const torso = mesh(g(new THREE.CapsuleGeometry(0.15, 0.12, 6, 14)), shirt, true, 1.035);
    torso.scale.set(1, 1, 0.82); torso.position.y = 0.46; this.body.add(torso);
    // 옷 모양: 카디건 = 앞섶에 안쪽 옷 · 셔츠/블라우스 = 깃 · 스웨터 = 둥근 목
    if (def.top === "cardigan") {
      const strip = mesh(g(new THREE.BoxGeometry(0.075, 0.24, 0.02)), inner); strip.position.set(0, 0.47, 0.125); strip.castShadow = false; this.body.add(strip);
    }
    const collar = mesh(g(new THREE.TorusGeometry(0.075, 0.022, 6, 16)), def.top === "sweater" ? shirt : inner);
    collar.rotation.x = Math.PI / 2; collar.position.y = 0.655; this.body.add(collar);
    // ---- 팔(어깨 0.6) ----
    const armGeo = g(new THREE.CapsuleGeometry(0.046, 0.14, 4, 10)), handGeo = g(new THREE.SphereGeometry(0.048, 12, 8));
    for (const [arm, x] of [[this.armL, 0.175], [this.armR, -0.175]] as const) {
      arm.position.set(x, 0.6, 0); arm.rotation.z = x > 0 ? 0.12 : -0.12; this.body.add(arm);
      const a = mesh(armGeo, shirt, true); a.position.y = -0.1; arm.add(a);
      const h = mesh(handGeo, skin, true); h.position.y = -0.21; arm.add(h);
      // 펼친 손바닥 윗면: 평상시에는 숨기고 오체투지에서만 보여준다.
      const palm = mesh(g(new THREE.SphereGeometry(1, 12, 8)), skin);
      palm.scale.set(.083,.015,.079);
      palm.position.set(0,-.22,.052);
      palm.visible = false;
      arm.add(palm);
      if (x > 0) this.palmL = palm; else this.palmR = palm;
    }
    // ---- 머리(목 0.68 · 머리 지름 0.54) ----
    this.head.position.y = 0.68; this.body.add(this.head);
    const HR = 0.27, hc = new THREE.Vector3(0, 0.25, 0);
    const face = new THREE.Group(); face.position.copy(hc);
    // 모델 자체의 얼굴 너비·길이 조정. 2D 실험판이 아닌 기존 Chibi 얼굴을 변형한다.
    const age = over.age ?? def.age;
    const maturity = Math.max(0, (age - 20) / 40);
    const identityWidth = def.id === "bada" ? 1.07 : def.id === "haneul" ? 0.96 : def.id === "baram" ? 1.035 : def.id === "sol" ? 0.97 : 1;
    const identityHeight = def.id === "saebyeok" ? 1.015 : def.id === "noeul" ? 1.035 : 1;
    face.scale.set(1.03 * identityWidth * (1 + maturity * 0.055), 0.96 * identityHeight * (1 - maturity * 0.045), 0.96);
    this.head.add(face);
    const skull = mesh(g(new THREE.SphereGeometry(HR, 40, 28)), skin, true, 1.018); face.add(skull);
    // 얼굴 그림 조각(머리보다 아주 조금 바깥) — 눈·눈썹·코·볼·입
    const brow = "#" + new THREE.Color(over.hair ?? def.hair).lerp(new THREE.Color(def.skin), 0.15).getHexString();
    this.faceTex = [false, true].flatMap((open) => [false, true].map((closed) => {
      const t = new THREE.CanvasTexture(faceCanvas({ closed, open, female: def.gender === "f", brow, age: over.age, identity: def.id }));
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })); // [뜸·다묾, 감음·다묾, 뜸·벌림, 감음·벌림]
    this.faceMat = new THREE.MeshToonMaterial({ map: this.faceTex[0], transparent: true, gradientMap: softGradient(), polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    this.mats.push(this.faceMat);
    const facePatch = new THREE.Mesh(g(new THREE.SphereGeometry(HR * 1.004, 40, 24, Math.PI / 2 - FACE_PHI / 2, FACE_PHI, FACE_THETA0, FACE_THETA)), this.faceMat);
    face.add(facePatch);
    for (const x of [-1, 1]) {
      const ear = mesh(g(new THREE.SphereGeometry(0.05, 10, 8)), skin); ear.scale.set(0.55, 0.85, 0.6); ear.position.set(x * 0.268, 0.23, 0); this.head.add(ear);
    }
    if (def.glasses) {
      const gm = m(0x3b3330);
      for (const x of [-1, 1]) { const r = new THREE.Mesh(g(new THREE.TorusGeometry(0.058, 0.006, 6, 24)), gm); r.position.set(x * 0.106, 0.214, 0.268); r.rotation.y = x * 0.2; this.head.add(r); }
      const br = new THREE.Mesh(g(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 5)), gm); br.rotation.z = Math.PI / 2; br.position.set(0, 0.222, 0.276); this.head.add(br);
    }
    this.buildHair(over.style && over.style !== "default" ? over.style : (HAIR_OF[def.id] ?? "short"), hair, hc, HR, mesh, g);
    this.root.traverse((o) => { o.frustumCulled = true; });
  }

  private buildHair(style: HairStyle, hair: THREE.Material, hc: THREE.Vector3, HR: number,
    mesh: (geo: THREE.BufferGeometry, mat: THREE.Material, outline?: boolean, k?: number) => THREE.Mesh,
    g: <T extends THREE.BufferGeometry>(x: T) => T) {
    const long = style === "long", bob = style === "bob" || style === "shortBob";
    // 정수리 덮개(뒤로 더 내려온다)
    const cap = mesh(g(new THREE.SphereGeometry(HR * 1.07, 28, 18, 0, Math.PI * 2, 0, Math.PI * (bob ? 0.62 : long ? 0.6 : 0.5))), hair, true, 1.03);
    cap.position.copy(hc).add(new THREE.Vector3(0, 0.02, -0.025)); cap.rotation.x = -0.46; this.head.add(cap);
    // 앞머리 — 갈래 셋(덩어리 하나보다 자연스럽다) · 이마 곡면을 따라 기울인다
    const tuft = g(new THREE.SphereGeometry(1, 18, 12));
    const short = style === "crop" || style === "short", part = style === "sidePart" ? 0.05 : 0;
    const tufts: [number, number, number][] = style === "sidePart" ? [[-0.12, 0.1, 0.11], [-0.01, 0.12, 0.1], [0.12, 0.08, 0.085]] : [[-0.115, 0.095, 0.1], [0, 0.115, 0.105], [0.115, 0.095, 0.1]];
    for (const [x, sx, len] of tufts) {
      const b = mesh(tuft, hair);
      const yy = short ? 0.2 : 0.18;
      b.scale.set(sx, (short ? 0.55 : 0.85) * len * 0.75, 0.07);
      b.position.copy(hc).add(new THREE.Vector3(x + part, yy, Math.sqrt(Math.max(0, (HR * 1.02) ** 2 - x * x - yy * yy)) - 0.025));
      b.rotation.set(0.62, x * 1.6, -x * 1.5 - (style === "sidePart" ? 0.2 : 0));
      this.head.add(b);
    }
    // 결을 살린 옆가르마·스포츠형의 앞머리: 단순한 세 갈래 모양을 보완.
    if (style === "sidePart" || style === "crop") {
      const fine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.10 });
      this.mats.push(fine);
      for (let i = 0; i < 4; i++) {
        const strand = mesh(g(new THREE.CapsuleGeometry(0.006, 0.065 + i * 0.008, 3, 6)), fine);
        strand.position.copy(hc).add(new THREE.Vector3(-0.12 + i * 0.07, 0.235 - i * 0.014, 0.13));
        strand.rotation.z = style === "sidePart" ? -0.45 : 0.22;
        this.head.add(strand);
      }
    }
    // 나이/헤어 색 선택과 별개로 헤어스타일별 실제 실루엣 차이를 확보한다.
    // 옆 가르마는 측면 볼륨, 숏컷은 짧은 옆머리, 긴 머리는 어깨 옆까지 내려오는 머리다.
    if (style === "sidePart") {
      const sweep = mesh(g(new THREE.SphereGeometry(1, 20, 12)), hair);
      sweep.scale.set(0.18, 0.068, 0.13);
      sweep.position.copy(hc).add(new THREE.Vector3(0.065, 0.205, 0.12));
      sweep.rotation.z = -0.35;
      this.head.add(sweep);
      const side = mesh(g(new THREE.SphereGeometry(1, 16, 12)), hair);
      side.scale.set(0.074, 0.13, 0.105);
      side.position.copy(hc).add(new THREE.Vector3(0.23, -0.005, -0.01));
      this.head.add(side);
    }
    if (style === "short" || style === "crop") {
      for (const x of [-1, 1]) {
        const side = mesh(g(new THREE.SphereGeometry(1, 16, 10)), hair);
        side.scale.set(style === "crop" ? 0.045 : 0.058, 0.075, 0.09);
        side.position.copy(hc).add(new THREE.Vector3(x * 0.235, 0.015, -0.02));
        this.head.add(side);
      }
    }
    if (long) {
      for (const x of [-1, 1]) {
        const lock = mesh(g(new THREE.CapsuleGeometry(0.068, 0.31, 6, 12)), hair);
        lock.position.copy(hc).add(new THREE.Vector3(x * 0.218, -0.20, -0.018));
        lock.rotation.z = x * 0.10;
        this.head.add(lock);
      }
      const back = mesh(g(new THREE.CapsuleGeometry(0.19, 0.22, 6, 14)), hair, true, 1.03);
      back.scale.set(1.3, 1, 0.55); back.position.copy(hc).add(new THREE.Vector3(0, -0.2, -0.13)); this.head.add(back);
    }
    if (bob) {
      const s = style === "shortBob" ? 0.70 : 1.06;
      for (const x of [-1, 1]) {
        const side = mesh(g(new THREE.SphereGeometry(1, 14, 10)), hair, true, 1.04);
        side.scale.set(0.085 * s, 0.17 * s, 0.17); side.position.copy(hc).add(new THREE.Vector3(x * 0.235, -0.07, -0.03)); this.head.add(side);
      }
      const nape = mesh(g(new THREE.SphereGeometry(1, 14, 10)), hair);
      nape.scale.set(0.24, 0.15 * s, 0.13); nape.position.copy(hc).add(new THREE.Vector3(0, -0.1, -0.17)); this.head.add(nape);
    }
  }

  nod() { this.nodT = 1.2; }
  wave() { this.waveT = 1.8; }

  update(dt: number) {
    this.t += dt;
    const p = this.pose;
    this.walkW += ((p.walking ? 1 : 0) - this.walkW) * Math.min(1, dt * 6);
    this.sitW += ((p.seated ? 1 : 0) - this.sitW) * Math.min(1, dt * 4);
    this.floorW += ((p.floor ? 1 : 0) - this.floorW) * Math.min(1, dt * 6);
    const f = this.floorW;
    this.phase += dt * (this.speed / 0.34) * Math.PI * this.walkW;
    const w = this.walkW, s = this.sitW, sw = Math.sin(this.phase);
    // 걷기: 다리·팔 번갈아 · 몸 살짝 통통
    const legW = 0.62 * w;
    this.hipL.rotation.x = sw * legW - 1.5 * s;
    this.hipR.rotation.x = -sw * legW - 1.5 * s;
    const kneeSit = (1.45 * (1 - f) + 0.12 * f) * s; // 바닥이면 무릎을 거의 편다
    this.kneeL.rotation.x = Math.max(0, -sw) * 0.75 * w + kneeSit;
    this.kneeR.rotation.x = Math.max(0, sw) * 0.75 * w + kneeSit;
    // 앉으면 다리를 조금씩 흔든다(대롱대롱)
    if (s > 0.5) { const k = 0.12 * s * (1 - 0.6 * f); this.kneeL.rotation.x += Math.sin(this.t * 1.6) * k; this.kneeR.rotation.x += Math.sin(this.t * 1.6 + 1.3) * k; }
    const armSwing = 0.55 * w;
    const aL = -sw * armSwing - 0.55 * s;
    let aR = sw * armSwing - 0.55 * s, zR = -0.12;
    if (this.waveT > 0) { this.waveT -= dt; zR = -2.5 + Math.sin(this.t * 10) * 0.25; aR = 0; }
    this.armL.rotation.x = aL; this.armR.rotation.x = aR; this.armR.rotation.z = zR;
    const breathe = Math.sin(this.t * 2) * 0.006;
    this.body.position.y = Math.abs(sw) * 0.028 * w + breathe - (0.035 * (1 - f) + 0.245 * f) * s;
    this.body.position.z = -0.07 * s * (1 - f);
    this.body.rotation.z = sw * 0.04 * w;
    // 머리: 살짝 흔들림 · 끄덕임
    let pitch = Math.sin(this.t * 0.9) * 0.03;
    if (this.nodT > 0) { this.nodT -= dt; pitch += Math.max(0, Math.sin((1.2 - this.nodT) * 9)) * 0.22; }
    this.head.rotation.x = pitch; this.head.rotation.y = Math.sin(this.t * 0.6) * 0.06; this.head.rotation.z = Math.sin(this.t * 0.7) * 0.03;
    // 기존 Chibi 애니메이션 후에 절 포즈를 적용. 몸 전체를 한 덩어리로
    // 돌리는 대신 고관절/무릎/어깨/손바닥을 독립적으로 움직인다.
    const bow = p.fullProstration;
    if (bow) {
      const kneel = bow.kneeling, lean = bow.prostrate, prayer = bow.prayer;
      this.body.rotation.x = .20 * kneel + 1.12 * lean;
      this.body.position.y -= .10 * kneel + .12 * lean;
      this.body.position.z += .13 * lean;
      this.hipL.rotation.x = -1.05 * kneel;
      this.hipR.rotation.x = -1.05 * kneel;
      this.kneeL.rotation.x = 1.55 * kneel;
      this.kneeR.rotation.x = 1.55 * kneel;
      this.armL.rotation.x = -.84 * prayer - 1.50 * lean + .36 * bow.palmsUp;
      this.armR.rotation.x = -.84 * prayer - 1.50 * lean + .36 * bow.palmsUp;
      this.armL.rotation.z = -.70 * prayer - .12 * lean;
      this.armR.rotation.z = .70 * prayer + .12 * lean;
      this.head.rotation.x -= .18 * lean;
    } else if (p.simpleBow && p.simpleBow > 0) {
      // Bend only at the torso while feet and hips stay grounded.
      // This is the simple first temple bow, not a full prostration.
      const a=Math.max(0,Math.min(1,p.simpleBow));
      this.body.rotation.x=-.67*a;
      this.body.position.y-=.065*a;
      this.head.rotation.x=-.18*a;
      this.armL.rotation.x=-.28*a;
      this.armR.rotation.x=-.28*a;
      this.armL.rotation.z=.2*a;
      this.armR.rotation.z=-.2*a;
    } else {
      this.body.rotation.x = 0;
      this.armL.rotation.z = .12;
      this.armR.rotation.z = -.12;
    }
    const up=bow?.palmsUp ?? 0;
    for (const [palm,arm] of [[this.palmL,this.armL],[this.palmR,this.armR]] as const) {
      if (!palm) continue;
      palm.visible=up>.015;
      if (palm.visible) {
        // 손바닥 표면의 법선이 하늘(+Y)을 향하도록 월드 회전을 상쇄.
        arm.updateWorldMatrix(true,false);
        palm.quaternion.copy(arm.getWorldQuaternion(new THREE.Quaternion()).invert());
        palm.scale.set(.083,Math.max(.009,.018*up),.079);
      }
    }
    // 눈 깜빡임
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0.13; this.blinkIn = 2.2 + Math.random() * 3.2; }
    if (this.blinkT > 0) this.blinkT -= dt;
    // 얼굴 그림: 눈(뜸/감음) × 입(다묾/벌림 — 말하는 동안 번갈아)
    const k = (this.blinkT > 0 ? 1 : 0) + (p.talking && Math.sin(this.t * 13) > 0 ? 2 : 0);
    if (k !== this.faceK) { this.faceK = k; this.faceMat.map = this.faceTex[k]; }
  }

  /** 머리 꼭대기(세계 좌표) — 말풍선 자리 */
  headTop(out = new THREE.Vector3()) {
    return this.head.localToWorld(out.set(0, 0.6, 0));
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.mats) m.dispose();
    for (const t of this.faceTex) t.dispose();
    for (const g of this.geos) g.dispose();
  }
}
