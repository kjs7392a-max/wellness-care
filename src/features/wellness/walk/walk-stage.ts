/**
 * 마음 산책 — three.js 장면(문 앞 · 배경 넷 · 목적지). 흐름·대사는 walk-flow.ts, 화면은 WalkProto.tsx, 캐릭터는 walk-chibi.ts.
 * 2026-12-12 사용자 "배경이 너무 2D 같아 — 3D 게임처럼, 캐릭터도 귀엽게" → 언덕·하늘·그림자·바람·만화풍 명암.
 * 2026-12-12 사용자 "숲길만 되는 거야? 다른 곳은?" → 배경 넷:
 *   숲길(벤치·연못) · 바닷가(나무 데크길·파도·등대·갈매기 → 통나무) · 꽃밭 언덕(꽃 들판·나비·노을빛 → 큰 나무 아래 돗자리) ·
 *   밤 모닥불(별·달·반딧불·길가 등불 → 모닥불 앞 통나무).
 *   길 모양은 넷이 같다(FOREST_PATH) — 배경은 처음 고를 때 한 번 짓고, 바꾸면 보이기만 바꾼다.
 *   🚫 외부 에셋 없음(작업 환경에서 못 받는다) — 전부 코드로 만든다.
 * 좌표: m · x 오른쪽 · z 화면 바깥(+) · 캐릭터는 +z 를 본다(yaw = atan2(dx, dz)).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { avatarOf, type AvatarId } from "../space-avatars";
import { Chibi, toon, toonGradient } from "./walk-chibi";
import { Walk2DCharacter } from "./Walk2DCharacter";
import { FOREST_PATH, NEAR_DIST, SIDE_OFFSET, WALK_SPEED, distToPolyline, lookKey, treeSpots, type BackgroundId, type LookColors } from "./walk-flow";

export interface ScreenPt { x: number; y: number }
export interface WalkHeads { me: ScreenPt | null; counselor: ScreenPt | null; meFoot?: ScreenPt | null; counselorFoot?: ScreenPt | null }
export interface WalkStage {
  /** 내 모습 — colors = 꾸미기 색(머리·윗옷) */
  setMe(a: AvatarId, colors?: LookColors): void;
  setCounselor(a: AvatarId | null): void;
  toDoor(): void;
  openDoor(): Promise<void>;
  /** 길의 시작(배경 world · 처음엔 숲길 갈림길) */
  toStart(world?: BackgroundId): void;
  /** 지금 보이는 배경 */
  world(): BackgroundId;
  meet(): Promise<void>;
  /** 시험판 빠른 상담: 이동 애니메이션 없이 두 인물을 대화 자리로 배치 */
  quickConsult(): void;
  walk(onNear: () => void): Promise<void>;
  sit(): Promise<void>;
  standUp(): Promise<void>;
  /** 상담사 입이 움직인다(ms) */
  talk(ms: number): void;
  nod(who: "me" | "counselor"): void;
  dispose(): void;
}

const DOOR = new THREE.Vector3(-70, 0, 30);
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t: number) => t * t * (3 - 2 * t);
const sstep = (a: number, b: number, x: number) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
const yawOf = (v: THREE.Vector3) => Math.atan2(v.x, v.z);
const leftOf = (t: THREE.Vector3) => new THREE.Vector3(t.z, 0, -t.x);

// ---- 잡음(언덕) ----
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x: number, z: number) => {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x: number, z: number) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15;

