/**
 * 마음 쉼터 3D 사람(2026-11-30 사용자 "실제 앱에 넣어야지") — 시험 화면 tmp/3d-test/index.html 을 여러 사람이 함께 쓰게 옮겼다.
 *   - 그림은 이 파일(three.js)이, 어디로 언제 가는지는 SpaceTogether 의 SpaceScene(2D 때와 같은 길·자리 규칙)이 정한다.
 *     SpaceScene 이 사람마다 「지금 가는 곳 · 걷는 중인가 · 자리」를 넘기면(sync) 여기서 차례로 걷고·앉고·일어선다.
 *   - 걷는 빠르기는 동작 원본이 한 걸음에 간 거리로(발이 안 미끄러진다) — 그래서 이름표·말풍선은 이 파일이 매 프레임 알려 주는 머리 위치를 따른다(onFrame).
 *   - 모델·동작 = scripts/bake-space-3d.mjs 가 구운 public/wellness/space/3d/{id}.glb · {id}.anim.json(Mixamo 원본 FBX 는 싣지 않는다).
 *   - 사용자 확정: 3D 만(2D 그림으로 대신하지 않는다) · 방에 있는 사람 모델만 받는다(압축 · 한 사람 약 1.1~1.5MB).
 * 영상 카메라 맞추기(시험 화면 실측): 자리 크기 s = k·(y − 지평선) → 카메라 높이 = 사람 키 / (1.16·k).
 */
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { AvatarId } from "./space-avatars";
import { CHAR_SCALE, SEATED_VISIBLE, type RoomLayout, type ScenePt } from "./space-seats";
import type { SpaceId } from "./space";

export const MODEL_DIR = "/wellness/space/3d";
type Light = { hemi: [number, number, number]; key: [number, number, [number, number, number]]; fill: [number, number, [number, number, number]]; exposure: number };
export interface Room3D { horizon: number; k: number; size?: number; light: Light }
/** 방마다 영상 카메라(지평선·기울기)와 빛 — 시험 화면에서 머리 높이가 앱 약속(SEATED_VISIBLE × CHAR_SCALE × s)과 0.007 안으로 맞았다 */
export const ROOM_3D: Record<SpaceId, Room3D> = {
  temple: { horizon: 0.487, k: 1.244, size: 1.06, light: { hemi: [0xf0d9b8, 0x4a3426, 1.1], key: [0xffd6a0, 1.3, [0, 5, -6]], fill: [0xffc890, 0.4, [3, 3, 4]], exposure: 0.9 } },
  church: { horizon: 0.235, k: 0.4, light: { hemi: [0xf3e6d6, 0x5a4334, 1.35], key: [0xfff0de, 1.5, [-6, 5, -2]], fill: [0xffd9a8, 0.55, [3, 4, 4]], exposure: 0.95 } },
  cathedral: { horizon: 0.51, k: 1.295, light: { hemi: [0xf2dcc0, 0x3e2c22, 1.15], key: [0xffe2b8, 1.3, [0, 6, -8]], fill: [0xffc89a, 0.45, [-3, 3, 4]], exposure: 0.9 } },
  meditation: { horizon: 0.266, k: 0.749, size: 1.18, light: { hemi: [0xeef0f2, 0x6a625a, 1.3], key: [0xfff6ea, 1.2, [-5, 5, 2]], fill: [0xe8eef8, 0.5, [4, 3, 4]], exposure: 0.95 } },
};
/** 걷는 동작 원본이 여성/남성 — 굽기 스크립트와 같은 짝 */
export const MODEL_IDS: readonly AvatarId[] = ["haneul", "bada", "saebyeok", "sol", "noeul", "baram"];
/** 예전 캐릭터(이슬·별)는 비슷한 사람 모델로 — space-avatars 의 LEGACY 와 같다 */
const MODEL_OF: Partial<Record<AvatarId, AvatarId>> = { iseul: "haneul", byeol: "bada" };
export const modelOf = (a: AvatarId): AvatarId => MODEL_OF[a] ?? a;

