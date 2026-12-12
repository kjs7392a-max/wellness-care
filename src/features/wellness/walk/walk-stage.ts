/**
 * 마음 산책 — three.js 장면(문 앞 · 숲길 · 벤치). 흐름·대사는 walk-flow.ts, 화면은 WalkProto.tsx, 캐릭터는 walk-chibi.ts.
 * 2026-12-12 사용자 "배경이 너무 2D 같아 — 최소한 3D 게임처럼, 캐릭터도 귀엽게" →
 *   언덕 지형 · 하늘·먼 산·구름 · 해 그림자 · 바람에 흔들리는 나무·풀·꽃 · 연못 · 떠다니는 빛 · 만화풍 명암(toon).
 *   🚫 외부 에셋 없음(작업 환경에서 못 받는다) — 전부 코드로 만든다.
 * 좌표: m · x 오른쪽 · z 화면 바깥(+) · 캐릭터는 +z 를 본다(yaw = atan2(dx, dz)).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { avatarOf, type AvatarId } from "../space-avatars";
import { Chibi, toon, toonGradient } from "./walk-chibi";
import { FOREST_PATH, NEAR_DIST, SIDE_OFFSET, WALK_SPEED, distToPolyline, lookKey, treeSpots, type LookColors } from "./walk-flow";

export interface ScreenPt { x: number; y: number }
export interface WalkHeads { me: ScreenPt | null; counselor: ScreenPt | null }
export interface WalkStage {
  /** 내 모습 — colors = 꾸미기 색(머리·윗옷) */
  setMe(a: AvatarId, colors?: LookColors): void;
  setCounselor(a: AvatarId | null): void;
  toDoor(): void;
  openDoor(): Promise<void>;
  toStart(): void;
  meet(): Promise<void>;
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