/** 점이 길의 왼쪽(+)·오른쪽(-) 몇 m 인지 */
function latOf(x: number, z: number): number {
  let best = Infinity, sign = 1;
  for (let i = 0; i < FOREST_PATH.length - 1; i++) {
    const [ax, az] = FOREST_PATH[i], [bx, bz] = FOREST_PATH[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    // 왼쪽 = 진행 방향(dx,dz)의 왼쪽(dz, -dx) — leftOf 와 같은 쪽
    if (d < best) { best = d; sign = (x - ax) * dz - (z - az) * dx >= 0 ? 1 : -1; }
  }
  return best * sign;
}

/** 바람에 흔들리게(정점 셰이더에 한 줄) — 위로 갈수록 크게 */
function windy<M extends THREE.Material>(mat: M, clock: { value: number }, amp: number, lift: number): M {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = clock;
    sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float sway = sin(uTime * 1.3 + ip.x * 0.37 + ip.z * 0.23) * ${amp.toFixed(3)} * max(0.0, position.y + ${lift.toFixed(2)});
      transformed.x += sway; transformed.z += sway * 0.6;`);
  };
  return mat;
}

/** 배경마다 빛·하늘·안개 */
interface Preset {
  sky: [number, number, number]; fog: number; fogNear: number; fogFar: number;
  hemi: [number, number, number]; sun: [number, number]; sunOff: [number, number, number];
  disc: number; discSize: number; clouds: boolean; stars: boolean; motes: number; moteSize: number; exposure: number;
}
const PRESETS: Record<BackgroundId, Preset> = {
  forest: { sky: [0x76b3e6, 0xc4e2f3, 0xe6eedf], fog: 0xe6eedf, fogNear: 30, fogFar: 120, hemi: [0xe2f0ff, 0x7e9466, 1.0], sun: [0xfff0d6, 2.1], sunOff: [11, 19, 7], disc: 0xfff6dc, discSize: 9, clouds: true, stars: false, motes: 0xfffad7, moteSize: 0.12, exposure: 1 },
  beach: { sky: [0x4f9fe4, 0xb9e1f6, 0xeaf3f1], fog: 0xeaf3f1, fogNear: 40, fogFar: 170, hemi: [0xeaf6ff, 0xd8c8a0, 1.15], sun: [0xfff4e0, 2.3], sunOff: [10, 20, -6], disc: 0xfffbe6, discSize: 10, clouds: true, stars: false, motes: 0xffffff, moteSize: 0.06, exposure: 1 },
  flowers: { sky: [0x86b2de, 0xf3d6b6, 0xf7e2c6], fog: 0xf5dfc4, fogNear: 30, fogFar: 120, hemi: [0xffeedd, 0x93a06a, 0.95], sun: [0xffcf95, 2.3], sunOff: [16, 9, 4], disc: 0xffe2b0, discSize: 12, clouds: true, stars: false, motes: 0xfff1c2, moteSize: 0.1, exposure: 1.02 },
  campfire: { sky: [0x07112a, 0x18284b, 0x2a3a5c], fog: 0x1c2741, fogNear: 16, fogFar: 70, hemi: [0x4a5a8a, 0x1a2133, 0.75], sun: [0x9fb4ff, 0.6], sunOff: [-8, 16, -6], disc: 0xf3f0d8, discSize: 6, clouds: false, stars: true, motes: 0xdfff8a, moteSize: 0.13, exposure: 1.05 },
};

/** 목적지 — 앉는 곳 가운데 · 앉아서 보는 쪽 · 바닥에 앉는지 · 카메라 방향(앞·옆·위 비율) */
interface Dest { seat: THREE.Vector3; face: THREE.Vector3; floor: boolean; cam: [number, number, number] }

interface World {
  group: THREE.Group;
  dest: Dest;
  /** 걷는 동안 카메라가 서는 쪽 — -1 길 오른쪽(기본) · 1 왼쪽(바닷가: 땅 쪽에서 바다를 배경으로) */
  camSide?: 1 | -1;
  /** 카메라와 사람 사이에 들어오면 줄어드는 가까운 나무 */
  occ: { spots: [number, number, number][]; set: (i: number, k: number) => void; meshes: THREE.InstancedMesh[] } | null;
  update(dt: number, t: number): void;
}

export function createWalkStage(canvas: HTMLCanvasElement, onFrame: (h: WalkHeads) => void, opts: { timeScale?: number; illustrated?: boolean; characterScale?: number } = {}): WalkStage {
  const timeScale = Math.min(8, Math.max(0.25, opts.timeScale ?? 1)); // 시험용 ?speed= (기본 1)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const DREAM = new THREE.Color(0xf6f0e3);
  scene.background = new THREE.Color(0xe6eedf);
  const fog = new THREE.Fog(0xe6eedf, 30, 120); scene.fog = fog;
  const cam = new THREE.PerspectiveCamera(32, 9 / 16, 0.1, 500);
  const time = { value: 0 };

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const tmat = (c: THREE.ColorRepresentation) => keep(toon(c));
  const vtoon = () => keep(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }));

  // ---- 빛·그림자 ----
  const hemi = new THREE.HemisphereLight(0xe2f0ff, 0x7e9466, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const sunOff = new THREE.Vector3(11, 19, 7);

  // ---- 하늘 · 해/달 · 구름 · 별 · 먼 산 ----
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(300, 32, 16)), keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(mid, top, smoothstep(0.05, 0.55, h)); c = mix(bottom, c, smoothstep(-0.02, 0.16, h)); gl_FragColor = vec4(c, 1.0); }",
  })));
  sky.renderOrder = -1; scene.add(sky);
  const discMat = keep(new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false, transparent: true, opacity: 0.92 }));
  const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 40)), discMat); scene.add(disc);
  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,0.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return keep(new THREE.CanvasTexture(c));
  })();
  const clouds = new THREE.Group(); scene.add(clouds);
  {
    const puff = keep(new THREE.IcosahedronGeometry(1, 1)), cm = keep(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false, emissive: 0x9aa7b4, emissiveIntensity: 0.35 }));
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group(), a = (i / 9) * Math.PI * 2 + 0.4, r = 120 + (i % 3) * 25;
      for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(puff, cm); p.position.set((k - 2) * 4.2, Math.sin(k * 1.7) * 1.2, Math.cos(k * 2.3) * 2); p.scale.setScalar(4.5 - Math.abs(k - 2) * 1.1); c.add(p); }
      c.position.set(Math.cos(a) * r, 48 + (i % 4) * 9, Math.sin(a) * r - 20); c.lookAt(0, c.position.y, -20);
      clouds.add(c);
    }
  }
  const stars = (() => {
    const n = 600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = hash(i, 13) * Math.PI * 2, h = 0.08 + hash(i, 17) * 0.9, r = 260;
      pos[i * 3] = Math.cos(a) * Math.sqrt(1 - h * h) * r; pos[i * 3 + 1] = h * r; pos[i * 3 + 2] = Math.sin(a) * Math.sqrt(1 - h * h) * r;
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, map: glowTex, depthWrite: false })));
    p.frustumCulled = false; scene.add(p); return p;
  })();
  const mountains = new THREE.Group(); scene.add(mountains);
  {
    const mg = keep(new THREE.ConeGeometry(1, 1, 7));
    const mats = [0x8fb29b, 0x9cb9a6, 0x84a693].map((c) => keep(new THREE.MeshLambertMaterial({ color: c, flatShading: true })));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = 125 + hash(i, 3) * 40, h = 22 + hash(i, 7) * 30;
      const m = new THREE.Mesh(mg, mats[i % 3]); m.scale.set(h * 1.4, h, h * 1.4); m.position.set(Math.cos(a) * r + 4, h / 2 - 2, Math.sin(a) * r - 20);
      mountains.add(m);
    }
  }

  // ---- 길(넷이 같다) ----
  const curve = new THREE.CatmullRomCurve3(FOREST_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const L = curve.getLength();
  const u = (s: number) => Math.min(1, Math.max(0, s / L));
  const pathAt = (s: number) => curve.getPointAt(u(s));
  const tanAt = (s: number) => { const t = curve.getTangentAt(u(s)); t.y = 0; return t.normalize(); };
  const T0 = tanAt(0), N0 = leftOf(T0), START = pathAt(0);
  const E = pathAt(L), TE = tanAt(L), NE = leftOf(TE);
  const SEAT = E.clone().addScaledVector(NE, 1.1); // 목적지 앉는 곳(길 끝 왼쪽)
  const CENTER = new THREE.Vector3(5, 0, -18);

  // ---- 공용 모양·도구 ----
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C3 = new THREE.Color();
  const inst = (root: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = cast; m.receiveShadow = true; root.add(m); return m;
  };
  const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number | [number, number, number], rot = 0, tilt = 0) => {
    Q.setFromEuler(new THREE.Euler(tilt, rot, 0)); M4.compose(P3.set(x, y, z), Q, Array.isArray(s) ? S3.set(...s) : S3.set(s, s, s)); m.setMatrixAt(i, M4);
  };
  const done = (...ms: THREE.InstancedMesh[]) => { for (const m of ms) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
  const gradColors = (geo: THREE.BufferGeometry, lo: number, hi: number, y0: number, y1: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute, a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(), out: number[] = [];
    for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, sstep(y0, y1, p.getY(i))); out.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(out, 3)); return geo;
  };
  const blob = (r: number, x: number, y: number, z: number) => { const g = new THREE.IcosahedronGeometry(r, 1); g.translate(x, y, z); return g; };
  const cone = (r: number, h: number, y: number) => { const g = new THREE.ConeGeometry(r, h, 8); g.translate(0, y, 0); return g; };
  const roundGeo = keep(gradColors(mergeGeometries([blob(1, 0, 0, 0), blob(0.72, 0.62, -0.25, 0.2), blob(0.75, -0.58, -0.2, -0.12), blob(0.66, 0.08, 0.5, -0.25)])!, 0x4f8a45, 0x9fd26c, -0.9, 1.1));
  const pineGeo = keep(gradColors(mergeGeometries([cone(1.15, 1.5, 0), cone(0.9, 1.3, 0.75), cone(0.6, 1.1, 1.45)])!, 0x3e7350, 0x7fb873, -0.7, 2.0));
  const bushGeo = keep(gradColors(mergeGeometries([blob(0.5, 0, 0, 0), blob(0.38, 0.4, -0.1, 0.1), blob(0.36, -0.38, -0.12, 0)])!, 0x4b8a46, 0x8cc865, -0.4, 0.5));
  const trunkGeo = keep(new THREE.CylinderGeometry(0.11, 0.19, 1.6, 7)); trunkGeo.translate(0, 0.8, 0);
  const leafMat = windy(vtoon(), time, 0.05, 0.9), pineMat = windy(vtoon(), time, 0.035, 0.7), bushMat = windy(vtoon(), time, 0.03, 0.4);
  const bladeGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([-0.028, 0, 0, 0.028, 0, 0, 0.008, 0.17 + k * 0.03, 0.02], 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // 위를 보게 — 뒷면이 까맣게 안 보이게
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
      g.rotateY((k / 3) * Math.PI); g.translate((k - 1) * 0.04, 0, (k % 2) * 0.03); parts.push(g);
    }
    return keep(gradColors(mergeGeometries(parts)!, 0x6aa64f, 0xcbe78f, 0, 0.2));
  })();
  const grassMat = windy(keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), time, 0.22, 0.0);
  const stemGeo = keep(new THREE.CylinderGeometry(0.008, 0.01, 0.2, 4)); stemGeo.translate(0, 0.1, 0);
  const headGeo = keep(new THREE.IcosahedronGeometry(0.045, 0)); headGeo.scale(1, 0.6, 1); headGeo.translate(0, 0.21, 0);
  const stemMat = windy(keep(new THREE.MeshLambertMaterial({ color: 0x5d9a4a })), time, 0.12, 0), headMat = windy(keep(toon(0xffffff)), time, 0.12, 0);
  const rockGeo = keep(new THREE.DodecahedronGeometry(0.45, 0));
  const logGeo = keep(new THREE.CylinderGeometry(0.12, 0.13, 1.5, 9)); logGeo.rotateZ(Math.PI / 2);
  const PETALS = [0xffffff, 0xffb3c7, 0xffe07a, 0xc9b6ff, 0xff9d7a, 0xffffff];
  const wood = tmat(0xa47a52), woodDark = tmat(0x7d5a3c), bark = tmat(0x8d7058);

  /** 땅 한 장 — heightAt(높이) · colorAt(색) */
  const terrain = (root: THREE.Object3D, heightAt: (x: number, z: number) => number, colorAt: (x: number, z: number, y: number, c: THREE.Color) => void) => {
    const S = 240, N = 170, geo = keep(new THREE.PlaneGeometry(S, S, N, N));
    geo.rotateX(-Math.PI / 2); geo.translate(CENTER.x, 0, CENTER.z);
    const pos = geo.attributes.position as THREE.BufferAttribute, col: number[] = [], c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
      pos.setY(i, y); colorAt(x, z, y, c); col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, vtoon()); m.receiveShadow = true; root.add(m); return m;
  };
  /** 흙길 띠 */
  const pathRibbon = (root: THREE.Object3D, color: number) => {
    const Nn = 260, W = 0.82, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= Nn; i++) {
      const s = (i / Nn) * L, p = pathAt(s), n = leftOf(tanAt(s)), wob = 1 + (fbm(s * 0.6, 3) - 0.5) * 0.18;
      pos.push(p.x + n.x * W * wob, 0.02, p.z + n.z * W * wob, p.x - n.x * W * wob, 0.02, p.z - n.z * W * wob);
      if (i < Nn) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, tmat(color)); m.receiveShadow = true; root.add(m);
  };
  /** 길가 돌 */
  const edgeStones = (root: THREE.Object3D, color: number) => {
    const n = Math.floor(L / 1.3), m = inst(root, rockGeo, tmat(color), n);
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * 1.3, p = pathAt(s), nn = leftOf(tanAt(s)), side = k % 2 ? 1 : -1, r = 0.16 + hash(k, 77) * 0.1;
      put(m, k, p.x + nn.x * side * 0.98, 0.03, p.z + nn.z * side * 0.98, [r, r * 0.45, r * 0.9], hash(k, 4) * 6);
    }
    done(m);
  };
  /** 나무 숲(둥근 나무·소나무) — 가까운 나무는 occ 로 돌려준다 */
  const forestTrees = (root: THREE.Object3D, heightAt: (x: number, z: number) => number, o: { near: number; far: number; seed: number; minPath: number; pine: number; tint: (i: number, pine: boolean, c: THREE.Color) => void; side?: (x: number, z: number) => boolean }) => {
    const ok = (sp: [number, number, number][]) => (o.side ? sp.filter(([x, z]) => o.side!(x, z)) : sp);
    const near = ok(treeSpots(FOREST_PATH, o.near, o.seed, 13, o.minPath, 1.9)), far = ok(treeSpots(FOREST_PATH, o.far, o.seed + 4, 30, 9, 2.6));
    const spots = [...near, ...far];
    const isPine = (i: number) => hash(i, o.seed + 1.3) < o.pine;
    const idx: number[] = []; { let r = 0, p = 0; spots.forEach((_, i) => idx.push(isPine(i) ? p++ : r++)); }
    const nP = spots.filter((_, i) => isPine(i)).length;
    const trunks = inst(root, trunkGeo, bark, spots.length), rounds = inst(root, roundGeo, leafMat, spots.length - nP), pines = inst(root, pineGeo, pineMat, nP);
    const set = (i: number, k: number) => {
      const [x, z, s0] = spots[i], y = heightAt(x, z), s = s0 * 1.15 * Math.max(0.001, k), rot = hash(i, 9) * 6.28;
      if (isPine(i)) { put(trunks, i, x, y, z, [s * 0.9, s * 0.8, s * 0.9], rot); put(pines, idx[i], x, y + 1.15 * s, z, s * 1.05, rot); }
      else { put(trunks, i, x, y, z, s, rot); put(rounds, idx[i], x, y + 2.05 * s, z, [s * 1.12, s * 1.02, s * 1.12], rot); }
    };
    spots.forEach((_, i) => { set(i, 1); const pine = isPine(i); o.tint(i, pine, C3); (pine ? pines : rounds).setColorAt(idx[i], C3); });
    done(trunks, rounds, pines);
    return { spots: near, set, meshes: [trunks, rounds, pines] };
  };
  const scatter = (n: number, seed: number, w: number, h: number, ok: (x: number, z: number, i: number) => boolean): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; out.length < n && i < n * 12; i++) {
      const x = CENTER.x + (hash(i, seed) - 0.5) * w, z = CENTER.z + (hash(i, seed + 6) - 0.5) * h;
      if (Math.hypot(x - SEAT.x, z - SEAT.z) > 1.35 && ok(x, z, i)) out.push([x, z]); // 앉는 곳(벤치·돗자리) 둘레는 비운다
    }
    return out;
  };
  const grassTufts = (root: THREE.Object3D, heightAt: (x: number, z: number) => number, n: number, ok: (x: number, z: number) => boolean, scale = 1) => {
    const sp = scatter(n, 31, 46, 64, (x, z, i) => { const d = distToPolyline(FOREST_PATH, x, z); return d > 1.05 && d < 12 && ok(x, z) && hash(i, 41) < 1.1 - d / 12; });
    const m = inst(root, bladeGeo, grassMat, sp.length, false);
    sp.forEach(([x, z], i) => put(m, i, x, heightAt(x, z), z, (0.65 + hash(i, 5) * 0.5) * scale, hash(i, 6) * 6.28)); done(m);
  };
  const flowerField = (root: THREE.Object3D, heightAt: (x: number, z: number) => number, n: number, ok: (x: number, z: number) => boolean, color: (x: number, z: number, i: number) => number, scale = 1) => {
    const sp = scatter(n, 51, 44, 62, (x, z) => ok(x, z));
    const stems = inst(root, stemGeo, stemMat, sp.length, false), heads = inst(root, headGeo, headMat, sp.length, false);
    sp.forEach(([x, z], i) => { const y = heightAt(x, z), s = (0.9 + hash(i, 8) * 0.6) * scale; put(stems, i, x, y, z, s); put(heads, i, x, y, z, s); heads.setColorAt(i, C3.set(color(x, z, i))); });
    done(stems, heads);
  };
  const flatNear = (d: number) => sstep(1.8, 9, d);

  // ================= 배경 1 · 숲길 =================
  const buildForest = (): World => {
    const g = new THREE.Group(); scene.add(g);
    const POND = E.clone().addScaledVector(NE, -3.4).addScaledVector(TE, 6.8);
    const flat = (x: number, z: number) => Math.min(distToPolyline(FOREST_PATH, x, z), Math.hypot(x - POND.x, z - POND.z) - 3.4, Math.hypot(x - SEAT.x, z - SEAT.z) - 1.2);
    const h = (x: number, z: number) => ((fbm(x * 0.07, z * 0.07) * 2.6 - 0.6) + fbm(x * 0.018 + 7, z * 0.018 + 3) * 16 * sstep(26, 75, Math.hypot(x - CENTER.x, z - CENTER.z))) * flatNear(flat(x, z));
    const g1 = new THREE.Color(0x77ad58), g2 = new THREE.Color(0xa9d070), g3 = new THREE.Color(0x5f9a4f), dirt = new THREE.Color(0xd9c294), sand = new THREE.Color(0xe7d9ab);
    terrain(g, h, (x, z, y, c) => {
      c.copy(g1).lerp(g2, fbm(x * 0.13, z * 0.13)).lerp(g3, Math.max(0, fbm(x * 0.05 + 9, z * 0.05) - 0.55) * 1.6).lerp(g2, Math.min(0.35, Math.max(0, y) * 0.03));
      c.lerp(dirt, 1 - sstep(1.0, 1.9, distToPolyline(FOREST_PATH, x, z))).lerp(sand, (1 - sstep(3.3, 4.4, Math.hypot(x - POND.x, z - POND.z))) * 0.9);
    });
    pathRibbon(g, 0xdcc69a); edgeStones(g, 0xa9a59b);
    const occ = forestTrees(g, h, { near: 120, far: 150, seed: 7, minPath: 2.2, pine: 0.3, tint: (i, pine, c) => (pine ? c.setHSL(0.36 + hash(i, 2) * 0.04, 0.35, 0.55 + hash(i, 5) * 0.12) : c.setHSL(0.25 + hash(i, 2) * 0.08, 0.45, 0.62 + hash(i, 5) * 0.14)) });
    const bs = treeSpots(FOREST_PATH, 70, 21, 9, 1.5, 1.2), bushes = inst(g, bushGeo, bushMat, bs.length);
    bs.forEach(([x, z, s], i) => put(bushes, i, x, h(x, z) + 0.3 * s, z, s * 0.9, hash(i, 4) * 6.28)); done(bushes);
    grassTufts(g, h, 2600, () => true);
    flowerField(g, h, 520, (x, z) => { const d = distToPolyline(FOREST_PATH, x, z); return d > 1.1 && d < 6.5 && fbm(x * 0.35, z * 0.35) > 0.5; }, (_x, _z, i) => PETALS[Math.floor(hash(i, 9) * PETALS.length)]);
    const rs = treeSpots(FOREST_PATH, 34, 61, 14, 1.6, 2), rocks = inst(g, rockGeo, tmat(0xa9a59b), rs.length);
    rs.forEach(([x, z, s], i) => put(rocks, i, x, h(x, z) + 0.05, z, [s * 0.9, s * 0.55, s * 0.8], hash(i, 3) * 6)); done(rocks);
    // 갈림길 표지판
    const sign = new THREE.Group(); sign.position.copy(START).addScaledVector(N0, 2.3).addScaledVector(T0, 0.4);
    const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.075, 2.0, 8)), woodDark); post.position.y = 1.0; post.castShadow = true; sign.add(post);
    const boardGeo = keep(new THREE.BoxGeometry(0.9, 0.22, 0.05));
    ["숲길", "바닷가", "꽃밭 언덕", "밤 모닥불"].forEach((t, i) => {
      const face = keep(new THREE.MeshToonMaterial({ map: label(t), gradientMap: toonGradient() }));
      const b = new THREE.Mesh(boardGeo, [wood, wood, wood, wood, face, face]); b.castShadow = true;
      b.position.set(i % 2 ? -0.38 : 0.38, 1.75 - i * 0.27, 0); b.rotation.y = (i % 2 ? -1 : 1) * 0.3; sign.add(b);
    });
    sign.rotation.y = yawOf(T0) + 0.5; g.add(sign);
    // 벤치
    const bench = new THREE.Group(); bench.position.copy(SEAT); bench.rotation.y = yawOf(NE.clone().negate());
    const plank = keep(new THREE.BoxGeometry(1.5, 0.035, 0.11));
    for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(plank, wood); p.position.set(0, 0.2, -0.12 + k * 0.12); p.castShadow = true; p.receiveShadow = true; bench.add(p); }
    for (let k = 0; k < 2; k++) { const p = new THREE.Mesh(plank, wood); p.position.set(0, 0.36 + k * 0.13, -0.2); p.rotation.x = -0.12; p.castShadow = true; bench.add(p); }
    const legGeo = keep(new THREE.BoxGeometry(0.06, 0.2, 0.32)), postGeo = keep(new THREE.BoxGeometry(0.05, 0.36, 0.05));
    for (const x of [-0.65, 0.65]) {
      const l = new THREE.Mesh(legGeo, woodDark); l.position.set(x, 0.1, -0.02); l.castShadow = true; bench.add(l);
      const b = new THREE.Mesh(postGeo, woodDark); b.position.set(x, 0.38, -0.21); bench.add(b);
    }
    g.add(bench);
    // 연못
    const water = new THREE.Mesh(keep(new THREE.CircleGeometry(3.2, 40)), keep(new THREE.MeshStandardMaterial({ color: 0x6fbad3, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.92 })));
    water.rotation.x = -Math.PI / 2; water.position.copy(POND).setY(0.03); water.receiveShadow = true; g.add(water);
    const padGeo = keep(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 10, 1, false, 0.4, Math.PI * 1.8)), padMat = tmat(0x6fae5a);
    for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(padGeo, padMat); const a = k * 1.1, r = 1 + (k % 3) * 0.6; p.position.set(POND.x + Math.cos(a) * r, 0.045, POND.z + Math.sin(a) * r); p.rotation.y = a; g.add(p); }
    const reedGeo = keep(new THREE.ConeGeometry(0.04, 0.9, 5)); reedGeo.translate(0, 0.45, 0);
    const reeds = inst(g, reedGeo, windy(keep(toon(0x7da35c)), time, 0.08, 0), 22);
    for (let k = 0; k < 22; k++) { const a = (k / 22) * Math.PI * 2 + hash(k, 2), r = 3.25 + hash(k, 3) * 0.4; put(reeds, k, POND.x + Math.cos(a) * r, 0, POND.z + Math.sin(a) * r, 0.8 + hash(k, 4) * 0.6); }
    done(reeds);
    return { group: g, occ, dest: { seat: SEAT, face: NE.clone().negate(), floor: false, cam: [1, 0.32, 0.42] }, update: () => {} };
  };

  // ================= 배경 2 · 바닷가 =================
  const buildBeach = (): World => {
    const g = new THREE.Group(); scene.add(g);
    // 길 오른쪽(-) 3m 밖부터 바다 쪽으로 내려간다 · 왼쪽은 모래 언덕 → 먼 언덕
    const h = (x: number, z: number) => {
      const lat = latOf(x, z);
      if (lat < -3) return Math.max(-3, -(-lat - 3) * 0.12);
      const dune = fbm(x * 0.09, z * 0.09) * 1.4 * sstep(4, 14, lat);
      return dune + fbm(x * 0.018 + 7, z * 0.018 + 3) * 14 * sstep(26, 75, Math.hypot(x - CENTER.x, z - CENTER.z)) * sstep(6, 20, lat);
    };
    const sand = new THREE.Color(0xf2e3b6), wet = new THREE.Color(0xd8bf8c), under = new THREE.Color(0xc4b081), duneG = new THREE.Color(0xb8c27c), hillG = new THREE.Color(0x8fb56a);
    terrain(g, h, (x, z, y, c) => {
      const lat = latOf(x, z);
      c.copy(sand).lerp(new THREE.Color(0xfaedc6), fbm(x * 0.2, z * 0.2) * 0.5);
      c.lerp(duneG, sstep(7, 14, lat) * 0.6).lerp(hillG, sstep(16, 30, lat));
      c.lerp(wet, sstep(-0.12, -0.3, y)).lerp(under, sstep(-0.35, -0.8, y));
    });
    // 바다(물결)
    const seaGeo = keep(new THREE.PlaneGeometry(420, 420, 90, 90)); seaGeo.rotateX(-Math.PI / 2);
    const seaMat = keep(new THREE.MeshStandardMaterial({ color: 0x4fb3d4, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.86 }));
    seaMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        transformed.y += sin(position.x * 0.35 + uTime * 1.1) * 0.06 + sin(position.z * 0.27 - uTime * 0.8) * 0.05;`);
    };
    const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.set(CENTER.x, -0.24, CENTER.z); sea.receiveShadow = true; g.add(sea);
    // 물가 하얀 거품(밀려왔다 빠진다)
    const foamMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
    {
      const Nn = 200, pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= Nn; i++) {
        const s = -12 + (i / Nn) * (L + 24), p = pathAt(Math.max(0, Math.min(L, s))).addScaledVector(s < 0 ? T0 : s > L ? TE : tanAt(s), s < 0 ? s : s > L ? s - L : 0), n = leftOf(tanAt(Math.max(0, Math.min(L, s))));
        const a = p.clone().addScaledVector(n, -4.9), b = p.clone().addScaledVector(n, -5.5);
        pos.push(a.x, -0.17, a.z, b.x, -0.17, b.z);
        if (i < Nn) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const fg = keep(new THREE.BufferGeometry()); fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
      g.add(new THREE.Mesh(fg, foamMat));
    }
    // 나무 데크 길
    {
      const n = Math.floor(L / 0.32), planks = inst(g, keep(new THREE.BoxGeometry(1.75, 0.05, 0.27)), tmat(0xc7a27a), n);
      for (let k = 0; k < n; k++) { const s = (k + 0.5) * 0.32, p = pathAt(s); put(planks, k, p.x, 0.035, p.z, 1, yawOf(tanAt(s))); planks.setColorAt(k, C3.setHSL(0.08, 0.35, 0.62 + hash(k, 3) * 0.1)); }
      done(planks);
    }
    // 해송(왼쪽 언덕) · 바위(물가) · 조개 · 갯풀
    const occ = forestTrees(g, h, { near: 70, far: 120, seed: 19, minPath: 4.5, pine: 0.85, tint: (i, _p, c) => c.setHSL(0.37 + hash(i, 2) * 0.03, 0.3, 0.45 + hash(i, 5) * 0.1), side: (x, z) => latOf(x, z) > 4.5 });
    const rs = scatter(28, 71, 50, 70, (x, z) => { const l = latOf(x, z); return l < -3.8 && l > -9; });
    const rocks = inst(g, rockGeo, tmat(0x9a968e), rs.length);
    rs.forEach(([x, z], i) => { const s = 0.7 + hash(i, 4) * 1.4; put(rocks, i, x, h(x, z) - 0.05, z, [s, s * 0.6, s * 0.85], hash(i, 3) * 6); }); done(rocks);
    const shellGeo = keep(new THREE.IcosahedronGeometry(0.05, 0)); shellGeo.scale(1, 0.4, 1.2);
    const ss = scatter(90, 81, 40, 60, (x, z) => { const l = latOf(x, z); return Math.abs(l) > 1.1 && l > -4.6 && l < 5; });
    const shells = inst(g, shellGeo, tmat(0xffffff), ss.length, false);
    ss.forEach(([x, z], i) => { put(shells, i, x, h(x, z) + 0.01, z, 0.8 + hash(i, 2) * 0.8, hash(i, 3) * 6); shells.setColorAt(i, C3.set([0xffffff, 0xffd6d6, 0xffe9c7, 0xf2e9ff][i % 4])); }); done(shells);
    grassTufts(g, h, 1200, (x, z) => latOf(x, z) > 3.5, 1.3);
    // 등대(바다 먼 곶)
    {
      const lh = new THREE.Group(); lh.position.copy(E).addScaledVector(TE, 22).addScaledVector(NE, -24); lh.position.y = -0.3;
      const isle = new THREE.Mesh(rockGeo, tmat(0x8f8a82)); isle.scale.set(9, 3.2, 7); lh.add(isle);
      const bands = [0xffffff, 0xe0584f, 0xffffff, 0xe0584f];
      bands.forEach((c, k) => { const b = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.85 - k * 0.07, 0.9 - k * 0.07, 1.5, 14)), tmat(c)); b.position.y = 1.6 + k * 1.5; b.castShadow = true; lh.add(b); });
      const lamp = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xfff1b0 }))); lamp.position.y = 7.9; lh.add(lamp);
      const roof = new THREE.Mesh(keep(new THREE.ConeGeometry(0.75, 0.8, 12)), tmat(0xe0584f)); roof.position.y = 8.7; lh.add(roof);
      g.add(lh);
    }
    // 갈매기(날갯짓하며 맴돈다)
    const gulls: THREE.Group[] = [];
    const wingGeo = keep(new THREE.BufferGeometry()); wingGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.45, 0.02, -0.08, 0.38, 0, 0.12], 3)); wingGeo.computeVertexNormals();
    const gullMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    for (let k = 0; k < 4; k++) {
      const bird = new THREE.Group();
      for (const s of [1, -1]) { const w = new THREE.Mesh(wingGeo, gullMat); w.scale.x = s; w.name = s > 0 ? "r" : "l"; bird.add(w); }
      g.add(bird); gulls.push(bird);
    }
    // 목적지: 물가 쪽 통나무 — 바닷가를 따라 등대 쪽을 본다(카메라가 땅 쪽 앞에서 얼굴과 바다를 함께 담게)
    const BSEAT = E.clone().addScaledVector(NE, -1.5).addScaledVector(TE, -0.2), BFACE = TE.clone().addScaledVector(NE, -0.35).normalize();
    const log = new THREE.Mesh(logGeo, tmat(0xa08b76)); log.position.copy(BSEAT).setY(0.1); log.rotation.y = yawOf(BFACE); log.castShadow = true; log.receiveShadow = true; g.add(log);
    const sea0 = E.clone().addScaledVector(NE, -14);
    return {
      group: g, occ, camSide: 1, dest: { seat: BSEAT, face: BFACE, floor: false, cam: [0.8, -0.8, 0.4] },
      update: (_dt, t) => {
        foamMat.opacity = 0.35 + Math.sin(t * 0.9) * 0.25;
        gulls.forEach((b, k) => {
          const a = t * (0.18 + k * 0.03) + k * 1.7, r = 7 + k * 2;
          b.position.set(sea0.x + Math.cos(a) * r, 7 + k * 1.2 + Math.sin(t + k) * 0.4, sea0.z + Math.sin(a) * r);
          b.rotation.y = -a; const f = Math.sin(t * 6 + k) * 0.5;
          for (const w of b.children) w.rotation.z = (w.name === "r" ? 1 : -1) * f;
        });
      },
    };
  };

  // ================= 배경 3 · 꽃밭 언덕 =================
  const buildFlowers = (): World => {
    const g = new THREE.Group(); scene.add(g);
    const TREE = SEAT.clone().addScaledVector(NE, 1.6).addScaledVector(TE, 0.4);
    const flat = (x: number, z: number) => Math.min(distToPolyline(FOREST_PATH, x, z), Math.hypot(x - TREE.x, z - TREE.z) - 2.5);
    const h = (x: number, z: number) => ((fbm(x * 0.045, z * 0.045) * 4.2 - 1.2) + fbm(x * 0.018 + 7, z * 0.018 + 3) * 14 * sstep(26, 75, Math.hypot(x - CENTER.x, z - CENTER.z))) * sstep(2.2, 10, flat(x, z));
    const a1 = new THREE.Color(0x96c867), a2 = new THREE.Color(0xc6de86), dirt = new THREE.Color(0xe2cd9c);
    terrain(g, h, (x, z, y, c) => { c.copy(a1).lerp(a2, fbm(x * 0.11, z * 0.11)).lerp(a2, Math.min(0.4, Math.max(0, y) * 0.05)); c.lerp(dirt, 1 - sstep(1.0, 1.9, distToPolyline(FOREST_PATH, x, z))); });
    pathRibbon(g, 0xe6d3a5);
    // 꽃 들판 — 색이 무리 지어 바뀐다
    const FIELD = [0xb9a2ea, 0xffd75e, 0xff9fbf, 0xffffff, 0xffa66b, 0xc7b3ff];
    flowerField(g, h, 3200, (x, z) => { const d = distToPolyline(FOREST_PATH, x, z); return d > 1.05 && d < 22; }, (x, z, i) => (hash(i, 3) < 0.15 ? 0xffffff : FIELD[Math.floor(fbm(x * 0.08 + 3, z * 0.08) * FIELD.length * 1.2) % FIELD.length]), 1.35);
    grassTufts(g, h, 1600, () => true, 1.1);
    const occ = forestTrees(g, h, { near: 18, far: 50, seed: 29, minPath: 5, pine: 0.1, tint: (i, _p, c) => c.setHSL(0.22 + hash(i, 2) * 0.06, 0.5, 0.6 + hash(i, 5) * 0.12) });
    // 큰 나무 + 돗자리 + 바구니
    const bigT = inst(g, trunkGeo, bark, 1), bigC = inst(g, roundGeo, leafMat, 1);
    put(bigT, 0, TREE.x, 0, TREE.z, [2.4, 2.1, 2.4]); put(bigC, 0, TREE.x, 2.05 * 2.3, TREE.z, [2.9, 2.5, 2.9]); bigC.setColorAt(0, C3.setHSL(0.24, 0.5, 0.66)); done(bigT, bigC);
    const mc = document.createElement("canvas"); mc.width = mc.height = 128; const mg = mc.getContext("2d")!;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { mg.fillStyle = (i + j) % 2 ? "#f6f1e7" : "#e9837a"; mg.fillRect(i * 16, j * 16, 16, 16); }
    const mt = keep(new THREE.CanvasTexture(mc)); mt.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.7, 1.2)), keep(new THREE.MeshToonMaterial({ map: mt, gradientMap: toonGradient() })));
    mat.rotation.x = -Math.PI / 2; mat.rotation.z = yawOf(NE.clone().negate()); mat.position.copy(SEAT).setY(0.025); mat.receiveShadow = true; g.add(mat);
    const basket = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.15, 0.12, 0.16, 10)), tmat(0xc89a5e)); basket.position.copy(SEAT).addScaledVector(TE, 0.95).addScaledVector(NE, 0.2).setY(0.1); basket.castShadow = true; g.add(basket);
    // 나비
    const wing = keep(new THREE.CircleGeometry(0.06, 8)); wing.translate(0.06, 0, 0);
    const flies: THREE.Group[] = [];
    [0xffffff, 0xffe27a, 0xa9c8ff, 0xffb3d1, 0xffffff, 0xffe27a].forEach((c) => {
      const f = new THREE.Group(), m = keep(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      for (const s of [1, -1]) { const w = new THREE.Mesh(wing, m); w.scale.x = s; w.name = s > 0 ? "r" : "l"; f.add(w); }
      g.add(f); flies.push(f);
    });
    return {
      group: g, occ, dest: { seat: SEAT, face: NE.clone().negate(), floor: true, cam: [1, 0.35, 0.5] },
      update: (_dt, t) => {
        flies.forEach((f, k) => {
          const s = ((t * 0.5 + k * 7) % L), p = pathAt(s), n = leftOf(tanAt(s));
          f.position.copy(p).addScaledVector(n, Math.sin(t * 0.7 + k) * 2.5).setY(0.6 + Math.sin(t * 1.3 + k) * 0.35);
          f.rotation.y = t * 0.8 + k; const flap = Math.sin(t * 14 + k) * 0.9;
          for (const w of f.children) w.rotation.y = (w.name === "r" ? 1 : -1) * flap;
        });
      },
    };
  };

  // ================= 배경 4 · 밤 모닥불 =================
  const buildCampfire = (): World => {
    const g = new THREE.Group(); scene.add(g);
    const FIRE = SEAT.clone().addScaledVector(NE, -1.45);
    const flat = (x: number, z: number) => Math.min(distToPolyline(FOREST_PATH, x, z), Math.hypot(x - SEAT.x, z - SEAT.z) - 2.4);
    const h = (x: number, z: number) => ((fbm(x * 0.07 + 2, z * 0.07) * 2.6 - 0.6) + fbm(x * 0.018 + 7, z * 0.018 + 3) * 16 * sstep(26, 75, Math.hypot(x - CENTER.x, z - CENTER.z))) * flatNear(flat(x, z));
    const g1 = new THREE.Color(0x5f8f55), g2 = new THREE.Color(0x7fa86a), dirt = new THREE.Color(0xb39b74);
    terrain(g, h, (x, z, _y, c) => { c.copy(g1).lerp(g2, fbm(x * 0.13, z * 0.13)); c.lerp(dirt, 1 - sstep(1.0, 1.9, Math.min(distToPolyline(FOREST_PATH, x, z), Math.hypot(x - FIRE.x, z - FIRE.z) + 0.2))); });
    pathRibbon(g, 0xb8a27c); edgeStones(g, 0x8e8b84);
    const occ = forestTrees(g, h, { near: 120, far: 150, seed: 41, minPath: 2.2, pine: 0.55, tint: (i, pine, c) => (pine ? c.setHSL(0.4, 0.3, 0.42 + hash(i, 5) * 0.1) : c.setHSL(0.3, 0.35, 0.48 + hash(i, 5) * 0.1)) });
    grassTufts(g, h, 1800, (x, z) => Math.hypot(x - FIRE.x, z - FIRE.z) > 0.9);
    flowerField(g, h, 160, (x, z) => { const d = distToPolyline(FOREST_PATH, x, z); return d > 1.2 && d < 5; }, () => 0xffffff);
    // 길가 등불(빛은 그림으로만 — 불빛을 많이 켜면 폰이 느려진다)
    const glowMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc977, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const lampMat = keep(new THREE.MeshBasicMaterial({ color: 0xffd998 }));
    for (let s = 3; s < L - 2; s += 6.5) {
      const p = pathAt(s), n = leftOf(tanAt(s)), side = Math.round(s / 6.5) % 2 ? 1 : -1, q = p.clone().addScaledVector(n, side * 1.25);
      const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.035, 0.9, 6)), woodDark); post.position.copy(q).setY(0.45); g.add(post);
      const lamp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.16, 0.2, 0.16)), lampMat); lamp.position.copy(q).setY(0.98); g.add(lamp);
      const glow = new THREE.Sprite(glowMat); glow.position.copy(q).setY(0.98); glow.scale.setScalar(1.3); g.add(glow);
    }
    // 모닥불: 돌 · 장작 · 불꽃 · 불씨 · 불빛
    const ring = inst(g, rockGeo, tmat(0x7d7a74), 9);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; put(ring, k, FIRE.x + Math.cos(a) * 0.48, 0.05, FIRE.z + Math.sin(a) * 0.48, [0.3, 0.22, 0.26], a); } done(ring);
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(logGeo, tmat(0x6b4c36)); l.scale.set(0.5, 0.6, 0.6); l.position.copy(FIRE).setY(0.08 + k * 0.04); l.rotation.y = k * 1.05; g.add(l); }
    const flames = [0xff8a3a, 0xffb347, 0xffe18a].map((c, k) => { const f = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2 - k * 0.045, 0.44 - k * 0.09, 7)), keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92 }))); f.position.copy(FIRE).setY(0.28 - k * 0.03); g.add(f); return f; });
    const fireGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a4a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }))); fireGlow.position.copy(FIRE).setY(0.5); fireGlow.scale.setScalar(2.6); g.add(fireGlow);
    const fireLight = new THREE.PointLight(0xffa057, 7, 11, 1.6); fireLight.position.copy(FIRE).setY(0.7); g.add(fireLight);
    const embers = (() => {
      const n = 40, pos = new Float32Array(n * 3), gg = keep(new THREE.BufferGeometry()); gg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const p = new THREE.Points(gg, keep(new THREE.PointsMaterial({ color: 0xffb066, size: 0.06, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      p.frustumCulled = false; g.add(p); return { n, pos, gg };
    })();
    // 목적지: 불을 보는 통나무
    const log = new THREE.Mesh(logGeo, tmat(0x7a5c45)); log.position.copy(SEAT).setY(0.1); log.rotation.y = yawOf(NE.clone().negate()); log.castShadow = true; g.add(log);
    const log2 = new THREE.Mesh(logGeo, tmat(0x6f533f)); log2.position.copy(FIRE).addScaledVector(TE, 1.5).setY(0.1); log2.rotation.y = yawOf(TE) + Math.PI / 2 + 0.4; g.add(log2);
    return {
      group: g, occ, dest: { seat: SEAT, face: NE.clone().negate(), floor: false, cam: [1, 0.55, 0.4] },
      update: (_dt, t) => {
        flames.forEach((f, k) => { const s = 1 + Math.sin(t * (9 + k * 3) + k) * 0.12 + Math.sin(t * 23 + k) * 0.06; f.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); f.rotation.y = t * (1 + k); });
        fireLight.intensity = 6.2 + Math.sin(t * 11) * 0.8 + Math.sin(t * 27) * 0.5;
        fireGlow.material.opacity = 0.7 + Math.sin(t * 13) * 0.1;
        for (let i = 0; i < embers.n; i++) {
          const life = ((t * 0.45 + hash(i, 7)) % 1);
          embers.pos[i * 3] = FIRE.x + Math.sin(i * 2.1 + t) * 0.15 * (1 + life); embers.pos[i * 3 + 1] = 0.3 + life * 1.8; embers.pos[i * 3 + 2] = FIRE.z + Math.cos(i * 1.3 + t) * 0.15 * (1 + life);
        }
        embers.gg.attributes.position.needsUpdate = true;
      },
    };
  };

  // ---- 표지판 글씨 ----
  function label(text: string, w = 256, h = 64, bg = "#f2e4c4", fg = "#5a4330") {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg;
    g.font = `700 ${Math.round(h * 0.46)}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2 + 2);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  const BUILD: Record<BackgroundId, () => World> = { forest: buildForest, beach: buildBeach, flowers: buildFlowers, campfire: buildCampfire };
  const worlds: Partial<Record<BackgroundId, World>> = {};
  let worldId: BackgroundId = "forest";
  const worldOf = (id: BackgroundId) => (worlds[id] ??= BUILD[id]());
  const cur = () => worldOf(worldId);

  // ---- 떠다니는 빛(반딧불·빛 알갱이) ----
  const motes = (() => {
    const n = 80, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = hash(i, 99) * 100;
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = keep(new THREE.PointsMaterial({ size: 0.12, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfffad7 }));
    const p = new THREE.Points(g, mat); p.frustumCulled = false; scene.add(p);
    return { n, pos, seed, g, p, mat };
  })();

  // ---- 문 앞(꿈같은 빈 공간 · 둥근 풀밭 · 꽃) ----
  const doorHinge = new THREE.Group();
  const doorLight = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false }));
  {
    const g = new THREE.Group(); g.position.copy(DOOR);
    const isle = new THREE.Mesh(keep(new THREE.CylinderGeometry(4.2, 4.0, 0.3, 40)), tmat(0x9fcf78)); isle.position.y = -0.15; isle.receiveShadow = true; g.add(isle);
    const frameGeo = keep(new THREE.BoxGeometry(0.14, 2.3, 0.2));
    const lp = new THREE.Mesh(frameGeo, woodDark); lp.position.set(-0.67, 1.15, 0); lp.castShadow = true; g.add(lp);
    const rp = new THREE.Mesh(frameGeo, woodDark); rp.position.set(0.67, 1.15, 0); rp.castShadow = true; g.add(rp);
    const lintel = new THREE.Mesh(keep(new THREE.BoxGeometry(1.5, 0.18, 0.22)), woodDark); lintel.position.set(0, 2.37, 0); lintel.castShadow = true; g.add(lintel);
    const c = document.createElement("canvas"); c.width = 64; c.height = 128; const cg = c.getContext("2d")!;
    const gr = cg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "#bfe3f6"); gr.addColorStop(0.55, "#eef7e2"); gr.addColorStop(0.62, "#a8d47a"); gr.addColorStop(1, "#6fae55");
    cg.fillStyle = gr; cg.fillRect(0, 0, 64, 128); const lt = keep(new THREE.CanvasTexture(c)); lt.colorSpace = THREE.SRGBColorSpace; doorLight.map = lt;
    const light = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.2, 2.28)), doorLight); light.position.set(0, 1.14, -0.04); g.add(light);
    const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.2, 2.28)), tmat(0x6b5a4a)); back.position.set(0, 1.14, -0.06); g.add(back);
    doorHinge.position.set(-0.6, 0, 0.02); g.add(doorHinge);
    const panel = new THREE.Mesh(keep(new THREE.BoxGeometry(1.2, 2.26, 0.07)), tmat(0xc89b6a)); panel.position.set(0.6, 1.13, 0); panel.castShadow = true; doorHinge.add(panel);
    const insetGeo = keep(new THREE.BoxGeometry(0.85, 0.7, 0.02)), insetMat = tmat(0xb88a5c);
    for (const y of [0.55, 1.55]) { const inset = new THREE.Mesh(insetGeo, insetMat); inset.position.set(0.6, y, 0.04); doorHinge.add(inset); }
    const brass = tmat(0xe6c27a);
    const knob = new THREE.Mesh(keep(new THREE.SphereGeometry(0.05, 12, 10)), brass); knob.position.set(1.06, 1.05, 0.06); doorHinge.add(knob);
    const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.16)), keep(new THREE.MeshBasicMaterial({ map: label("AI 마음 동행", 320, 80, "#fff8ea", "#6b4f37") })));
    plate.position.set(0.6, 1.98, 0.075); doorHinge.add(plate);
    const bell = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 14, 10)), brass); bell.position.set(0.88, 1.25, 0.12); g.add(bell);
    const mirror = new THREE.Group(); mirror.position.set(-1.95, 0, 0.1);
    const mf = new THREE.Mesh(keep(new THREE.BoxGeometry(0.66, 1.6, 0.06)), woodDark); mf.position.y = 0.95; mf.castShadow = true; mirror.add(mf);
    const mg = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.54, 1.46)), keep(new THREE.MeshBasicMaterial({ color: 0xd6e9f3 }))); mg.position.set(0, 0.95, 0.035); mirror.add(mg);
    g.add(mirror);
    scene.add(g);
    const fl = inst(scene, headGeo, keep(toon(0xffffff)), 60, false), fs = inst(scene, stemGeo, keep(new THREE.MeshLambertMaterial({ color: 0x5d9a4a })), 60, false);
    for (let k = 0; k < 60; k++) {
      const a = hash(k, 5) * 6.28, r = 2.2 + hash(k, 6) * 1.7, x = DOOR.x + Math.cos(a) * r, z = DOOR.z + Math.sin(a) * r * 0.8;
      put(fl, k, x, 0, z, 1.2); put(fs, k, x, 0, z, 1.2); fl.setColorAt(k, C3.set(PETALS[k % PETALS.length]));
    }
    done(fl, fs);
  }

  // ---- 사람(귀여운 캐릭터) ----
  class Person {
    holder = new THREE.Group();
    chibi: Chibi | Walk2DCharacter;
    key: string;
    yaw = 0; wantYaw = 0;
    move: { to: THREE.Vector3; done: () => void } | null = null;
    timer: { t: number; fn: () => void } | null = null;
    talkT = 0;
    pathWalking = false;
    shown = true;
    constructor(public avatar: AvatarId, colors?: LookColors) {
      this.key = lookKey(avatar, colors);
      this.chibi = opts.illustrated ? new Walk2DCharacter(avatar)
        : new Chibi(avatar, avatarOf(avatar)!, { hair: colors?.hair, top: colors?.top, age: colors?.age, style: colors?.style });
      this.chibi.speed = WALK_SPEED;
      this.chibi.root.scale.setScalar(Math.max(0.5, Math.min(1.2, opts.characterScale ?? 1)));
      this.holder.add(this.chibi.root); scene.add(this.holder);
      // 2.5D 시험판은 DOM 이미지가 동일한 위치에 표시된다. 3D 텍스처 렌더에 의존하지 않는다.
      if (opts.illustrated) this.chibi.root.visible = false;
    }
    show(v: boolean) { this.shown = v; this.holder.visible = v; }
    place(p: THREE.Vector3, yaw: number) { this.holder.position.copy(p); this.yaw = this.wantYaw = yaw; this.move = null; this.timer = null; this.pathWalking = false; this.chibi.pose.seated = false; this.chibi.pose.floor = false; }
    goTo(p: THREE.Vector3): Promise<void> { return new Promise((res) => { this.move = { to: p.clone(), done: res }; }); }
    after(t: number, fn: () => void) { this.timer = { t, fn }; }
    turnTo(yaw: number): Promise<void> { this.wantYaw = yaw; return new Promise((res) => this.after(0.45, res)); }
    sit(floor: boolean): Promise<void> { this.chibi.pose.floor = floor; this.chibi.pose.seated = true; return new Promise((res) => this.after(0.9, res)); }
    standUp(): Promise<void> { this.chibi.pose.seated = false; this.chibi.pose.floor = false; return new Promise((res) => this.after(0.7, res)); }
    update(dt: number) {
      if (this.move) {
        const d = this.move.to.clone().sub(this.holder.position); d.y = 0;
        const dist = d.length();
        if (dist < 0.03) { this.holder.position.copy(this.move.to); const res = this.move.done; this.move = null; res(); }
        else { this.holder.position.addScaledVector(d.normalize(), Math.min(dist, WALK_SPEED * dt)); this.wantYaw = yawOf(d); }
      }
      if (this.timer) { this.timer.t -= dt; if (this.timer.t <= 0) { const fn = this.timer.fn; this.timer = null; fn(); } }
      let dy = this.wantYaw - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      this.yaw += dy * Math.min(1, dt * 7);
      this.holder.rotation.y = this.yaw;
      if (this.talkT > 0) this.talkT -= dt;
      this.chibi.pose.walking = !!this.move || this.pathWalking;
      this.chibi.pose.talking = this.talkT > 0;
      this.chibi.update(dt);
    }
    headPt(): THREE.Vector3 | null { return this.holder.visible ? this.chibi.headTop() : null; }
    footPt(): THREE.Vector3 | null { return this.holder.visible ? this.holder.position.clone().add(new THREE.Vector3(0,0.02,0)) : null; }
    remove() { scene.remove(this.holder); this.chibi.dispose(); }
  }

  let me: Person | null = null;
  let co: Person | null = null;
  const personFor = (prev: Person | null, a: AvatarId | null, colors?: LookColors) => {
    if (prev && a && prev.key === lookKey(a, colors)) return prev;
    const p0 = prev?.holder.position.clone(), y0 = prev?.yaw, shown = prev?.shown ?? true;
    prev?.remove();
    if (!a || !avatarOf(a)) return null;
    const p = new Person(a, colors);
    if (p0) p.place(p0, y0 ?? 0);
    p.show(shown);
    return p;
  };

  // ---- 카메라(세로 폰은 더 물러난다 · 아래 카드 위로 사람이 보이게) ----
  type CamMode = "door" | "start" | "follow" | "dest";
  let camMode: CamMode = "door";
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const smT = T0.clone();
  let walkS = 0;
  const TAN = Math.tan(THREE.MathUtils.degToRad(16));
  const fit = (hw: number, hh: number) => Math.max(hh / TAN, hw / (TAN * Math.max(0.3, cam.aspect)));
  const from = (look: THREE.Vector3, dir: THREE.Vector3, d: number): [THREE.Vector3, THREE.Vector3] => [look.clone().addScaledVector(dir.normalize(), d), look];
  /** 아래 카드가 화면 아래를 덮으니 보는 대상을 화면 위쪽(ndc lift)에 둔다 */
  const lifted = (look: THREE.Vector3, dir: THREE.Vector3, d: number, lift: number): [THREE.Vector3, THREE.Vector3] => {
    const [p, l] = from(look, dir, d);
    const fwd = l.clone().sub(p).normalize(), right = fwd.clone().cross(UP).normalize(), up = right.clone().cross(fwd).normalize();
    const shift = up.multiplyScalar(-lift * d * TAN);
    return [p.add(shift), l.clone().add(shift)];
  };
  const desired = (): [THREE.Vector3, THREE.Vector3] => {
    const tall = cam.aspect < 0.8; // 세로 폰 — 아래 카드가 화면을 더 많이 덮는다
    if (camMode === "door") return lifted(DOOR.clone().add(new THREE.Vector3(-0.5, 1.0, 0)), new THREE.Vector3(0, 0.2, 1), fit(1.7, 2.1), tall ? 0.42 : 0.16);
    const side = cur().camSide ?? -1;
    if (camMode === "start") {
      const r = N0.clone().multiplyScalar(side);
      return lifted(START.clone().addScaledVector(UP, 0.6).addScaledVector(T0, 0.6).addScaledVector(N0, 0.4), r.multiplyScalar(0.85).addScaledVector(T0, 0.4).addScaledVector(UP, 0.62), fit(1.7, 2.4), tall ? 0.34 : 0.16);
    }
    if (camMode === "dest") {
      const d = cur().dest, side = leftOf(d.face).negate();
      return lifted(d.seat.clone().addScaledVector(UP, d.floor ? 0.3 : 0.45).addScaledVector(d.face, 0.2), d.face.clone().multiplyScalar(d.cam[0]).addScaledVector(side, d.cam[1]).addScaledVector(UP, d.cam[2]), fit(1.25, 1.5), 0.12);
    }
    const a = me?.holder.position ?? START, b = co?.holder.position ?? a;
    const target = a.clone().add(b).multiplyScalar(0.5);
    const r = leftOf(smT).multiplyScalar(side);
    return lifted(target.clone().addScaledVector(smT, 0.8).addScaledVector(UP, 0.6), r.multiplyScalar(0.9).addScaledVector(smT, 0.45).addScaledVector(UP, 0.5), fit(1.6, 2.5), -0.08);
  };
  const applyPreset = (id: BackgroundId | "door") => {
    const dream = id === "door";
    const p = PRESETS[dream ? "forest" : id];
    skyU.top.value.set(p.sky[0]); skyU.mid.value.set(p.sky[1]); skyU.bottom.value.set(p.sky[2]);
    sky.visible = !dream; disc.visible = !dream; clouds.visible = !dream && p.clouds; stars.visible = !dream && p.stars; mountains.visible = !dream;
    const fc = dream ? DREAM : new THREE.Color(p.fog);
    fog.color.copy(fc); (scene.background as THREE.Color).copy(fc);
    fog.near = dream ? 7 : p.fogNear; fog.far = dream ? 24 : p.fogFar;
    const hp = dream ? PRESETS.forest.hemi : p.hemi;
    hemi.color.set(hp[0]); hemi.groundColor.set(hp[1]); hemi.intensity = hp[2];
    sun.color.set(dream ? 0xfff0d6 : p.sun[0]); sun.intensity = dream ? 2.1 : p.sun[1];
    sunOff.set(...(dream ? PRESETS.forest.sunOff : p.sunOff));
    discMat.color.set(p.disc); disc.scale.setScalar(p.discSize);
    motes.mat.color.set(p.motes); motes.mat.size = p.moteSize;
    renderer.toneMappingExposure = p.exposure;
    for (const k of Object.keys(worlds) as BackgroundId[]) worlds[k]!.group.visible = !dream && k === id;
  };
  const setCam = (mode: CamMode) => { camMode = mode; };
  const snapCam = () => { const [p, l] = desired(); camPos.copy(p); camLook.copy(l); };

  // ---- 장면 진행 ----
  let walking: null | { done: () => void; onNear: () => void; near: boolean; m: [number, number]; c: [number, number] } = null;
  let doorAnim: null | { t: number; done: () => void } = null;
  const relTo = (p: THREE.Vector3): [number, number] => { const d = p.clone().sub(START); return [d.dot(N0), d.dot(T0)]; };
  const treeK = new Map<World, number[]>();
  const updateTrees = (dt: number, w: World) => {
    const o = w.occ; if (!o) return;
    let ks = treeK.get(w); if (!ks) { ks = o.spots.map(() => 1); treeK.set(w, ks); }
    const ax = camPos.x, az = camPos.z, dx = camLook.x - ax, dz = camLook.z - az, len2 = dx * dx + dz * dz || 1;
    let dirty = false;
    for (let i = 0; i < o.spots.length; i++) {
      const [x, z, s] = o.spots[i];
      const t = ((x - ax) * dx + (z - az) * dz) / len2, d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
      const want = t > -0.2 && t < 0.9 && d < 1.3 * s + 0.7 ? 0 : 1, k = ks[i] + (want - ks[i]) * Math.min(1, dt * 6);
      if (Math.abs(k - ks[i]) > 0.002) { ks[i] = k; o.set(i, k); dirty = true; }
    }
    if (dirty) for (const m of o.meshes) m.instanceMatrix.needsUpdate = true;
  };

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
    const dt = Math.min(0.05, clock.getDelta()) * timeScale;
    time.value += dt;
    if (walking && me && co) {
      walkS = Math.min(L, walkS + WALK_SPEED * dt);
      const b = smooth(Math.min(1, walkS / 2.5));
      const t = tanAt(walkS), n = leftOf(t);
      const step = (p: Person, fromRel: [number, number], lat: number) => {
        const la = fromRel[0] + (lat - fromRel[0]) * b, lo = fromRel[1] * (1 - b);
        p.holder.position.copy(pathAt(Math.min(L, walkS + lo))).addScaledVector(n, la);
        p.wantYaw = yawOf(t);
      };
      step(me, walking.m, -SIDE_OFFSET); step(co, walking.c, SIDE_OFFSET);
      if (!walking.near && L - walkS < NEAR_DIST) { walking.near = true; walking.onNear(); }
      if (walkS >= L) { const w = walking; walking = null; me.pathWalking = false; co.pathWalking = false; w.done(); }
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
    sky.position.copy(camPos); stars.position.copy(camPos);
    disc.position.copy(camPos).addScaledVector(sunOff.clone().normalize(), 250); disc.lookAt(camPos);
    sun.target.position.copy(camLook); sun.position.copy(camLook).add(sunOff);
    clouds.rotation.y += dt * 0.004;
    if (camMode !== "door") { const w = cur(); w.update(dt, time.value); updateTrees(dt, w); }
    const night = worldId === "campfire";
    for (let i = 0; i < motes.n; i++) {
      const s = motes.seed[i], tt = time.value * 0.25 + s;
      motes.pos[i * 3] = camLook.x + Math.sin(s * 1.7) * 6 + Math.sin(tt) * 0.6;
      motes.pos[i * 3 + 1] = 0.4 + ((s * 0.37 + time.value * 0.08) % (night ? 2.0 : 2.6));
      motes.pos[i * 3 + 2] = camLook.z + Math.cos(s * 2.3) * 6 + Math.cos(tt * 0.8) * 0.6;
    }
    motes.g.attributes.position.needsUpdate = true;
    motes.p.visible = camMode !== "door";
    renderer.render(scene, cam);
    onFrame({ me: project(me?.headPt() ?? null), counselor: project(co?.headPt() ?? null),
      meFoot: opts.illustrated ? project(me?.footPt() ?? null) : null,
      counselorFoot: opts.illustrated ? project(co?.footPt() ?? null) : null });
  };

  const stage: WalkStage = {
    setMe(a, colors) { me = personFor(me, a, colors); },
    setCounselor(a) { co = personFor(co, a); co?.show(false); },
    toDoor() {
      walking = null; doorAnim = null; walkS = 0; smT.copy(T0);
      doorHinge.rotation.y = 0; doorLight.opacity = 0;
      me?.show(true); me?.place(DOOR.clone().add(new THREE.Vector3(-1.38, 0, 0.55)), 0.18);
      co?.place(START.clone(), 0); co?.show(false); // 걷던 중 나가도 움직임·타이머를 멈춘다
      applyPreset("door"); setCam("door"); snapCam();
    },
    openDoor() { return new Promise((res) => { doorAnim = { t: 0, done: res }; }); },
    toStart(world = "forest") {
      worldId = world; worldOf(world);
      walkS = 0; smT.copy(T0);
      me?.place(START.clone().addScaledVector(N0, -0.3), yawOf(T0));
      co?.show(false);
      applyPreset(world); setCam("start"); snapCam();
    },
    world: () => worldId,
    quickConsult() {
      if (!co || !me) return;
      walking = null;
      const d = cur().dest;
      const side = leftOf(d.face), yaw = yawOf(d.face);
      const front = d.seat.clone().addScaledVector(d.face, d.floor ? 0.05 : 0.2);
      me.place(front.clone().addScaledVector(side, -0.36), yaw);
      co.place(front.clone().addScaledVector(side, 0.36), yaw);
      me.chibi.pose.seated = true; co.chibi.pose.seated = true;
      me.chibi.pose.floor = d.floor; co.chibi.pose.floor = d.floor;
      me.chibi.pose.walking = false; co.chibi.pose.walking = false;
      me.show(true); co.show(true);
      setCam("dest"); snapCam();
    },
    async meet() {
      if (!co || !me) return;
      co.place(pathAt(8).addScaledVector(leftOf(tanAt(8)), 0.35), yawOf(tanAt(8).negate()));
      co.show(true);
      await co.goTo(START.clone().addScaledVector(T0, 0.75).addScaledVector(N0, 0.7));
      const toMe = me.holder.position.clone().sub(co.holder.position);
      me.wantYaw = yawOf(toMe.clone().negate());
      await co.turnTo(yawOf(toMe));
      co.chibi.wave();
    },
    walk(onNear) {
      return new Promise((res) => {
        if (!me || !co) { res(); return; }
        walkS = 0; setCam("follow");
        walking = { done: res, onNear, near: false, m: relTo(me.holder.position), c: relTo(co.holder.position) };
        me.pathWalking = true; co.pathWalking = true;
      });
    },
    async sit() {
      if (!me || !co) return;
      setCam("dest");
      const d = cur().dest, side = leftOf(d.face), yaw = yawOf(d.face);
      const front = d.seat.clone().addScaledVector(d.face, d.floor ? 0.05 : 0.2);
      await Promise.all([me.goTo(front.clone().addScaledVector(side, -0.36)), co.goTo(front.clone().addScaledVector(side, 0.36))]);
      await Promise.all([me.turnTo(yaw), co.turnTo(yaw)]);
      await Promise.all([me.sit(d.floor), co.sit(d.floor)]);
    },
    async standUp() {
      if (!me || !co) return;
      await Promise.all([me.standUp(), co.standUp()]);
    },
    talk(ms) { if (co) co.talkT = ms / 1000; },
    nod(who) { (who === "me" ? me : co)?.chibi.nod(); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      me?.remove(); co?.remove();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
  applyPreset("door"); setCam("door");
  snapCam();
  frame();
  return stage;
}