const PERSON_H = 1.7, FOV = 50;
/** 앉은 엉덩이 뼈 높이(m) — 방석 두께 ≈ 0.1 + 엉덩이 살 */
const FLOOR_HIP = 0.2;
/** 몸 비율 보정 — 원본 그림이 머리 크고 어깨 좁은 캐릭터 비율이라 성인 비율 쪽으로(시험 화면 기본값) */
const HEAD_K = 0.88, SHOULDER_K = 1.12;
const FLOOR_SIT_S = 1.6, FLOOR_UP_S = 1.4;

/** SpaceScene 이 넘기는 한 사람의 지금 상태(2D 때 Actor 와 같은 뜻) */
export interface ActorIn { uid: string; avatar: AvatarId; pos: ScenePt; walking: boolean; seat: number; clip: boolean }
/** 화면 속 한 사람 자리(장면 상자 기준 px) — x = 머리 가운데 · top = 머리 꼭대기 · bottom = 발밑(장의자면 등받이 윗선) */
export interface ScreenBox { x: number; top: number; bottom: number }

// ---- 모델·동작 받기(같은 캐릭터는 한 번만) ----
export interface Asset { gltf: GLTF; clips: Record<"walk" | "sitdown" | "seat" | "standup", THREE.AnimationClip>; walk: { travelPerHipH: number; hipsWorldH: number } }
const assets = new Map<AvatarId, Promise<Asset>>();
/** 모델·동작 받기 — 마음 산책 그레이박스(walk/walk-stage.ts)도 같은 캐시를 쓴다 */
export function loadAsset(id: AvatarId): Promise<Asset> {
  let p = assets.get(id);
  if (!p) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    p = Promise.all([
      loader.loadAsync(`${MODEL_DIR}/${id}.glb`),
      fetch(`${MODEL_DIR}/${id}.anim.json`).then((r) => { if (!r.ok) throw new Error(`anim ${r.status}`); return r.json(); }),
    ]).then(([gltf, a]) => ({
      gltf,
      walk: a.walk,
      clips: Object.fromEntries(Object.entries(a.clips).map(([k, c]) => [k, THREE.AnimationClip.parse(c as never)])) as Asset["clips"],
    }));
    p.catch(() => assets.delete(id)); // 실패하면 다음에 다시
    assets.set(id, p);
  }
  return p;
}

// 책상다리 — Mixamo 에 바닥 책상다리 동작이 없어 앉아 쉬는 동작 위에 다리·팔·윗몸 방향을 정해 접는다(몸 기준 앞 +z · 왼쪽 +x · 위 +y)
const LEGS: [string, string, [number, number, number]][] = [
  ["LeftUpLeg", "LeftLeg", [0.72, -0.16, 0.67]], ["LeftLeg", "LeftFoot", [-0.93, -0.06, -0.36]], ["LeftFoot", "LeftToeBase", [-0.55, -0.35, 0.45]],
  ["RightUpLeg", "RightLeg", [-0.72, -0.12, 0.69]], ["RightLeg", "RightFoot", [0.93, 0.02, -0.25]], ["RightFoot", "RightToeBase", [0.55, -0.3, 0.5]],
];
const ARMS: [string, string, [number, number, number]][] = [
  ["LeftArm", "LeftForeArm", [0.28, -0.92, 0.2]], ["LeftForeArm", "LeftHand", [0.18, -0.62, 0.76]], ["LeftHand", "LeftHandMiddle1", [0.25, -0.55, 0.8]],
  ["RightArm", "RightForeArm", [-0.28, -0.92, 0.2]], ["RightForeArm", "RightHand", [-0.18, -0.62, 0.76]], ["RightHand", "RightHandMiddle1", [-0.25, -0.55, 0.8]],
];
/** 윗몸 = 서 있을 때(기본 자세) 그 마디 방향을 조금 앞으로(도) — 머리 꼭대기 뼈가 앞쪽이라 「위」로 겨누면 고개가 들린다 */
const TORSO: [string, string, number][] = [["Hips", "Spine", 0], ["Spine", "Spine1", 2], ["Spine1", "Spine2", 2], ["Spine2", "Neck", 3], ["Neck", "Head", 4], ["Head", "HeadTop_End", 8]];
const LIMB_DIRS: [string, string, THREE.Vector3][] = [...LEGS, ...ARMS].map(([b, c, v]) => [b, c, new THREE.Vector3(...v).normalize()]);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3();
const smooth = (t: number) => t * t * (3 - 2 * t);

