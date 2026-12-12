/**
 * 마음 산책 귀여운 캐릭터(2026-12-12 사용자 "캐릭터도 귀엽게") — 2~3등신 · 부품형(머리·옷·안경) · 동작은 코드로.
 * 색·옷·안경·흰머리는 space-avatars.ts 의 AVATARS 정의를 그대로 쓴다(마음의 대화 캐릭터 6명과 같은 사람).
 * 부품형이라 2단계 「내 모습 꾸미기」(머리 모양·색, 옷, 소품)를 여기에 붙인다.
 * 좌표: 발밑 = (0,0,0) · 앞 = +z · 키 약 1.3m.
 */
import * as THREE from "three";
import type { AvatarDef, AvatarId } from "../space-avatars";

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

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x3a2f2a, side: THREE.BackSide });

export interface ChibiPose {
  /** 걷는 중(0~1로 부드럽게 바뀐다) */
  walking: boolean;
  /** 앉음 */
  seated: boolean;
  /** 말하는 중(입이 움직인다) */
  talking: boolean;
}

export class Chibi {
  root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private hipL = new THREE.Group(); private hipR = new THREE.Group();
  private kneeL = new THREE.Group(); private kneeR = new THREE.Group();
  private armL = new THREE.Group(); private armR = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth!: THREE.Mesh;
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private phase = 0; private walkW = 0; private sitW = 0; private t = 0;
  private blinkIn = 2 + Math.random() * 3; private blinkT = 0;
  private nodT = 0; private waveT = 0;
  pose: ChibiPose = { walking: false, seated: false, talking: false };
  /** 걸음 빠르기(m/s) — 다리 흔드는 빠르기를 맞춘다 */
  speed = 0.9;

