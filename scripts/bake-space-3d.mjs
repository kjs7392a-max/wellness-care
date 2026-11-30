/**
 * 마음 쉼터 3D 캐릭터 만들기(2026-11-30) — 시험 화면(tmp/3d-test)의 결과물을 앱이 쓰는 꼴로 굽는다.
 *   1) 모델 압축: 텍스처 1024 webp + 모양 meshopt → public/wellness/space/3d/{id}.glb (한 사람 약 1.3MB)
 *   2) 동작 굽기: Mixamo 동작(FBX)을 그 사람 뼈대에 옮겨(방향 맞추기 리타깃) JSON 으로 → public/wellness/space/3d/{id}.anim.json
 *      🚫 Mixamo 원본 FBX 는 앱에 싣지 않는다 — 이 사람 몸에 옮긴 결과만 싣는다.
 * 실행: node scripts/bake-space-3d.mjs   (원본 = tmp/3d-test/*.glb · tmp/3d-test/mixamo/*.fbx)
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { retargetMixamo } from "./space-3d-retarget.mjs";

const SRC = "tmp/3d-test", OUT = "public/wellness/space/3d";
const PEOPLE = [
  { id: "haneul", walk: "walk", opt: { headFwd: 14, spineFwd: 3 } },
  { id: "bada", walk: "walk-male", opt: { spineFwd: 4 } },
  { id: "saebyeok", walk: "walk", opt: { headFwd: 14, spineFwd: 3 } },
  { id: "sol", walk: "walk", opt: { headFwd: 14, spineFwd: 3 } },
  { id: "noeul", walk: "walk-male", opt: { spineFwd: 4 } },
  { id: "baram", walk: "walk-male", opt: { spineFwd: 4 } },
];
mkdirSync(OUT, { recursive: true });
const tmp = "tmp/bake"; mkdirSync(tmp, { recursive: true });
const cli = (...a) => execFileSync("npx", ["-y", "@gltf-transform/cli", ...a], { stdio: "pipe" });

/** GLB 에서 그림(텍스처)을 걷어낸다 — Node 엔 그림 읽는 기능이 없고, 뼈대만 있으면 된다 */
function bonesOnly(buf) {
  const len = buf.readUInt32LE(12);
  const j = JSON.parse(buf.subarray(20, 20 + len).toString());
  delete j.images; delete j.textures; delete j.samplers;
  for (const m of j.materials ?? []) { const p = m.pbrMetallicRoughness ?? {}; delete p.baseColorTexture; delete p.metallicRoughnessTexture; delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; }
  let js = Buffer.from(JSON.stringify(j)); const pad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(pad, 0x20)]);
  const binStart = 20 + len, bin = buf.subarray(binStart);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + bin.length, 8);
  head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const out = Buffer.concat([head, js, bin]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const fbx = {};
for (const n of ["walk", "walk-male", "sitdown", "seat", "standup"]) fbx[n] = () => new FBXLoader().parse(ab(readFileSync(`${SRC}/mixamo/${n}.fbx`)), "");

for (const p of PEOPLE) {
  // 1) 압축
  cli("resize", `${SRC}/${p.id}.glb`, `${tmp}/${p.id}-r.glb`, "--width", "1024", "--height", "1024");
  cli("webp", `${tmp}/${p.id}-r.glb`, `${tmp}/${p.id}-w.glb`, "--quality", "82");
  cli("meshopt", `${tmp}/${p.id}-w.glb`, `${OUT}/${p.id}.glb`, "--level", "medium");
  // 2) 동작 — 원본(압축 전) 뼈대에 옮긴다(압축은 뼈 자세를 안 바꾼다)
  const gltf = await new GLTFLoader().parseAsync(bonesOnly(readFileSync(`${SRC}/${p.id}.glb`)), "");
  const model = gltf.scene;
  const clips = {
    walk: retargetMixamo(fbx[p.walk](), model, { inPlace: true, ...p.opt }, "walk"),
    sitdown: retargetMixamo(fbx.sitdown(), model, {}, "sitdown"),
    seat: retargetMixamo(fbx.seat(), model, {}, "seat"),
    standup: retargetMixamo(fbx.standup(), model, {}, "standup"),
  };
  const json = { v: 1, walk: clips.walk.userData, clips: Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, THREE.AnimationClip.toJSON(c)])) };
  // 소수점 4자리로 — 크기를 줄인다(뼈 회전 0.0001 은 눈에 안 보인다)
  writeFileSync(`${OUT}/${p.id}.anim.json`, JSON.stringify(json, (_k, v) => (typeof v === "number" ? +v.toFixed(4) : v)));
  console.log(p.id, "glb", (statSync(`${OUT}/${p.id}.glb`).size / 1e6).toFixed(2), "MB · anim", (statSync(`${OUT}/${p.id}.anim.json`).size / 1e3).toFixed(0), "KB");
}