type Cmd = { k: "to"; p: THREE.Vector3; clipY: number | null } | { k: "sit"; seat: number } | { k: "stand" } | { k: "vanish" };
type Mode = "wait" | "walk" | "turn" | "floordown" | "floorseated" | "floorup" | "sitting" | "seated" | "standup" | "gone";

export interface Stage3D {
  /** 영상이 그려진 상자(px) — 캔버스를 그 자리·크기로 */
  resize(width: number, height: number): void;
  sync(actors: readonly ActorIn[]): void;
  /** 매 프레임 보이는 사람들의 화면 자리 */
  onFrame(cb: (boxes: ReadonlyMap<string, ScreenBox>) => void): void;
  dispose(): void;
}

export function createStage(canvas: HTMLCanvasElement, room: SpaceId, layout: RoomLayout, opts: { still: boolean; poster?: string }): Stage3D {
  const R = ROOM_3D[room];
  const floorSit = layout.sitOn === "floor";
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = R.light.exposure;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, 9 / 16, 0.1, 200);
  cam.position.set(0, PERSON_H / (1.16 * R.k), 0);
  cam.rotation.set(-Math.atan((1 - 2 * R.horizon) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))), 0, 0);
  cam.updateMatrixWorld(true);
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const floorAt = (fx: number, fy: number) => {
    ray.setFromCamera(new THREE.Vector2(fx * 2 - 1, 1 - fy * 2), cam);
    const p = new THREE.Vector3(); ray.ray.intersectPlane(ground, p); return p;
  };
  const project = (v: THREE.Vector3) => { const p = v.clone().project(cam); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }; };
  /** 장의자 줄의 바닥(발) — 등받이 윗선 y 에서 원근만큼 아래(시험 화면 실측) */
  const rowFloorY = (y: number) => y + 0.5 * 0.464 * (y - R.horizon);
  const groundOf = (p: ScenePt) => (p.door ? floorAt(p.x, p.y) : layout.sitOn === "pew" ? floorAt(p.x, rowFloorY(p.y)) : floorAt(p.x, p.y));
  /** 화면 가로줄(y) 위만 보이게 — 카메라를 지나는 평면이라 원근에서도 그 줄과 맞는다(장의자 등받이에 가린 아랫몸) */
  const lineClip = (fy: number, plane: THREE.Plane) => {
    ray.setFromCamera(new THREE.Vector2(0, 1 - fy * 2), cam);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const n = new THREE.Vector3().crossVectors(right, ray.ray.direction).normalize();
    if (n.dot(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)) < 0) n.negate();
    plane.setFromNormalAndCoplanarPoint(n, cam.position);
  };
  const noClip = (plane: THREE.Plane) => plane.set(new THREE.Vector3(0, 1, 0), 1e6);
  const seatYaw = (i: number) => {
    const s = layout.seats[i];
    if (!s || layout.face !== "center") return Math.PI;
    const p = floorAt(s.x, s.y), c = floorAt(0.5, s.y); return Math.atan2(c.x - p.x, c.z - p.z);
  };

  // 빛: 방 영상에 맞춘 하늘빛 + 큰 창 빛 + 채움 빛 · 영상 정지 그림을 반사로(나무 바닥·벽 색이 옷에 살짝)
  const L = R.light;
  scene.add(new THREE.HemisphereLight(...L.hemi));
  const key = new THREE.DirectionalLight(L.key[0], L.key[1]); key.position.set(...L.key[2]); scene.add(key);
  const fill = new THREE.DirectionalLight(L.fill[0], L.fill[1]); fill.position.set(...L.fill[2]); scene.add(fill);
  let disposed = false;
  if (opts.poster) new THREE.TextureLoader().load(opts.poster, (t) => {
    if (disposed) { t.dispose(); return; }
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture;
    scene.environmentIntensity = 0.35; t.dispose(); pm.dispose();
  });
  const blobTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    r.addColorStop(0, "rgba(30,18,10,0.55)"); r.addColorStop(0.55, "rgba(30,18,10,0.22)"); r.addColorStop(1, "rgba(30,18,10,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const blobGeo = new THREE.PlaneGeometry(0.9, 0.6);

  /** 한 사람 — 받은 명령(가기·앉기·일어서기·사라지기)을 차례로 한다 */
  class Person {
    holder = new THREE.Group();
    plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6);
    blob: THREE.Mesh;
    model: THREE.Object3D | null = null;
    mixer: THREE.AnimationMixer | null = null;
    act: Record<"walk" | "sitdown" | "seat" | "standup" | "stand", THREE.AnimationAction> | null = null;
    curAct: THREE.AnimationAction | null = null;
    speed = 0.96; sitEnd = 1;
    bone: Record<string, THREE.Object3D> = {};
    torsoDirs: [string, string, THREE.Vector3][] = [];
    baseSh: { l: THREE.Vector3; r: THREE.Vector3; dl: THREE.Vector3; dr: THREE.Vector3 } | null = null;
    queue: Cmd[] = [];
    mode: Mode = "wait";
    from = new THREE.Vector3(); to = new THREE.Vector3(); segT = 0; clipY: number | null = null;
    yaw = Math.PI; sinkY = 0; sitT = 0; seat = 0; legsW = 0;
    /** 처음 보일 때 앉아 있는 사람(먼저 와 있던 사람) */
    spawnSeated: number | null = null;
    ready = false;
    constructor(public uid: string, public avatar: AvatarId, start: ScenePt, seated: number | null) {
      scene.add(this.holder);
      this.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, clippingPlanes: [this.plane] }));
      this.blob.rotation.x = -Math.PI / 2; this.blob.visible = false; scene.add(this.blob);
      this.holder.visible = false;
      this.holder.position.copy(groundOf(start));
      this.spawnSeated = seated;
      void this.load();
    }
    async load() {
      let a: Asset;
      try { a = await loadAsset(modelOf(this.avatar)); } catch { return; } // 못 받으면 이 사람은 안 보인다(사용자 확정 — 3D 만)
      if (disposed || this.mode === "gone") return;
      const model = cloneSkinned(a.gltf.scene);
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.frustumCulled = false;
        // 사람마다 장의자 가림 줄이 달라 재질을 따로 갖는다
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.clippingPlanes = [this.plane]; mat.envMapIntensity = 0.6; m.material = mat;
      });
      model.scale.setScalar(PERSON_H * (R.size ?? 1));
      this.holder.add(model); this.model = model;
      const mixer = new THREE.AnimationMixer(model); this.mixer = mixer;
      const once = (c: THREE.AnimationClip) => { const x = mixer.clipAction(c); x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; return x; };
      // 서 있는 모습 = 앉기 동작의 첫 장면(아직 선 자세)
      const stand = mixer.clipAction(THREE.AnimationUtils.subclip(a.clips.sitdown, "stand", 0, 1, 30));
      this.act = { walk: mixer.clipAction(a.clips.walk), sitdown: once(a.clips.sitdown), seat: mixer.clipAction(a.clips.seat), standup: once(a.clips.standup), stand };
      this.sitEnd = a.clips.sitdown.duration;
      // 걷는 속도 = 원본이 한 바퀴에 간 거리 × 이 몸의 엉덩이 높이 / 한 바퀴 시간 → 발이 안 미끄러진다
      this.speed = (a.walk.travelPerHipH * a.walk.hipsWorldH) / a.clips.walk.duration;
      const by = (n: string) => model.getObjectByName("mixamorig" + n) ?? model.getObjectByName("mixamorig:" + n);
      for (const n of ["Hips", "HeadTop_End", "Spine1", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm", ...new Set([...LEGS, ...ARMS, ...TORSO].flatMap(([b, c]) => [b, c]))]) {
        const b = by(n); if (b) this.bone[n] = b;
      }
      model.updateMatrixWorld(true);
      // 윗몸 기본 방향(책상다리 때 허리를 세운다)
      const inv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.torsoDirs = TORSO.flatMap(([bn, cn, deg]) => {
        const b = this.bone[bn], c = this.bone[cn]; if (!b || !c) return [];
        const d = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(inv);
        d.applyAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(deg));
        return [[bn, cn, d] as [string, string, THREE.Vector3]];
      });
      // 어깨 넓히기 = 두 어깨 관절을 잇는 실제 옆 방향으로만(쇄골 로컬 축으로 밀면 어깨가 뒤로 젖혀졌다 — 시험 화면 사용자 지적)
      const shL = this.bone.LeftShoulder, shR = this.bone.RightShoulder, armL = this.bone.LeftArm, armR = this.bone.RightArm;
      if (shL && shR && armL && armR) {
        const lat = armL.getWorldPosition(new THREE.Vector3()).sub(armR.getWorldPosition(new THREE.Vector3())); lat.y = 0;
        const half = lat.length() / 2; lat.normalize();
        const toLocal = (bone: THREE.Object3D, sign: number) => {
          const pq = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
          const ps = bone.parent!.getWorldScale(new THREE.Vector3()).x;
          return lat.clone().multiplyScalar(sign * half * (SHOULDER_K - 1)).applyQuaternion(pq).divideScalar(ps);
        };
        this.baseSh = { l: shL.position.clone(), r: shR.position.clone(), dl: toLocal(shL, 1), dr: toLocal(shR, -1) };
      }
      this.ready = true;
      if (this.spawnSeated !== null) this.placeSeated(this.spawnSeated);
      else { this.play("stand", 0); this.holder.visible = true; }
    }
    play(name: keyof NonNullable<Person["act"]>, fade: number) {
      const next = this.act![name];
      if (this.curAct === next) return;
      next.reset(); next.timeScale = 1; next.setEffectiveWeight(1); next.play();
      if (this.curAct && fade > 0) this.curAct.crossFadeTo(next, fade, false); else this.curAct?.stop();
      this.curAct = next;
    }
    /** 먼저 와 있던 사람 — 그 자리에 앉은 채로 나타난다(보이기 전에 자세를 맞춰 둔다) */
    placeSeated(i: number) {
      const s = layout.seats[i]; if (!s) return;
      this.seat = i; this.queue = [];
      this.holder.position.copy(groundOf(s)); this.yaw = seatYaw(i);
      this.play("seat", 0);
      this.mode = floorSit ? "floorseated" : "seated"; this.sitT = 99;
      for (let k = 0; k < 40; k++) this.step(0.05);
      this.holder.visible = true;
    }
    push(c: Cmd) {
      if (!this.ready && c.k !== "vanish") {
        // 아직 모델을 받는 중 — 앉는 명령이면 앉은 채로 나타나고, 걷는 길은 마지막 점만 기억한다
        if (c.k === "sit") this.spawnSeated = c.seat;
        else if (c.k === "to") { this.holder.position.copy(c.p); this.spawnSeated = null; }
        return;
      }
      if (c.k === "vanish" && !this.ready) { this.remove(); return; }
      this.queue.push(c);
    }
    /** 다음 명령 */
    next() {
      const c = this.queue.shift();
      if (!c) { if (this.mode === "walk") { this.mode = "wait"; this.play("stand", 0.3); } return; }
      if (c.k === "vanish") { this.remove(); return; }
      if (c.k === "stand") {
        if (this.mode === "floorseated" || this.mode === "floordown") { this.mode = "floorup"; this.sitT = 0; }
        else if (this.mode === "seated" || this.mode === "sitting") { this.mode = "standup"; this.play("standup", 0.4); }
        else this.next();
        return;
      }
      if (c.k === "sit") { this.seat = c.seat; this.mode = "turn"; if (this.curAct !== this.act!.stand) this.play("stand", 0.3); return; }
      // 가기
      if (this.mode === "floorseated" || this.mode === "seated") { this.queue.unshift({ k: "stand" }, c); this.next(); return; }
      this.from.copy(this.holder.position); this.from.y = 0; this.to.copy(c.p); this.segT = 0; this.clipY = c.clipY;
      if (opts.still) { this.holder.position.copy(c.p); this.next(); return; }
      if (this.from.distanceTo(this.to) < 0.02) { this.next(); return; }
      this.mode = "walk"; this.play("walk", 0.3);
    }
    remove() {
      this.mode = "gone"; this.queue = [];
      scene.remove(this.holder); scene.remove(this.blob);
      this.mixer?.stopAllAction();
      this.model?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (m.material as THREE.Material).dispose(); });
      (this.blob.material as THREE.Material).dispose();
      people.delete(this.uid);
    }
    faceTo(want: number, dt: number, rate: number) {
      let d = want - this.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.yaw += opts.still ? d : d * Math.min(1, dt * rate); return Math.abs(opts.still ? 0 : d);
    }
    crossLegs(w: number) {
      if (w <= 0 || !this.model) return;
      const mq = this.model.getWorldQuaternion(_q2);
      for (const [bn, cn, d] of [...this.torsoDirs, ...LIMB_DIRS]) {
        const b = this.bone[bn], c = this.bone[cn]; if (!b || !c) continue;
        b.parent!.updateMatrixWorld(true); b.updateMatrixWorld(true);
        b.getWorldPosition(_a); c.getWorldPosition(_b);
        const cur = _b.sub(_a).normalize(), want = d.clone().applyQuaternion(mq);
        const bw = b.getWorldQuaternion(new THREE.Quaternion());
        const target = new THREE.Quaternion().setFromUnitVectors(cur, want).multiply(bw);
        const local = b.parent!.getWorldQuaternion(_q).invert().multiply(target);
        b.quaternion.slerp(local, w);
      }
    }
    step(dt: number) {
      if (!this.ready || !this.mixer || !this.model || this.mode === "gone") return;
      this.mixer.update(dt);
      const s = layout.seats[this.seat];
      const hips = this.bone.Hips, headTop = this.bone.HeadTop_End;
      // 서 있거나 앉아 쉬는 중에 새 명령(일어서기·가기)이 오면 바로 — 앉는 도중이면 다 앉은 뒤에
      if ((this.mode === "wait" || this.mode === "seated" || this.mode === "floorseated") && this.queue.length) this.next();
      else if (this.mode === "walk") {
        const len = Math.max(0.01, this.from.distanceTo(this.to));
        this.segT += (dt * this.speed) / len;
        const t = Math.min(1, this.segT);
        this.holder.position.lerpVectors(this.from, this.to, t);
        const dir = _v.subVectors(this.to, this.from); this.faceTo(Math.atan2(dir.x, dir.z), dt, 7);
        if (this.clipY !== null) lineClip(this.clipY, this.plane); else noClip(this.plane);
        if (t >= 1) this.next();
      } else if (this.mode === "turn") {
        if (this.faceTo(seatYaw(this.seat), dt, 6) < 0.04) {
          this.sitT = 0;
          // 바닥 = 걷기에서 책상다리로 천천히(엉덩이가 내려가며 다리가 접힌다) · 장의자 = Mixamo 앉기
          if (floorSit) { this.mode = "floordown"; this.play("seat", FLOOR_SIT_S); }
          else { this.mode = "sitting"; this.play("sitdown", 0.35); }
        }
      } else if (this.mode === "floordown" || this.mode === "floorseated") {
        if (this.mode === "floordown") { this.sitT += dt; if (this.sitT >= FLOOR_SIT_S) { this.mode = "floorseated"; this.next(); } }
        // 앉아 쉬는 동작 파일은 엉덩이 높이 변화가 0이라 엉덩이가 방석 위(FLOOR_HIP)에 오도록 몸 전체를 내린다
        this.holder.updateMatrixWorld(true);
        const hy = hips.getWorldPosition(_a).y + this.sinkY;
        const prog = this.mode === "floorseated" ? 1 : Math.min(1, this.sitT / FLOOR_SIT_S);
        const want = (hy - FLOOR_HIP) * smooth(prog);
        this.sinkY += (want - this.sinkY) * Math.min(1, dt * 12);
        this.holder.position.y = -this.sinkY;
        noClip(this.plane);
      } else if (this.mode === "floorup") {
        this.sitT += dt;
        if (this.act!.walk !== this.curAct) { this.play("walk", FLOOR_UP_S); this.act!.walk.timeScale = 0.3; }
        const up = Math.min(1, this.sitT / FLOOR_UP_S); this.holder.position.y = -this.sinkY * (1 - smooth(up));
        if (this.sitT >= FLOOR_UP_S) { this.act!.walk.timeScale = 1; this.sinkY = 0; this.holder.position.y = 0; this.mode = "walk"; this.from.copy(this.holder.position); this.to.copy(this.from); this.segT = 1; this.next(); }
      } else if ((this.mode === "sitting" || this.mode === "seated") && s) {
        // 머리 꼭대기가 등받이 윗선 위 앱 약속 높이(SEATED_VISIBLE.pew × CHAR_SCALE × s)에 오도록 가려진 바닥 아래로 내린다
        const targetHeadY = s.y - SEATED_VISIBLE.pew * CHAR_SCALE * s.s;
        this.holder.updateMatrixWorld(true);
        const err = targetHeadY - project(headTop.getWorldPosition(_a)).y;
        this.sitT += dt; const prog = this.mode === "seated" ? 1 : Math.min(1, this.sitT / this.sitEnd);
        this.sinkY += err * 2.5 * prog * Math.min(1, dt * 10);
        this.holder.position.y = -this.sinkY;
        lineClip(s.y, this.plane);
        if (this.mode === "sitting" && this.sitT >= this.sitEnd - 0.05) { this.mode = "seated"; this.play("seat", 0.5); this.next(); }
      } else if (this.mode === "standup") {
        const su = this.act!.standup;
        const up = Math.min(1, su.time / su.getClip().duration);
        this.holder.position.y = -this.sinkY * (1 - up);
        if (up >= 0.98) { this.holder.position.y = 0; this.sinkY = 0; this.mode = "wait"; this.play("stand", 0.3); this.next(); }
      }
      this.model.rotation.y = this.yaw;
      // 몸 비율 보정(머리 조금 작게 · 어깨 조금 넓게) — 동작이 덮어쓰지 않는 값이라 기준값에서
      this.bone.Head?.scale.setScalar(HEAD_K);
      if (this.baseSh) { this.bone.LeftShoulder.position.copy(this.baseSh.l).add(this.baseSh.dl); this.bone.RightShoulder.position.copy(this.baseSh.r).add(this.baseSh.dr); }
      if (this.mode === "seated" || this.mode === "floorseated") {
        // 앉아 있는 동안 작은 숨쉬기·고개 움직임(사람마다 박자가 조금 다르게)
        const tt = performance.now() / 1000 + this.uid.length * 1.7;
        if (this.bone.Spine1) this.bone.Spine1.rotation.x += Math.sin(tt * 1.6) * 0.015;
        if (this.bone.Neck) this.bone.Neck.rotation.y += Math.sin(tt * 0.35) * 0.05;
      }
      if (floorSit) {
        const w = this.mode === "floordown" ? Math.min(1, this.sitT / FLOOR_SIT_S) : this.mode === "floorseated" ? 1 : this.mode === "floorup" ? 1 - Math.min(1, this.sitT / 1.1) : 0;
        this.crossLegs(smooth(Math.max(0, w)));
      }
      this.blob.visible = this.holder.visible && (floorSit || this.mode === "walk" || this.mode === "wait" || this.mode === "turn");
      this.blob.position.set(this.holder.position.x, 0.005, this.holder.position.z);
    }
    /** 화면 자리(0~1) — 머리 꼭대기 · 발밑(장의자에 앉았거나 줄 안이면 그 등받이 윗선) */
    box(): { x: number; top: number; bottom: number } | null {
      if (!this.ready || !this.holder.visible) return null;
      this.holder.updateMatrixWorld(true);
      const h = project(this.bone.HeadTop_End.getWorldPosition(_a));
      const g = project(_b.set(this.holder.position.x, 0, this.holder.position.z));
      const s = layout.seats[this.seat];
      const pewLine = (this.mode === "seated" || this.mode === "sitting" || this.mode === "standup") && s ? s.y : this.clipY;
      return { x: h.x, top: h.y, bottom: pewLine !== null && pewLine !== undefined ? Math.min(g.y, pewLine) : g.y };
    }
  }

  const people = new Map<string, Person>();
  const last = new Map<string, { key: string; walking: boolean }>();
  const ptKey = (p: ScenePt) => `${p.x},${p.y},${p.door ? 1 : 0}`;
  let frameCb: ((b: ReadonlyMap<string, ScreenBox>) => void) | null = null;
  let size = { w: 0, h: 0 };

  const sync = (actors: readonly ActorIn[]) => {
    const seen = new Set<string>();
    for (const a of actors) {
      seen.add(a.uid);
      const prev = last.get(a.uid), key = ptKey(a.pos);
      let p = people.get(a.uid);
      if (!p || !prev) {
        // 새로 온 사람 — 입구에서 걸어 들어오거나(pos = 입구), 먼저 와 있던 사람은 앉은 채로
        p?.remove();
        p = new Person(a.uid, a.avatar, a.pos, a.walking ? null : a.seat);
        people.set(a.uid, p);
        last.set(a.uid, { key, walking: a.walking });
        continue;
      }
      if (p.avatar !== a.avatar) { // 캐릭터를 바꿨다 — 그 자리에 새 모습으로
        p.remove(); p = new Person(a.uid, a.avatar, a.pos, a.walking ? null : a.seat); people.set(a.uid, p);
        last.set(a.uid, { key, walking: a.walking }); continue;
      }
      if (a.walking && !prev.walking) p.push({ k: "stand" });
      if (a.walking && key !== prev.key) p.push({ k: "to", p: groundOf(a.pos), clipY: a.clip ? a.pos.y : null });
      if (!a.walking && prev.walking) p.push({ k: "sit", seat: a.seat });
      last.set(a.uid, { key, walking: a.walking });
    }
    // 장면에서 빠진 사람 — 하던 길을 다 걸은 뒤 사라진다(나가는 길은 SpaceScene 이 이미 보냈다)
    for (const uid of [...last.keys()]) if (!seen.has(uid)) { last.delete(uid); people.get(uid)?.push({ k: "vanish" }); }
  };

  const clock = new THREE.Clock();
  let raf = 0;
  const boxes = new Map<string, ScreenBox>();
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());
    for (const p of people.values()) p.step(dt);
    if (size.w > 0) renderer.render(scene, cam);
    boxes.clear();
    for (const p of people.values()) {
      const b = p.box(); if (!b) continue;
      boxes.set(p.uid, { x: b.x * size.w, top: b.top * size.h, bottom: b.bottom * size.h });
    }
    frameCb?.(boxes);
  };
  raf = requestAnimationFrame(tick);

  return {
    resize(w, h) { size = { w, h }; renderer.setSize(w, h, false); },
    sync,
    onFrame(cb) { frameCb = cb; },
    dispose() {
      disposed = true; cancelAnimationFrame(raf);
      for (const p of [...people.values()]) p.remove();
      blobTex.dispose(); blobGeo.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