export function createWalkStage(canvas: HTMLCanvasElement, onFrame: (h: WalkHeads) => void, opts: { timeScale?: number } = {}): WalkStage {
  const timeScale = Math.min(8, Math.max(0.25, opts.timeScale ?? 1)); // 시험용 ?speed= (기본 1)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const HAZE = new THREE.Color(0xe6eedf), DREAM = new THREE.Color(0xf6f0e3);
  scene.background = HAZE.clone();
  const fog = new THREE.Fog(HAZE, 30, 120); scene.fog = fog;
  const cam = new THREE.PerspectiveCamera(32, 9 / 16, 0.1, 400);
  const time = { value: 0 };

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const tmat = (c: THREE.ColorRepresentation) => keep(toon(c));

  // ---- 빛·그림자 ----
  scene.add(new THREE.HemisphereLight(0xe2f0ff, 0x7e9466, 1.0));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const SUN_OFF = new THREE.Vector3(11, 19, 7);

  // ---- 하늘(그라데이션 돔) · 해 · 구름 · 먼 산 ----
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(300, 32, 16)), keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x76b3e6) }, mid: { value: new THREE.Color(0xc4e2f3) }, bottom: { value: HAZE.clone() } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(mid, top, smoothstep(0.05, 0.55, h)); c = mix(bottom, c, smoothstep(-0.02, 0.16, h)); gl_FragColor = vec4(c, 1.0); }",
  })));
  sky.renderOrder = -1; scene.add(sky);
  const sunDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(9, 32)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false, transparent: true, opacity: 0.9 })));
  scene.add(sunDisc);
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
  {
    const mg = keep(new THREE.ConeGeometry(1, 1, 7));
    const mats = [0x8fb29b, 0x9cb9a6, 0x84a693].map((c) => keep(new THREE.MeshLambertMaterial({ color: c, flatShading: true })));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = 120 + hash(i, 3) * 40, h = 22 + hash(i, 7) * 30;
      const m = new THREE.Mesh(mg, mats[i % 3]); m.scale.set(h * 1.4, h, h * 1.4); m.position.set(Math.cos(a) * r + 4, h / 2 - 2, Math.sin(a) * r - 20);
      scene.add(m);
    }
  }

  // ---- 숲길 곡선 ----
  const curve = new THREE.CatmullRomCurve3(FOREST_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const L = curve.getLength();
  const u = (s: number) => Math.min(1, Math.max(0, s / L));
  const pathAt = (s: number) => curve.getPointAt(u(s));
  const tanAt = (s: number) => { const t = curve.getTangentAt(u(s)); t.y = 0; return t.normalize(); };
  const T0 = tanAt(0), N0 = leftOf(T0), START = pathAt(0);
  const E = pathAt(L), TE = tanAt(L), NE = leftOf(TE);
  const BENCH = E.clone().addScaledVector(NE, 1.1);
  const SIT_YAW = yawOf(NE.clone().negate());
  const POND = E.clone().addScaledVector(NE, -3.4).addScaledVector(TE, 6.8);
  const CENTER = new THREE.Vector3(5, 0, -18);

  // ---- 땅(언덕 · 길·연못·문 둘레는 평평) ----
  const flatDist = (x: number, z: number) => Math.min(
    distToPolyline(FOREST_PATH, x, z),
    Math.hypot(x - POND.x, z - POND.z) - 3.4,
    Math.hypot(x - BENCH.x, z - BENCH.z) - 1.2,
    Math.hypot(x - DOOR.x, z - DOOR.z) - 5,
  );
  const heightAt = (x: number, z: number) => {
    const near = fbm(x * 0.07, z * 0.07) * 2.6 - 0.6;
    const far = fbm(x * 0.018 + 7, z * 0.018 + 3) * 16 * sstep(26, 75, Math.hypot(x - CENTER.x, z - CENTER.z));
    return (near + far) * sstep(1.8, 9, flatDist(x, z));
  };
  {
    const S = 230, N = 170, geo = keep(new THREE.PlaneGeometry(S, S, N, N));
    geo.rotateX(-Math.PI / 2); geo.translate(CENTER.x, 0, CENTER.z);
    const pos = geo.attributes.position as THREE.BufferAttribute, col: number[] = [];
    const g1 = new THREE.Color(0x77ad58), g2 = new THREE.Color(0xa9d070), g3 = new THREE.Color(0x5f9a4f), dirt = new THREE.Color(0xd9c294), sand = new THREE.Color(0xe7d9ab), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
      pos.setY(i, y);
      c.copy(g1).lerp(g2, fbm(x * 0.13, z * 0.13)).lerp(g3, Math.max(0, fbm(x * 0.05 + 9, z * 0.05) - 0.55) * 1.6);
      c.lerp(g2, Math.min(0.35, Math.max(0, y) * 0.03));
      const dp = distToPolyline(FOREST_PATH, x, z);
      c.lerp(dirt, 1 - sstep(1.0, 1.9, dp));
      const dpond = Math.hypot(x - POND.x, z - POND.z);
      c.lerp(sand, (1 - sstep(3.3, 4.4, dpond)) * 0.9);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, keep(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() })));
    ground.receiveShadow = true; scene.add(ground);
  }
  // 길(선명한 흙길 띠)
  {
    const Nn = 260, W = 0.82, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= Nn; i++) {
      const s = (i / Nn) * L, p = pathAt(s), n = leftOf(tanAt(s)), wob = 1 + (fbm(s * 0.6, 3) - 0.5) * 0.18;
      pos.push(p.x + n.x * W * wob, 0.02, p.z + n.z * W * wob, p.x - n.x * W * wob, 0.02, p.z - n.z * W * wob);
      if (i < Nn) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const path = new THREE.Mesh(g, tmat(0xdcc69a)); path.receiveShadow = true; scene.add(path);
  }

  // ---- 나무·덤불·풀·꽃·돌 ----
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
  };
  const gradColors = (geo: THREE.BufferGeometry, lo: number, hi: number, y0: number, y1: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute, a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(), out: number[] = [];
    for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, sstep(y0, y1, p.getY(i))); out.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(out, 3)); return geo;
  };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C3 = new THREE.Color();
  const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number | [number, number, number], rot = 0) => {
    Q.setFromAxisAngle(UP, rot); M4.compose(P3.set(x, y, z), Q, Array.isArray(s) ? S3.set(...s) : S3.set(s, s, s)); m.setMatrixAt(i, M4);
  };
  // 둥근 나무: 잎 덩어리 넷을 붙인 것 · 소나무: 원뿔 셋
  const blob = (r: number, x: number, y: number, z: number) => { const g = new THREE.IcosahedronGeometry(r, 1); g.translate(x, y, z); return g; };
  const roundGeo = keep(gradColors(mergeGeometries([blob(1, 0, 0, 0), blob(0.72, 0.62, -0.25, 0.2), blob(0.75, -0.58, -0.2, -0.12), blob(0.66, 0.08, 0.5, -0.25)])!, 0x4f8a45, 0x9fd26c, -0.9, 1.1));
  const cone = (r: number, h: number, y: number) => { const g = new THREE.ConeGeometry(r, h, 8); g.translate(0, y, 0); return g; };
  const pineGeo = keep(gradColors(mergeGeometries([cone(1.15, 1.5, 0), cone(0.9, 1.3, 0.75), cone(0.6, 1.1, 1.45)])!, 0x3e7350, 0x7fb873, -0.7, 2.0));
  const leafMat = windy(keep(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() })), time, 0.05, 0.9);
  const pineMat = windy(keep(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() })), time, 0.035, 0.7);
  const trunkGeo = keep(new THREE.CylinderGeometry(0.11, 0.19, 1.6, 7)); trunkGeo.translate(0, 0.8, 0);
  const spotsNear = treeSpots(FOREST_PATH, 120, 7, 13, 2.2, 1.9);
  const spotsFar = treeSpots(FOREST_PATH, 150, 11, 30, 9, 2.6);
  const spots = [...spotsNear, ...spotsFar];
  const isPine = (i: number) => hash(i, 1.3) < 0.3;
  const treeIdx: number[] = []; { let r = 0, p = 0; spots.forEach((_, i) => treeIdx.push(isPine(i) ? p++ : r++)); }
  const nPine = spots.filter((_, i) => isPine(i)).length, nRound = spots.length - nPine;
  const trunks = inst(trunkGeo, tmat(0x8a6a4c), spots.length);
  const rounds = inst(roundGeo, leafMat, nRound), pines = inst(pineGeo, pineMat, nPine);
  /** 나무 하나 놓기 — k = 크기 비율(가릴 때 줄어든다) */
  const setTree = (i: number, k: number) => {
    const [x, z, s0] = spots[i], y = heightAt(x, z), s = s0 * 1.15 * Math.max(0.001, k), rot = hash(i, 9) * 6.28;
    if (isPine(i)) { put(trunks, i, x, y, z, [s * 0.9, s * 0.8, s * 0.9], rot); put(pines, treeIdx[i], x, y + 1.15 * s, z, s * 1.05, rot); }
    else { put(trunks, i, x, y, z, s, rot); put(rounds, treeIdx[i], x, y + 2.05 * s, z, [s * 1.12, s * 1.02, s * 1.12], rot); }
  };
  spots.forEach((_, i) => {
    setTree(i, 1);
    if (isPine(i)) pines.setColorAt(treeIdx[i], C3.setHSL(0.36 + hash(i, 2) * 0.04, 0.35, 0.55 + hash(i, 5) * 0.12));
    else rounds.setColorAt(treeIdx[i], C3.setHSL(0.25 + hash(i, 2) * 0.08, 0.45, 0.62 + hash(i, 5) * 0.14));
  });
  // 덤불
  const bushGeo = keep(gradColors(mergeGeometries([blob(0.5, 0, 0, 0), blob(0.38, 0.4, -0.1, 0.1), blob(0.36, -0.38, -0.12, 0)])!, 0x4b8a46, 0x8cc865, -0.4, 0.5));
  const bushSpots = treeSpots(FOREST_PATH, 70, 21, 9, 1.5, 1.2);
  const bushes = inst(bushGeo, windy(keep(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() })), time, 0.03, 0.4), bushSpots.length);
  bushSpots.forEach(([x, z, s], i) => put(bushes, i, x, heightAt(x, z) + 0.3 * s, z, s * 0.9, hash(i, 4) * 6.28));
  // 풀(잎 셋 · 바람)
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
  const grassSpots: [number, number][] = [];
  for (let i = 0; grassSpots.length < 2600 && i < 20000; i++) {
    const x = CENTER.x + (hash(i, 31) - 0.5) * 44, z = CENTER.z + (hash(i, 37) - 0.5) * 62, d = distToPolyline(FOREST_PATH, x, z);
    if (d > 1.05 && d < 11 && hash(i, 41) < 1.1 - d / 11) grassSpots.push([x, z]);
  }
  const grass = inst(bladeGeo, grassMat, grassSpots.length, false);
  grassSpots.forEach(([x, z], i) => put(grass, i, x, heightAt(x, z), z, 0.65 + hash(i, 5) * 0.5, hash(i, 6) * 6.28));
  // 꽃(줄기 + 꽃송이 · 색은 여럿)
  const flowerSpots: [number, number][] = [];
  for (let i = 0; flowerSpots.length < 520 && i < 20000; i++) {
    const x = CENTER.x + (hash(i, 51) - 0.5) * 40, z = CENTER.z + (hash(i, 57) - 0.5) * 60, d = distToPolyline(FOREST_PATH, x, z);
    if (d > 1.1 && d < 6.5 && fbm(x * 0.35, z * 0.35) > 0.5) flowerSpots.push([x, z]);
  }
  const stemGeo = keep(new THREE.CylinderGeometry(0.008, 0.01, 0.2, 4)); stemGeo.translate(0, 0.1, 0);
  const headGeo = keep(new THREE.IcosahedronGeometry(0.045, 0)); headGeo.scale(1, 0.6, 1); headGeo.translate(0, 0.21, 0);
  const stems = inst(stemGeo, windy(keep(new THREE.MeshLambertMaterial({ color: 0x5d9a4a })), time, 0.12, 0), flowerSpots.length, false);
  const heads = inst(headGeo, windy(keep(toon(0xffffff)), time, 0.12, 0), flowerSpots.length, false);
  const PETALS = [0xffffff, 0xffb3c7, 0xffe07a, 0xc9b6ff, 0xff9d7a, 0xffffff];
  flowerSpots.forEach(([x, z], i) => {
    const y = heightAt(x, z), s = 0.9 + hash(i, 8) * 0.6;
    put(stems, i, x, y, z, s); put(heads, i, x, y, z, s); heads.setColorAt(i, C3.set(PETALS[Math.floor(hash(i, 9) * PETALS.length)]));
  });
  // 돌 · 길가 돌
  const rockGeo = keep(new THREE.DodecahedronGeometry(0.45, 0));
  const rockSpots = treeSpots(FOREST_PATH, 34, 61, 14, 1.6, 2);
  const edgeN = Math.floor(L / 1.3);
  const rocks = inst(rockGeo, tmat(0xa9a59b), rockSpots.length + edgeN);
  rockSpots.forEach(([x, z, s], i) => put(rocks, i, x, heightAt(x, z) + 0.05, z, [s * 0.9, s * 0.55, s * 0.8], hash(i, 3) * 6));
  for (let k = 0; k < edgeN; k++) {
    const s = (k + 0.5) * 1.3, p = pathAt(s), n = leftOf(tanAt(s)), side = k % 2 ? 1 : -1, r = 0.16 + hash(k, 77) * 0.1;
    put(rocks, rockSpots.length + k, p.x + n.x * side * 0.98, 0.03, p.z + n.z * side * 0.98, [r, r * 0.45, r * 0.9], hash(k, 4) * 6);
  }
  for (const m of [rounds, pines, trunks, bushes, grass, stems, heads, rocks]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  // 카메라와 사람 사이에 들어온 가까운 나무는 줄어든다(쿼터뷰에서 앞 나무가 사람을 가리지 않게)
  const treeK = spots.map(() => 1);
  const updateTrees = (dt: number, from: THREE.Vector3, to: THREE.Vector3) => {
    const ax = from.x, az = from.z, dx = to.x - ax, dz = to.z - az, len2 = dx * dx + dz * dz || 1;
    let dirty = false;
    for (let i = 0; i < spotsNear.length; i++) {
      const [x, z, s] = spots[i];
      const t = ((x - ax) * dx + (z - az) * dz) / len2, d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
      const want = t > -0.2 && t < 0.9 && d < 1.3 * s + 0.7 ? 0 : 1, k = treeK[i] + (want - treeK[i]) * Math.min(1, dt * 6);
      if (Math.abs(k - treeK[i]) > 0.002) { treeK[i] = k; setTree(i, k); dirty = true; }
    }
    if (dirty) for (const m of [trunks, rounds, pines]) m.instanceMatrix.needsUpdate = true;
  };

  // ---- 갈림길 표지판 ----
  const label = (text: string, w = 256, h = 64, bg = "#f2e4c4", fg = "#5a4330") => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg;
    g.font = `700 ${Math.round(h * 0.46)}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2 + 2);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const wood = tmat(0xa47a52), woodDark = tmat(0x7d5a3c);
  {
    const sign = new THREE.Group();
    sign.position.copy(START).addScaledVector(N0, 2.3).addScaledVector(T0, 0.4);
    const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.075, 2.0, 8)), woodDark); post.position.y = 1.0; post.castShadow = true; sign.add(post);
    const boardGeo = keep(new THREE.BoxGeometry(0.9, 0.22, 0.05));
    ["숲길", "바닷가", "꽃밭 언덕", "밤 모닥불"].forEach((t, i) => {
      const face = keep(new THREE.MeshToonMaterial({ map: label(t), gradientMap: toonGradient() }));
      const b = new THREE.Mesh(boardGeo, [wood, wood, wood, wood, face, face]); b.castShadow = true;
      b.position.set(i % 2 ? -0.38 : 0.38, 1.75 - i * 0.27, 0); b.rotation.y = (i % 2 ? -1 : 1) * 0.3;
      sign.add(b);
    });
    sign.rotation.y = yawOf(T0) + 0.5;
    scene.add(sign);
  }

  // ---- 벤치 · 연못 ----
  {
    const bench = new THREE.Group(); bench.position.copy(BENCH); bench.rotation.y = SIT_YAW;
    const plank = keep(new THREE.BoxGeometry(1.5, 0.035, 0.11));
    for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(plank, wood); p.position.set(0, 0.2, -0.12 + k * 0.12); p.castShadow = true; p.receiveShadow = true; bench.add(p); }
    for (let k = 0; k < 2; k++) { const p = new THREE.Mesh(plank, wood); p.position.set(0, 0.36 + k * 0.13, -0.2); p.rotation.x = -0.12; p.castShadow = true; bench.add(p); }
    const legGeo = keep(new THREE.BoxGeometry(0.06, 0.2, 0.32)), postGeo = keep(new THREE.BoxGeometry(0.05, 0.36, 0.05));
    for (const x of [-0.65, 0.65]) {
      const l = new THREE.Mesh(legGeo, woodDark); l.position.set(x, 0.1, -0.02); l.castShadow = true; bench.add(l);
      const b = new THREE.Mesh(postGeo, woodDark); b.position.set(x, 0.38, -0.21); bench.add(b);
    }
    scene.add(bench);
    const water = new THREE.Mesh(keep(new THREE.CircleGeometry(3.2, 40)), keep(new THREE.MeshStandardMaterial({ color: 0x6fbad3, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.92 })));
    water.rotation.x = -Math.PI / 2; water.position.copy(POND).setY(0.03); water.receiveShadow = true; scene.add(water);
    const padGeo = keep(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 10, 1, false, 0.4, Math.PI * 1.8)), padMat = tmat(0x6fae5a);
    for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(padGeo, padMat); const a = k * 1.1, r = 1 + (k % 3) * 0.6; p.position.set(POND.x + Math.cos(a) * r, 0.045, POND.z + Math.sin(a) * r); p.rotation.y = a; scene.add(p); }
    const reedGeo = keep(new THREE.ConeGeometry(0.04, 0.9, 5)); reedGeo.translate(0, 0.45, 0);
    const reeds = inst(reedGeo, windy(keep(toon(0x7da35c)), time, 0.08, 0), 22);
    for (let k = 0; k < 22; k++) { const a = (k / 22) * Math.PI * 2 + hash(k, 2), r = 3.25 + hash(k, 3) * 0.4; put(reeds, k, POND.x + Math.cos(a) * r, 0, POND.z + Math.sin(a) * r, 0.8 + hash(k, 4) * 0.6); }
    reeds.instanceMatrix.needsUpdate = true;
  }

  // ---- 떠다니는 빛 ----
  const motes = (() => {
    const n = 70, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = hash(i, 99) * 100;
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const c = document.createElement("canvas"); c.width = c.height = 32; const cg = c.getContext("2d")!;
    const r = cg.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "rgba(255,250,215,1)"); r.addColorStop(1, "rgba(255,250,215,0)"); cg.fillStyle = r; cg.fillRect(0, 0, 32, 32);
    const p = new THREE.Points(g, keep(new THREE.PointsMaterial({ size: 0.12, map: keep(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    p.frustumCulled = false; scene.add(p);
    return { n, pos, seed, g, p };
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
    const fl = inst(headGeo, keep(toon(0xffffff)), 60, false), fs = inst(stemGeo, keep(new THREE.MeshLambertMaterial({ color: 0x5d9a4a })), 60, false);
    for (let k = 0; k < 60; k++) {
      const a = hash(k, 5) * 6.28, r = 2.2 + hash(k, 6) * 1.7, x = DOOR.x + Math.cos(a) * r, z = DOOR.z + Math.sin(a) * r * 0.8;
      put(fl, k, x, 0, z, 1.2); put(fs, k, x, 0, z, 1.2); fl.setColorAt(k, C3.set(PETALS[k % PETALS.length]));
    }
    fl.instanceMatrix.needsUpdate = true; fs.instanceMatrix.needsUpdate = true; if (fl.instanceColor) fl.instanceColor.needsUpdate = true;
  }

  // ---- 사람(귀여운 캐릭터) ----
  class Person {
    holder = new THREE.Group();
    chibi: Chibi;
    yaw = 0; wantYaw = 0;
    move: { to: THREE.Vector3; done: () => void } | null = null;
    timer: { t: number; fn: () => void } | null = null;
    talkT = 0;
    pathWalking = false;
    shown = true;
    key: string;
    constructor(public avatar: AvatarId, colors?: LookColors) {
      this.key = lookKey(avatar, colors);
      this.chibi = new Chibi(avatar, avatarOf(avatar)!, { hair: colors?.hair, top: colors?.top });
      this.chibi.speed = WALK_SPEED;
      this.holder.add(this.chibi.root); scene.add(this.holder);
    }
    show(v: boolean) { this.shown = v; this.holder.visible = v; }
    place(p: THREE.Vector3, yaw: number) { this.holder.position.copy(p); this.yaw = this.wantYaw = yaw; this.move = null; this.timer = null; this.pathWalking = false; this.chibi.pose.seated = false; }
    goTo(p: THREE.Vector3): Promise<void> { return new Promise((done) => { this.move = { to: p.clone(), done }; }); }
    after(t: number, fn: () => void) { this.timer = { t, fn }; }
    turnTo(yaw: number): Promise<void> { this.wantYaw = yaw; return new Promise((done) => this.after(0.45, done)); }
    sit(): Promise<void> { this.chibi.pose.seated = true; return new Promise((done) => this.after(0.9, done)); }
    standUp(): Promise<void> { this.chibi.pose.seated = false; return new Promise((done) => this.after(0.7, done)); }
    update(dt: number) {
      if (this.move) {
        const d = this.move.to.clone().sub(this.holder.position); d.y = 0;
        const dist = d.length();
        if (dist < 0.03) { this.holder.position.copy(this.move.to); const done = this.move.done; this.move = null; done(); }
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
  type CamMode = "door" | "start" | "follow" | "bench";
  let camMode: CamMode = "door";
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const smT = T0.clone();
  let walkS = 0;
  const TAN = Math.tan(THREE.MathUtils.degToRad(16));
  const fit = (hw: number, hh: number) => Math.max(hh / TAN, hw / (TAN * Math.max(0.3, cam.aspect)));
  const from = (look: THREE.Vector3, dir: THREE.Vector3, d: number): [THREE.Vector3, THREE.Vector3] => [look.clone().addScaledVector(dir.normalize(), d), look];
  /**
   * 아래 카드가 화면 아래를 덮으니 보는 대상을 화면 위쪽(ndc 위로 lift)에 둔다 — 카메라와 보는 점을 화면 아래 방향으로 함께 민다.
   */
  const lifted = (look: THREE.Vector3, dir: THREE.Vector3, d: number, lift: number): [THREE.Vector3, THREE.Vector3] => {
    const [p, l] = from(look, dir, d);
    const fwd = l.clone().sub(p).normalize(), right = fwd.clone().cross(UP).normalize(), up = right.clone().cross(fwd).normalize();
    const shift = up.multiplyScalar(-lift * d * TAN);
    return [p.add(shift), l.clone().add(shift)];
  };
  const desired = (): [THREE.Vector3, THREE.Vector3] => {
    const tall = cam.aspect < 0.8; // 세로 폰 — 아래 카드가 화면을 더 많이 덮는다
    if (camMode === "door") return lifted(DOOR.clone().add(new THREE.Vector3(-0.5, 1.0, 0)), new THREE.Vector3(0, 0.2, 1), fit(1.7, 2.1), tall ? 0.42 : 0.16);
    if (camMode === "start") {
      const r = N0.clone().negate();
      return lifted(START.clone().addScaledVector(UP, 0.6).addScaledVector(T0, 0.6).addScaledVector(N0, 0.4), r.multiplyScalar(0.85).addScaledVector(T0, 0.4).addScaledVector(UP, 0.62), fit(1.7, 2.4), tall ? 0.34 : 0.16);
    }
    if (camMode === "bench") return lifted(BENCH.clone().addScaledVector(UP, 0.45).addScaledVector(NE, -0.2), NE.clone().negate().addScaledVector(TE, 0.32).addScaledVector(UP, 0.42), fit(1.25, 1.5), 0.12);
    const a = me?.holder.position ?? START, b = co?.holder.position ?? a;
    const target = a.clone().add(b).multiplyScalar(0.5);
    const r = leftOf(smT).negate();
    return lifted(target.clone().addScaledVector(smT, 0.8).addScaledVector(UP, 0.6), r.multiplyScalar(0.9).addScaledVector(smT, 0.45).addScaledVector(UP, 0.5), fit(1.6, 2.5), -0.08);
  };
  const setLook = (mode: CamMode) => {
    camMode = mode;
    const dream = mode === "door";
    sky.visible = !dream; sunDisc.visible = !dream; clouds.visible = !dream;
    fog.color.copy(dream ? DREAM : HAZE); (scene.background as THREE.Color).copy(dream ? DREAM : HAZE);
    fog.near = dream ? 7 : 30; fog.far = dream ? 24 : 120;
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
  const SUN_DIR = SUN_OFF.clone().normalize();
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
    sky.position.copy(camPos);
    sunDisc.position.copy(camPos).addScaledVector(SUN_DIR, 250); sunDisc.lookAt(camPos);
    sun.target.position.copy(camLook); sun.position.copy(camLook).add(SUN_OFF);
    clouds.rotation.y += dt * 0.004;
    if (camMode !== "door") updateTrees(dt, camPos, camLook);
    for (let i = 0; i < motes.n; i++) {
      const s = motes.seed[i], tt = time.value * 0.25 + s;
      motes.pos[i * 3] = camLook.x + Math.sin(s * 1.7) * 6 + Math.sin(tt) * 0.6;
      motes.pos[i * 3 + 1] = 0.4 + ((s * 0.37 + time.value * 0.08) % 2.6);
      motes.pos[i * 3 + 2] = camLook.z + Math.cos(s * 2.3) * 6 + Math.cos(tt * 0.8) * 0.6;
    }
    motes.g.attributes.position.needsUpdate = true;
    motes.p.visible = camMode !== "door";
    renderer.render(scene, cam);
    onFrame({ me: project(me?.headPt() ?? null), counselor: project(co?.headPt() ?? null) });
  };

  const stage: WalkStage = {
    setMe(a, colors) { me = personFor(me, a, colors); },
    setCounselor(a) { co = personFor(co, a); co?.show(false); },
    toDoor() {
      walking = null; doorAnim = null; walkS = 0; smT.copy(T0);
      doorHinge.rotation.y = 0; doorLight.opacity = 0;
      me?.show(true); me?.place(DOOR.clone().add(new THREE.Vector3(-1.38, 0, 0.55)), 0.18);
      co?.place(START.clone(), 0); co?.show(false); // 걷던 중 나가도 움직임·타이머를 멈춘다
      setLook("door"); snapCam();
    },
    openDoor() { return new Promise((done) => { doorAnim = { t: 0, done }; }); },
    toStart() {
      walkS = 0; smT.copy(T0);
      me?.place(START.clone().addScaledVector(N0, -0.3), yawOf(T0));
      co?.show(false);
      setLook("start"); snapCam();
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
      return new Promise((done) => {
        if (!me || !co) { done(); return; }
        walkS = 0; setLook("follow");
        walking = { done, onNear, near: false, m: relTo(me.holder.position), c: relTo(co.holder.position) };
        me.pathWalking = true; co.pathWalking = true;
      });
    },
    async sit() {
      if (!me || !co) return;
      setLook("bench");
      const front = BENCH.clone().addScaledVector(NE, -0.2);
      await Promise.all([me.goTo(front.clone().addScaledVector(TE, 0.36)), co.goTo(front.clone().addScaledVector(TE, -0.36))]);
      await Promise.all([me.turnTo(SIT_YAW), co.turnTo(SIT_YAW)]);
      await Promise.all([me.sit(), co.sit()]);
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
  setLook("door");
  snapCam();
  frame();
  return stage;
}