  constructor(public id: AvatarId, def: AvatarDef) {
    const m = (c: THREE.ColorRepresentation) => { const x = toon(c); this.mats.push(x); return x; };
    const g = <T extends THREE.BufferGeometry>(x: T) => { this.geos.push(x); return x; };
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, outline = false, k = 1.045) => {
      const me = new THREE.Mesh(geo, mat); me.castShadow = true;
      if (outline) { const o = new THREE.Mesh(geo, OUTLINE); o.scale.setScalar(k); me.add(o); }
      return me;
    };
    const skin = m(def.skin), hairC = new THREE.Color(def.hair);
    if (def.gray) hairC.lerp(new THREE.Color(def.gray), def.id === "baram" ? 0.55 : 0.3);
    const hair = m(hairC), shirt = m(def.shirt), inner = m(def.inner), pants = m(def.pants), shoe = m(0x4a3b33);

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
    }
    // ---- 머리(목 0.68 · 머리 지름 0.54) ----
    this.head.position.y = 0.68; this.body.add(this.head);
    const HR = 0.27, hc = new THREE.Vector3(0, 0.25, 0);
    const skull = mesh(g(new THREE.SphereGeometry(HR, 28, 20)), skin, true, 1.03); skull.position.copy(hc); skull.scale.set(1.02, 0.96, 0.95); this.head.add(skull);
    for (const x of [-1, 1]) {
      const ear = mesh(g(new THREE.SphereGeometry(0.05, 10, 8)), skin); ear.scale.set(0.55, 0.85, 0.6); ear.position.set(x * 0.268, 0.23, 0); this.head.add(ear);
    }
    // 눈(깜빡인다) · 반짝임 · 볼터치 · 입
    const eyeMat = m(0x2a211d), white = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.mats.push(white);
    const eyeGeo = g(new THREE.SphereGeometry(0.036, 14, 10)), hiGeo = g(new THREE.SphereGeometry(0.012, 8, 6));
    for (const x of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, eyeMat); e.scale.set(0.85, 1.25, 0.5); e.position.set(x * 0.095, 0.235, 0.247); this.head.add(e); this.eyes.push(e);
      const hi = new THREE.Mesh(hiGeo, white); hi.position.set(0.012, 0.016, 0.03); e.add(hi);
      const brow = new THREE.Mesh(g(new THREE.CapsuleGeometry(0.008, 0.045, 3, 6)), hair); brow.rotation.z = Math.PI / 2 + x * 0.12; brow.position.set(x * 0.097, 0.315, 0.245); this.head.add(brow);
    }
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: 0.38, depthWrite: false }); this.mats.push(blushMat);
    for (const x of [-1, 1]) {
      const b = new THREE.Mesh(g(new THREE.CircleGeometry(0.038, 16)), blushMat);
      b.position.set(x * 0.158, 0.165, 0.222); b.rotation.y = x * 0.6; this.head.add(b);
    }
    this.mouth = new THREE.Mesh(g(new THREE.TorusGeometry(0.026, 0.0075, 6, 12, Math.PI)), m(0x8a3f3a));
    this.mouth.rotation.z = Math.PI; this.mouth.position.set(0, 0.155, 0.262); this.head.add(this.mouth);
    if (def.glasses) {
      const gm = m(0x3b3330);
      for (const x of [-1, 1]) { const r = new THREE.Mesh(g(new THREE.TorusGeometry(0.05, 0.0065, 6, 20)), gm); r.position.set(x * 0.095, 0.235, 0.268); this.head.add(r); }
      const br = new THREE.Mesh(g(new THREE.CylinderGeometry(0.005, 0.005, 0.09, 5)), gm); br.rotation.z = Math.PI / 2; br.position.set(0, 0.245, 0.272); this.head.add(br);
    }
    this.buildHair(HAIR_OF[def.id] ?? "short", hair, hc, HR, mesh, g);
    this.root.traverse((o) => { o.frustumCulled = true; });
  }

  private buildHair(style: HairStyle, hair: THREE.Material, hc: THREE.Vector3, HR: number,
    mesh: (geo: THREE.BufferGeometry, mat: THREE.Material, outline?: boolean, k?: number) => THREE.Mesh,
    g: <T extends THREE.BufferGeometry>(x: T) => T) {
    const long = style === "long", bob = style === "bob" || style === "shortBob";
    // 정수리 덮개(뒤로 더 내려온다)
    const cap = mesh(g(new THREE.SphereGeometry(HR * 1.07, 28, 18, 0, Math.PI * 2, 0, Math.PI * (bob ? 0.62 : long ? 0.6 : 0.5))), hair, true, 1.03);
    cap.position.copy(hc).add(new THREE.Vector3(0, 0.02, -0.02)); cap.rotation.x = -0.32; this.head.add(cap);
    // 앞머리
    const bangs = mesh(g(new THREE.SphereGeometry(1, 16, 10)), hair);
    bangs.scale.set(style === "crop" ? 0.21 : 0.25, style === "crop" ? 0.06 : 0.085, 0.12);
    bangs.position.copy(hc).add(new THREE.Vector3(style === "sidePart" ? 0.04 : 0, 0.13, 0.17)); bangs.rotation.x = 0.55;
    if (style === "sidePart") bangs.rotation.z = -0.25;
    this.head.add(bangs);
    if (long) {
      const back = mesh(g(new THREE.CapsuleGeometry(0.19, 0.22, 6, 14)), hair, true, 1.03);
      back.scale.set(1.3, 1, 0.55); back.position.copy(hc).add(new THREE.Vector3(0, -0.2, -0.13)); this.head.add(back);
    }
    if (bob) {
      const s = style === "shortBob" ? 0.85 : 1;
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
    this.phase += dt * (this.speed / 0.34) * Math.PI * this.walkW;
    const w = this.walkW, s = this.sitW, sw = Math.sin(this.phase);
    // 걷기: 다리·팔 번갈아 · 몸 살짝 통통
    const legW = 0.62 * w;
    this.hipL.rotation.x = sw * legW - 1.5 * s;
    this.hipR.rotation.x = -sw * legW - 1.5 * s;
    this.kneeL.rotation.x = Math.max(0, -sw) * 0.75 * w + 1.45 * s;
    this.kneeR.rotation.x = Math.max(0, sw) * 0.75 * w + 1.45 * s;
    // 앉으면 다리를 조금씩 흔든다(대롱대롱)
    if (s > 0.5) { this.kneeL.rotation.x += Math.sin(this.t * 1.6) * 0.12 * s; this.kneeR.rotation.x += Math.sin(this.t * 1.6 + 1.3) * 0.12 * s; }
    const armSwing = 0.55 * w;
    const aL = -sw * armSwing - 0.55 * s;
    let aR = sw * armSwing - 0.55 * s, zR = -0.12;
    if (this.waveT > 0) { this.waveT -= dt; zR = -2.5 + Math.sin(this.t * 10) * 0.25; aR = 0; }
    this.armL.rotation.x = aL; this.armR.rotation.x = aR; this.armR.rotation.z = zR;
    const breathe = Math.sin(this.t * 2) * 0.006;
    this.body.position.y = Math.abs(sw) * 0.028 * w + breathe - 0.035 * s;
    this.body.position.z = -0.07 * s;
    this.body.rotation.z = sw * 0.04 * w;
    // 머리: 살짝 흔들림 · 끄덕임
    let pitch = Math.sin(this.t * 0.9) * 0.03;
    if (this.nodT > 0) { this.nodT -= dt; pitch += Math.max(0, Math.sin((1.2 - this.nodT) * 9)) * 0.22; }
    this.head.rotation.x = pitch; this.head.rotation.y = Math.sin(this.t * 0.6) * 0.06; this.head.rotation.z = Math.sin(this.t * 0.7) * 0.03;
    // 눈 깜빡임
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0.13; this.blinkIn = 2.2 + Math.random() * 3.2; }
    if (this.blinkT > 0) this.blinkT -= dt;
    for (const e of this.eyes) e.scale.y = this.blinkT > 0 ? 0.15 : 1.25;
    // 입
    this.mouth.scale.y = p.talking ? 1 + Math.abs(Math.sin(this.t * 13)) * 1.6 : 1;
  }

  /** 머리 꼭대기(세계 좌표) — 말풍선 자리 */
  headTop(out = new THREE.Vector3()) {
    return this.head.localToWorld(out.set(0, 0.6, 0));
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
  }
}
