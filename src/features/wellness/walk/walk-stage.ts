/**
 * 마음 산책 0단계 그레이박스 — three.js 장면(문 앞 · 숲길 · 벤치). 흐름·대사는 walk-flow.ts, 화면은 WalkProto.tsx.
 * 그레이박스 원칙: 공간은 상자·원기둥·다면체만(에셋 없음) · 사람만 지금 마음 쉼터 3D 캐릭터(GLB · 걷기/앉기 동작)를 그대로 쓴다
 *   → 「캐릭터가 이 세계와 어울리는지」를 0단계에서 같이 본다(기획 「아트와 기술 방향」).
 * 좌표: m · x 오른쪽 · z 화면 바깥(+) · 사람 모델은 +z 를 본다(yaw = atan2(dx, dz)).
 */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadAsset, modelOf } from "../space-3d";
import type { AvatarId } from "../space-avatars";
import { FOREST_PATH, SIDE_OFFSET, WALK_SPEED, treeSpots, NEAR_DIST } from "./walk-flow";

export interface ScreenPt { x: number; y: number }
export interface WalkHeads { me: ScreenPt | null; counselor: ScreenPt | null }
export interface WalkStage {
  setMe(a: AvatarId): void;
  setCounselor(a: AvatarId | null): void;
  /** 문 앞(사람은 문 옆에서 이쪽을 본다 · 문 닫힘 · 상담사 숨김) */
  toDoor(): void;
  openDoor(): Promise<void>;
  /** 숲길 시작(갈림길 표지판 앞) */
  toStart(): void;
  /** 상담사가 길 저편에서 걸어와 내 옆에 선다 */
  meet(): Promise<void>;
  /** 둘이 나란히 길 끝까지 — 끝이 NEAR_DIST 안으로 들어오면 onNear 한 번 */
  walk(onNear: () => void): Promise<void>;
  /** 벤치 앞으로 가서 앉는다 */
  sit(): Promise<void>;
  standUp(): Promise<void>;
  dispose(): void;
}

const PERSON_H = 1.7;
const DOOR = new THREE.Vector3(-70, 0, 30);
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t: number) => t * t * (3 - 2 * t);
const yawOf = (v: THREE.Vector3) => Math.atan2(v.x, v.z);
const leftOf = (t: THREE.Vector3) => new THREE.Vector3(t.z, 0, -t.x);

type Act = "walk" | "sitdown" | "seat" | "standup" | "stand";

