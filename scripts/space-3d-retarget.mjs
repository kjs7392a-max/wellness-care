import * as THREE from "three";
// 시험 화면 tmp/3d-test/mixamo-retarget.js 와 같은 계산(2026-11-30 앱용으로 옮김) — 굽기 스크립트에서만 쓴다(앱엔 결과 JSON 만).
/**
 * Mixamo FBX(스킨 없이 받은 뼈대 동작) → Tripo 「Mixamo 뼈대」 모델로 옮긴다.
 * 뼈 이름은 같지만 기본 자세가 다르다(Mixamo = T자, Tripo = 그림 그대로의 A자) → 회전값을 그대로 옮기면 몸이 틀어진다.
 * 그래서 프레임마다 「뼈가 가리키는 방향(부모→자식)」을 원본과 같게 맞춘다(방향 맞추기 리타깃).
 *   - 엉덩이: 원본의 회전 변화량(기본 자세 대비)을 그대로 · 높이는 두 엉덩이 높이 비율로.
 *   - 나머지: 부모부터 차례로, 그 뼈의 자식 방향이 원본 방향과 같아지는 최소 회전.
 *   - 손가락은 손 방향만 따르고 기본 자세 그대로.
 * inPlace = 걷기처럼 앞으로 나가는 동작을 제자리로(이동은 장면 코드가 한다).
 */
const CHAIN = [
  ["Hips", null], ["Spine", "Spine1"], ["Spine1", "Spine2"], ["Spine2", "Neck"], ["Neck", "Head"], ["Head", "HeadTop_End"],
  ["LeftShoulder", "LeftArm"], ["LeftArm", "LeftForeArm"], ["LeftForeArm", "LeftHand"], ["LeftHand", "LeftHandMiddle1"],
  ["RightShoulder", "RightArm"], ["RightArm", "RightForeArm"], ["RightForeArm", "RightHand"], ["RightHand", "RightHandMiddle1"],
  ["LeftUpLeg", "LeftLeg"], ["LeftLeg", "LeftFoot"], ["LeftFoot", "LeftToeBase"],
  ["RightUpLeg", "RightLeg"], ["RightLeg", "RightFoot"], ["RightFoot", "RightToeBase"],
];
const FPS = 30;
// 몸통·목·머리 = 「기본 자세 대비 회전 변화량」을 그대로(방향 맞추기를 쓰면 Tripo 머리 꼭대기 뼈가 앞쪽에 있어 고개가 들리고 가슴이 젖혀졌다 — 실측 화면)
// 팔·다리·어깨 = 방향 맞추기(Mixamo T자 ↔ Tripo A자 기본 자세 차이를 흡수)
const DELTA = new Set(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"]);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

// 동작마다 자세 보정(도) — 앞으로 숙이는 쪽이 +. 몸 옆축(기본 자세의 세계 x)을 중심으로 돌린다.
//   Female Walk 는 턱을 들고 가슴을 편 걸음(기본 자세보다 고개 13°·상체 2.6° 뒤 — 실측) → 조용히 걷는 쪽으로.
export function retargetMixamo(fbx, target, { inPlace = false, headFwd = 0, spineFwd = 0 } = {}, name = "clip") {
  const tilt = { Spine1: spineFwd, Neck: headFwd * 0.4, Head: headFwd * 0.6 };
  const src = fbx.animations[0];
  const S = (n) => fbx.getObjectByName("mixamorig" + n);
  const T = (n) => target.getObjectByName("mixamorig" + n);
  // 기본 자세 기록
  fbx.updateMatrixWorld(true); target.updateMatrixWorld(true);
  const restLocal = new Map(), restWorldT = new Map();
  target.traverse((o) => { if (o.isBone) restLocal.set(o, o.quaternion.clone()); });
  const sRestW = new Map(), tRestW = new Map();
  for (const b of DELTA) { sRestW.set(b, S(b).getWorldQuaternion(new THREE.Quaternion())); tRestW.set(b, T(b).getWorldQuaternion(new THREE.Quaternion())); }
  const tHipsRestPos = T("Hips").position.clone();
  const sHipsRestPos = S("Hips").position.clone();
  // 엉덩이 높이 비율(각자 세계 높이 기준 → 각자 로컬 단위로 환산)
  const sHipsH = S("Hips").getWorldPosition(new THREE.Vector3()).y - fbx.getWorldPosition(new THREE.Vector3()).y;
  const tHipsH = T("Hips").getWorldPosition(new THREE.Vector3()).y - target.getWorldPosition(new THREE.Vector3()).y;
  const sParentScale = S("Hips").parent.getWorldScale(new THREE.Vector3()).y;
  const tParentScale = T("Hips").parent.getWorldScale(new THREE.Vector3()).y;

  const mixer = new THREE.AnimationMixer(fbx);
  const act = mixer.clipAction(src); act.play();
  const n = Math.max(2, Math.round(src.duration * FPS) + 1);
  const times = new Float32Array(n);
  const qv = new Map(CHAIN.map(([b]) => [b, new Float32Array(n * 4)]));
  const pv = new Float32Array(n * 3);
  let x0 = 0, z0 = 0;

  for (let i = 0; i < n; i++) {
    const t = Math.min(src.duration, i / FPS); times[i] = t;
    act.time = t; mixer.update(0); fbx.updateMatrixWorld(true);
    // 바깥 뼈 기본 자세로 되돌리고 부모부터 맞춘다
    for (const [b] of CHAIN) T(b).quaternion.copy(restLocal.get(T(b)));
    for (const [b, child] of CHAIN) {
      const tb = T(b), sb = S(b);
      tb.parent.updateMatrixWorld(true);
      const parentW = tb.parent.getWorldQuaternion(_q3);
      if (DELTA.has(b)) {
        // 원본 회전 변화량(기본 자세 대비) × 우리 기본 자세
        const sW = sb.getWorldQuaternion(_q);
        const wantW = _q2.copy(sW).multiply(sRestW.get(b).clone().invert()).multiply(tRestW.get(b));
        if (tilt[b]) wantW.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(tilt[b])));
        tb.quaternion.copy(parentW.clone().invert().multiply(wantW));
      } else {
        tb.updateMatrixWorld(true);
        sb.getWorldPosition(_a); S(child).getWorldPosition(_b);
        const sDir = _b.sub(_a).normalize();
        tb.getWorldPosition(_c); T(child).getWorldPosition(_d);
        const tDir = _d.sub(_c).normalize();
        const delta = _q.setFromUnitVectors(tDir, sDir);
        const curW = tb.getWorldQuaternion(_q2);
        const wantW = delta.multiply(curW);
        tb.quaternion.copy(parentW.clone().invert().multiply(wantW));
      }
      tb.updateMatrixWorld(true);
      tb.quaternion.toArray(qv.get(b), i * 4);
    }
    // 엉덩이 위치: 원본 세계 이동량 → 우리 단위
    const sp = S("Hips").position;
    const k = (tHipsH / tParentScale) / (sHipsH / sParentScale);
    if (i === 0) { x0 = sp.x; z0 = sp.z; }
    pv[i * 3] = inPlace ? tHipsRestPos.x : tHipsRestPos.x + (sp.x - x0) * k;
    pv[i * 3 + 1] = tHipsRestPos.y + (sp.y - sHipsRestPos.y) * k;
    pv[i * 3 + 2] = inPlace ? tHipsRestPos.z : tHipsRestPos.z + (sp.z - z0) * k;
  }
  for (const [b] of CHAIN) T(b).quaternion.copy(restLocal.get(T(b)));
  // 걷는 속도용 보폭 — 제자리 동작이라 엉덩이는 안 움직인다. 한쪽 발이 엉덩이 기준 앞뒤로 움직인 폭(디딤 구간 ≈ 한 걸음 주기의 60%)으로 보폭을 잰다.
  act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true;
  let fMin = Infinity, fMax = -Infinity;
  for (let i = 0; i < n; i++) {
    act.time = Math.min(src.duration - 1e-4, i / FPS); mixer.update(0); fbx.updateMatrixWorld(true);
    S("LeftFoot").getWorldPosition(_a); S("Hips").getWorldPosition(_b);
    const z = _a.z - _b.z; fMin = Math.min(fMin, z); fMax = Math.max(fMax, z);
  }
  const travel = ((fMax - fMin) / 0.6) / sHipsH; // 한 주기(두 걸음)에 가는 거리 ÷ 엉덩이 높이
  const tracks = CHAIN.map(([b]) => new THREE.QuaternionKeyframeTrack(`mixamorig${b}.quaternion`, times, qv.get(b)));
  tracks.push(new THREE.VectorKeyframeTrack("mixamorigHips.position", times, pv));
  const out = new THREE.AnimationClip(name, src.duration, tracks);
  out.userData = { travelPerHipH: travel, hipsWorldH: tHipsH };
  return out;
}