export function createWalkStage(canvas: HTMLCanvasElement, onFrame: (h: WalkHeads) => void): WalkStage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const SKY = 0xe4ece6;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 22, 60);
  const cam = new THREE.PerspectiveCamera(32, 9 / 16, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x7d8a68, 1.15));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(8, 14, 6); scene.add(sun);

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const lambert = (color: number, flat = false) => keep(new THREE.MeshLambertMaterial({ color, flatShading: flat }));

  // ---- 땅 ----
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 300)), lambert(0xa3b593));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // ---- 숲길 ----
  const curve = new THREE.CatmullRomCurve3(FOREST_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const L = curve.getLength();
  const u = (s: number) => Math.min(1, Math.max(0, s / L));
  const pathAt = (s: number) => curve.getPointAt(u(s));
  const tanAt = (s: number) => { const t = curve.getTangentAt(u(s)); t.y = 0; return t.normalize(); };
  {
    const N = 220, W = 0.85, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * L, p = pathAt(s), n = leftOf(tanAt(s));
      pos.push(p.x + n.x * W, 0.012, p.z + n.z * W, p.x - n.x * W, 0.012, p.z - n.z * W);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, lambert(0xd9ceb6)));
  }

  // ---- 나무(그레이박스: 원기둥 줄기 + 다면체 잎) ----
  // 카메라와 사람 사이에 들어온 나무는 줄어든다(쿼터뷰에서 앞 나무가 사람을 가리지 않게 · treeK = 지금 크기 비율)
  const spots = treeSpots(FOREST_PATH, 110);
  const treeK = spots.map(() => 1);
  const trunk = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.11, 0.16, 1.5, 6)), lambert(0x7d6c5a, true), spots.length);
  const crown = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), lambert(0x6e8f69, true), spots.length);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const setTree = (i: number, k: number) => {
    const [x, z, s0] = spots[i], s = s0 * Math.max(0.001, k);
    _q.identity(); _m.compose(_p.set(x, 0.75 * s, z), _q, _s.set(s, s, s)); trunk.setMatrixAt(i, _m);
    _q.setFromAxisAngle(UP, (i * 1.7) % 6.28);
    _m.compose(_p.set(x, 1.5 * s + 0.95 * s, z), _q, _s.set(1.15 * s, 1.45 * s, 1.15 * s)); crown.setMatrixAt(i, _m);
  };
  spots.forEach((_, i) => setTree(i, 1));
  scene.add(trunk, crown);
  /** 카메라(위)에서 보는 곳(아래) 사이 땅 위 띠 안에 있으면 가린다 */
  const updateTrees = (dt: number, from: THREE.Vector3, to: THREE.Vector3) => {
    const ax = from.x, az = from.z, dx = to.x - ax, dz = to.z - az, len2 = dx * dx + dz * dz || 1;
    let dirty = false;
    spots.forEach(([x, z, s], i) => {
      const t = ((x - ax) * dx + (z - az) * dz) / len2;
      const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
      const hide = t > -0.15 && t < 0.92 && d < 1.25 * s + 0.6;
      const want = hide ? 0 : 1, k = treeK[i] + (want - treeK[i]) * Math.min(1, dt * 6);
      if (Math.abs(k - treeK[i]) > 0.002) { treeK[i] = k; setTree(i, k); dirty = true; }
    });
    if (dirty) { trunk.instanceMatrix.needsUpdate = true; crown.instanceMatrix.needsUpdate = true; }
  };

  // ---- 갈림길 표지판(시작점 왼쪽) ----
  const T0 = tanAt(0), N0 = leftOf(T0), START = pathAt(0);
  const label = (text: string, w = 256, h = 64) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
    g.fillStyle = "#efe6d3"; g.fillRect(0, 0, w, h); g.fillStyle = "#5a4a3a";
    g.font = `600 ${Math.round(h * 0.48)}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2 + 2);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  {
    const sign = new THREE.Group();
    sign.position.copy(START).addScaledVector(N0, 2.5).addScaledVector(T0, 0.3); // 상담사가 서는 자리(왼쪽 0.85m)와 겹치지 않게
    const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 8)), lambert(0x8a7560));
    post.position.y = 1.15; sign.add(post);
    const boardGeo = keep(new THREE.BoxGeometry(0.95, 0.24, 0.04));
    ["숲길", "바닷가", "꽃밭 언덕", "밤 모닥불"].forEach((t, i) => {
      const b = new THREE.Mesh(boardGeo, [lambert(0xcbb898), lambert(0xcbb898), lambert(0xcbb898), lambert(0xcbb898),
        keep(new THREE.MeshLambertMaterial({ map: label(t) })), keep(new THREE.MeshLambertMaterial({ map: label(t) }))]);
      b.position.set(i % 2 ? -0.42 : 0.42, 2.0 - i * 0.3, 0); b.rotation.y = (i % 2 ? -1 : 1) * 0.35;
      sign.add(b);
    });
    sign.rotation.y = yawOf(T0);
    scene.add(sign);
  }

  // ---- 벤치·연못(길 끝) ----
  const E = pathAt(L), TE = tanAt(L), NE = leftOf(TE);
  const BENCH = E.clone().addScaledVector(NE, 1.15);
  const SIT_YAW = yawOf(NE.clone().negate()); // 앉으면 길·연못 쪽을 본다
  {
    const bench = new THREE.Group(); bench.position.copy(BENCH); bench.rotation.y = SIT_YAW;
    const wood = lambert(0x9c7b5c, true);
    const seat = new THREE.Mesh(keep(new THREE.BoxGeometry(1.7, 0.07, 0.44)), wood); seat.position.set(0, 0.45, 0); bench.add(seat);
    const back = new THREE.Mesh(keep(new THREE.BoxGeometry(1.7, 0.36, 0.06)), wood); back.position.set(0, 0.74, -0.22); back.rotation.x = -0.12; bench.add(back);
    const legGeo = keep(new THREE.BoxGeometry(0.07, 0.45, 0.4));
    for (const x of [-0.75, 0.75]) { const l = new THREE.Mesh(legGeo, wood); l.position.set(x, 0.225, 0); bench.add(l); }
    scene.add(bench);
    const pond = new THREE.Mesh(keep(new THREE.CircleGeometry(2.9, 28)), lambert(0x8fb2c2));
    pond.rotation.x = -Math.PI / 2; pond.position.copy(E).addScaledVector(NE, -3.6).addScaledVector(TE, 6.5); pond.position.y = 0.02;
    scene.add(pond);
    const reedGeo = keep(new THREE.ConeGeometry(0.05, 0.9, 5)), reed = lambert(0x7f9a62, true);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 1.2 + 2.2, r = new THREE.Mesh(reedGeo, reed);
      r.position.copy(pond.position).add(new THREE.Vector3(Math.cos(a) * 3.0, 0.45, Math.sin(a) * 3.0)); scene.add(r);
    }
  }

  // ---- 문 앞(숲과 멀리 떨어진 곳 · 안개로 숲은 안 보인다) ----
  const doorHinge = new THREE.Group();
  const doorLight = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false }));
  {
    const g = new THREE.Group(); g.position.copy(DOOR);
    const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(4.2, 40)), lambert(0xd8dccf)); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; g.add(floor);
    const frameMat = lambert(0x8d7056);
    const postGeo = keep(new THREE.BoxGeometry(0.14, 2.3, 0.2));
    const lp = new THREE.Mesh(postGeo, frameMat); lp.position.set(-0.67, 1.15, 0); g.add(lp);
    const rp = new THREE.Mesh(postGeo, frameMat); rp.position.set(0.67, 1.15, 0); g.add(rp);
    const lintel = new THREE.Mesh(keep(new THREE.BoxGeometry(1.48, 0.16, 0.2)), frameMat); lintel.position.set(0, 2.36, 0); g.add(lintel);
    // 문 너머 빛(열리면 보인다) — 하늘·풀빛
    const c = document.createElement("canvas"); c.width = 64; c.height = 128; const cg = c.getContext("2d")!;
    const gr = cg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "#fffdf3"); gr.addColorStop(0.62, "#e9f3dc"); gr.addColorStop(1, "#a9c896");
    cg.fillStyle = gr; cg.fillRect(0, 0, 64, 128); const lt = keep(new THREE.CanvasTexture(c)); lt.colorSpace = THREE.SRGBColorSpace;
    doorLight.map = lt;
    const light = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.2, 2.28)), doorLight); light.position.set(0, 1.14, -0.04); g.add(light);
    const wallBack = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.2, 2.28)), lambert(0x4a4f4a)); wallBack.position.set(0, 1.14, -0.06); g.add(wallBack);
    // 문짝(왼쪽 경첩)
    doorHinge.position.set(-0.6, 0, 0.02); g.add(doorHinge);
    const panel = new THREE.Mesh(keep(new THREE.BoxGeometry(1.2, 2.26, 0.06)), lambert(0xb48d64)); panel.position.set(0.6, 1.13, 0); doorHinge.add(panel);
    const knob = new THREE.Mesh(keep(new THREE.SphereGeometry(0.045, 10, 8)), lambert(0xd9c08a)); knob.position.set(1.08, 1.05, 0.05); doorHinge.add(knob);
    // 문패 「AI 마음 동행」(기획: AI 고지)
    const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.16)), keep(new THREE.MeshLambertMaterial({ map: label("AI 마음 동행", 320, 80) })));
    plate.position.set(0.6, 1.72, 0.035); doorHinge.add(plate);
    // 벨
    const bell = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14)), lambert(0xd9c08a)); bell.rotation.x = Math.PI / 2; bell.position.set(0.86, 1.2, 0.11); g.add(bell);
    // 거울(내 모습) — 그레이박스는 틀만
    const mirror = new THREE.Group(); mirror.position.set(-1.75, 0, 0.1);
    const mf = new THREE.Mesh(keep(new THREE.BoxGeometry(0.62, 1.55, 0.05)), frameMat); mf.position.y = 1.0; mirror.add(mf);
    const mg = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.52, 1.45)), lambert(0xcfdde4)); mg.position.set(0, 1.0, 0.03); mirror.add(mg);
    g.add(mirror);
    scene.add(g);
  }

  // ---- 사람 ----
  const blobTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, "rgba(20,30,20,0.45)"); r.addColorStop(1, "rgba(20,30,20,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = keep(new THREE.CanvasTexture(c)); return t;
  })();
  const blobGeo = keep(new THREE.PlaneGeometry(0.85, 0.85));
  const blobMat = keep(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  let disposed = false;

  class Person {
    holder = new THREE.Group();
    blob = new THREE.Mesh(blobGeo, blobMat);
    model: THREE.Object3D | null = null;
    mixer: THREE.AnimationMixer | null = null;
    acts: Record<Act, THREE.AnimationAction> | null = null;
    cur: THREE.AnimationAction | null = null;
    head: THREE.Object3D | null = null;
    natural = 1.2; sitEnd = 2.2; upEnd = 2.2;
    yaw = 0; wantYaw = 0;
    move: { to: THREE.Vector3; done: () => void } | null = null;
    timer: { t: number; fn: () => void } | null = null;
    ready: Promise<void>;
    shown = true;
    constructor(public avatar: AvatarId) {
      this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.015;
      scene.add(this.holder, this.blob);
      this.holder.visible = false;
      this.ready = this.load();
    }
    async load() {
      let a;
      try { a = await loadAsset(modelOf(this.avatar)); } catch { return; }
      if (disposed) return;
      const model = cloneSkinned(a.gltf.scene);
      model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.frustumCulled = false; });
      model.scale.setScalar(PERSON_H);
      this.holder.add(model); this.model = model;
      const mixer = new THREE.AnimationMixer(model); this.mixer = mixer;
      const once = (c: THREE.AnimationClip) => { const x = mixer.clipAction(c); x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; return x; };
      const stand = mixer.clipAction(THREE.AnimationUtils.subclip(a.clips.sitdown, "stand", 0, 1, 30));
      this.acts = { walk: mixer.clipAction(a.clips.walk), sitdown: once(a.clips.sitdown), seat: mixer.clipAction(a.clips.seat), standup: once(a.clips.standup), stand };
      this.sitEnd = a.clips.sitdown.duration; this.upEnd = a.clips.standup.duration;
      const by = (n: string) => model.getObjectByName("mixamorig" + n) ?? model.getObjectByName("mixamorig:" + n) ?? null;
      this.head = by("HeadTop_End") ?? by("Head");
      this.play("stand", 0); mixer.update(0); this.holder.updateMatrixWorld(true);
      const hips = by("Hips");
      const hipY = hips ? hips.getWorldPosition(new THREE.Vector3()).y - this.holder.position.y : 0.9;
      // 걷기 동작 한 바퀴에 원래 가는 거리 → 이 크기에서의 제 속도(발이 덜 미끄러지게 동작 빠르기를 맞춘다)
      this.natural = Math.max(0.3, (a.walk.travelPerHipH * hipY) / a.clips.walk.duration);
      this.holder.visible = this.shown;
    }
    show(v: boolean) { this.shown = v; this.holder.visible = v && !!this.model; this.blob.visible = v; }
    play(name: Act, fade: number) {
      if (!this.acts) return;
      const next = this.acts[name];
      if (this.cur === next) return;
      next.reset(); next.setEffectiveWeight(1);
      next.timeScale = name === "walk" ? Math.min(1.8, Math.max(0.6, WALK_SPEED / this.natural)) : 1;
      next.play();
      if (this.cur && fade > 0) this.cur.crossFadeTo(next, fade, false); else this.cur?.stop();
      this.cur = next;
    }
    place(p: THREE.Vector3, yaw: number) { this.holder.position.copy(p); this.yaw = this.wantYaw = yaw; this.move = null; this.timer = null; this.play("stand", 0); }
    goTo(p: THREE.Vector3): Promise<void> {
      return new Promise((done) => { this.move = { to: p.clone(), done }; this.play("walk", 0.25); });
    }
    turnTo(yaw: number): Promise<void> {
      this.wantYaw = yaw;
      return new Promise((done) => { this.after(0.5, done); });
    }
    after(t: number, fn: () => void) { this.timer = { t, fn }; }
    sit(): Promise<void> {
      return new Promise((done) => {
        this.play("sitdown", 0.3);
        this.after(this.sitEnd - 0.15, () => { this.play("seat", 0.4); done(); });
      });
    }
    standUp(): Promise<void> {
      return new Promise((done) => {
        this.play("standup", 0.4);
        this.after(this.upEnd - 0.1, () => { this.play("stand", 0.3); done(); });
      });
    }
    update(dt: number) {
      this.mixer?.update(dt);
      if (this.move) {
        const d = this.move.to.clone().sub(this.holder.position); d.y = 0;
        const dist = d.length();
        if (dist < 0.03) {
          this.holder.position.copy(this.move.to); const done = this.move.done; this.move = null; this.play("stand", 0.25); done();
        } else {
          this.holder.position.addScaledVector(d.normalize(), Math.min(dist, WALK_SPEED * dt));
          this.wantYaw = yawOf(d);
        }
      }
      if (this.timer) { this.timer.t -= dt; if (this.timer.t <= 0) { const fn = this.timer.fn; this.timer = null; fn(); } }
      let dy = this.wantYaw - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      this.yaw += dy * Math.min(1, dt * 7);
      this.holder.rotation.y = this.yaw;
      this.blob.position.x = this.holder.position.x; this.blob.position.z = this.holder.position.z;
    }
    headPt(): THREE.Vector3 | null {
      if (!this.model || !this.holder.visible) return null;
      const p = (this.head ?? this.holder).getWorldPosition(new THREE.Vector3());
      if (!this.head) p.y += PERSON_H;
      return p.add(new THREE.Vector3(0, 0.16, 0));
    }
    remove() {
      scene.remove(this.holder, this.blob);
      this.mixer?.stopAllAction();
    }
  }

  let me: Person | null = null;
  let co: Person | null = null;
  const personFor = (prev: Person | null, a: AvatarId | null) => {
    if (prev && a && prev.avatar === a) return prev;
    const p0 = prev?.holder.position.clone(), y0 = prev?.yaw;
    const shown = prev?.shown ?? true;
    prev?.remove();
    if (!a) return null;
    const p = new Person(a);
    if (p0) p.place(p0, y0 ?? 0);
    p.show(shown);
    return p;
  };

  // ---- 카메라 ----
  type CamMode = "door" | "start" | "follow" | "bench";
  let camMode: CamMode = "door";
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const smT = T0.clone();
  let walkS = 0;
  /**
   * 화면 비율에 맞춘 거리 — 세로 폰은 가로가 좁아 더 물러난다(hw·hh = 화면에 꼭 들어와야 할 반폭·반높이 m).
   * 아래 카드(문 앞·갈림길·상담사 고르기)가 화면 아래를 덮으니 보는 점을 사람보다 카메라 쪽·아래로 두어 사람이 위쪽에 보이게 한다.
   */
  const TAN = Math.tan(THREE.MathUtils.degToRad(16));
  const fit = (hw: number, hh: number) => Math.max(hh / TAN, hw / (TAN * Math.max(0.3, cam.aspect)));
  const from = (look: THREE.Vector3, dir: THREE.Vector3, d: number): [THREE.Vector3, THREE.Vector3] => [look.clone().addScaledVector(dir.normalize(), d), look];
  const desired = (): [THREE.Vector3, THREE.Vector3] => {
    if (camMode === "door") return from(DOOR.clone().add(new THREE.Vector3(-0.65, 0.55, 0)), new THREE.Vector3(0, 0.12, 1), fit(1.75, 2.6));
    if (camMode === "start") {
      const r = N0.clone().negate();
      return from(START.clone().addScaledVector(T0, -1.4).addScaledVector(UP, 0.2).addScaledVector(N0, 0.3), T0.clone().negate().addScaledVector(r, 0.55).addScaledVector(UP, 0.8), fit(1.6, 2.6));
    }
    if (camMode === "bench") {
      return from(BENCH.clone().addScaledVector(UP, 0.75).addScaledVector(NE, -0.3), NE.clone().negate().addScaledVector(TE, 0.28).addScaledVector(UP, 0.34), fit(1.15, 1.8));
    }
    const a = me?.holder.position ?? START, b = co?.holder.position ?? a;
    const target = a.clone().add(b).multiplyScalar(0.5);
    const r = leftOf(smT).negate();
    return from(target.clone().addScaledVector(smT, 1.0).addScaledVector(UP, 0.9), smT.clone().negate().addScaledVector(r, 0.7).addScaledVector(UP, 0.93), fit(1.3, 2.6));
  };
  const snapCam = () => { const [p, l] = desired(); camPos.copy(p); camLook.copy(l); };

  // ---- 장면 진행 ----
  let walking: null | { done: () => void; onNear: () => void; near: boolean; m: [number, number]; c: [number, number] } = null;
  let doorAnim: null | { t: number; done: () => void } = null;
  const relTo = (p: THREE.Vector3): [number, number] => { const d = p.clone().sub(START); return [d.dot(N0), d.dot(T0)]; };

  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const clock = new THREE.Clock();
  let raf = 0;
  const project = (p: THREE.Vector3 | null): ScreenPt | null => {
    if (!p) return null;
    const v = p.clone().project(cam);
    if (v.z > 1) return null;
    return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight };
  };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta());
    if (walking && me && co) {
      walkS = Math.min(L, walkS + WALK_SPEED * dt);
      const b = smooth(Math.min(1, walkS / 2.5));
      const t = tanAt(walkS), n = leftOf(t);
      const put = (p: Person, from: [number, number], lat: number) => {
        const la = from[0] + (lat - from[0]) * b, lo = from[1] * (1 - b);
        p.holder.position.copy(pathAt(Math.min(L, walkS + lo))).addScaledVector(n, la);
        p.wantYaw = yawOf(t);
      };
      put(me, walking.m, -SIDE_OFFSET); put(co, walking.c, SIDE_OFFSET);
      if (!walking.near && L - walkS < NEAR_DIST) { walking.near = true; walking.onNear(); }
      if (walkS >= L) { const w = walking; walking = null; me.play("stand", 0.3); co.play("stand", 0.3); w.done(); }
    }
    if (doorAnim) {
      doorAnim.t = Math.min(1, doorAnim.t + dt / 1.4);
      const k = smooth(doorAnim.t);
      doorHinge.rotation.y = -1.85 * k; doorLight.opacity = Math.min(1, k * 1.4);
      if (doorAnim.t >= 1) { const d = doorAnim; doorAnim = null; d.done(); }
    }
    me?.update(dt); co?.update(dt);
    smT.lerp(tanAt(walkS), 1 - Math.exp(-dt * 1.2)).normalize();
    const [dp, dl] = desired(), k = 1 - Math.exp(-dt * 2.4);
    camPos.lerp(dp, k); camLook.lerp(dl, k);
    cam.position.copy(camPos); cam.lookAt(camLook);
    if (camMode !== "door") updateTrees(dt, camPos, camLook);
    renderer.render(scene, cam);
    onFrame({ me: project(me?.headPt() ?? null), counselor: project(co?.headPt() ?? null) });
  };

  const stage: WalkStage = {
    setMe(a) { me = personFor(me, a); },
    setCounselor(a) { co = personFor(co, a); co?.show(false); },
    toDoor() {
      walking = null; doorAnim = null; walkS = 0; smT.copy(T0);
      doorHinge.rotation.y = 0; doorLight.opacity = 0;
      me?.show(true); me?.place(DOOR.clone().add(new THREE.Vector3(-1.75, 0, 0.75)), 0.15);
      co?.place(START.clone(), 0); co?.show(false); // 걷던 중 나가도 움직임·타이머를 멈춘다
      camMode = "door"; snapCam();
    },
    openDoor() { return new Promise((done) => { doorAnim = { t: 0, done }; }); },
    toStart() {
      walkS = 0; smT.copy(T0);
      me?.place(START.clone().addScaledVector(N0, -0.3), yawOf(T0));
      co?.show(false);
      camMode = "start"; snapCam();
    },
    async meet() {
      if (!co || !me) return;
      await co.ready;
      co.place(pathAt(8).addScaledVector(leftOf(tanAt(8)), 0.4), yawOf(tanAt(8).negate()));
      co.show(true);
      await co.goTo(START.clone().addScaledVector(T0, 0.8).addScaledVector(N0, 0.85));
      const toMe = me.holder.position.clone().sub(co.holder.position);
      me.wantYaw = yawOf(toMe.clone().negate());
      await co.turnTo(yawOf(toMe));
    },
    walk(onNear) {
      return new Promise((done) => {
        if (!me || !co) { done(); return; }
        walkS = 0; camMode = "follow";
        walking = { done, onNear, near: false, m: relTo(me.holder.position), c: relTo(co.holder.position) };
        me.play("walk", 0.25); co.play("walk", 0.25);
      });
    },
    async sit() {
      if (!me || !co) return;
      camMode = "bench";
      const front = BENCH.clone().addScaledVector(NE, -0.28);
      await Promise.all([me.goTo(front.clone().addScaledVector(TE, 0.42)), co.goTo(front.clone().addScaledVector(TE, -0.42))]);
      await Promise.all([me.turnTo(SIT_YAW), co.turnTo(SIT_YAW)]);
      await Promise.all([me.sit(), co.sit()]);
    },
    async standUp() {
      if (!me || !co) return;
      await Promise.all([me.standUp(), co.standUp()]);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf); ro.disconnect();
      me?.remove(); co?.remove();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
  snapCam();
  frame();
  return stage;
}
