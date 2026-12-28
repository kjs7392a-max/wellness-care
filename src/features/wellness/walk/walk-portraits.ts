/**
 * 마음 산책에서 실제로 걷는 3D Chibi 모델의 선택용 초상.
 * 이전 채팅봇 사진(avatarSrc)을 쓰지 않고, 동일한 Three.js 모델을 1회 렌더하여 재사용한다.
 * 이 함수는 브라우저에서만 호출한다.
 */
import * as THREE from "three";
import { AVATARS, avatarOf, type AvatarId } from "../space-avatars";
import { Chibi } from "./walk-chibi";
import type { LookColors } from "./walk-flow";

const cached = new Map<string, Partial<Record<AvatarId, string>>>();

export function renderWalkPortraits(appearance: LookColors = { hair: null, top: null }): Partial<Record<AvatarId, string>> {
  const key = JSON.stringify([appearance.age ?? null, appearance.style ?? "default", appearance.hair ?? null, appearance.top ?? null]);
  const previous = cached.get(key);
  if (previous) return previous;
  const output: Partial<Record<AvatarId, string>> = {};
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(256, 256, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // 얼굴 선택용 전용 구도: 전신 촬영이 아닌 머리만 담는 정사각형 클로즈업.
    // Chibi 머리 중심은 y≈0.93, 반지름≈0.27. 정사영 높이 0.62로 고정해
    // 어깨/몸통/다리는 프레임 밖으로 완전히 제외한다.
    const camera = new THREE.OrthographicCamera(-0.31, 0.31, 0.31, -0.31, 0.1, 20);
    camera.position.set(0, 0.955, 2.3);
    camera.lookAt(0, 0.955, 0);
    camera.updateProjectionMatrix();
    for (const a of AVATARS) {
      const def = avatarOf(a.id);
      if (!def) continue;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(def.bg);
      scene.add(new THREE.AmbientLight(0xffffff, 2.1));
      const key = new THREE.DirectionalLight(0xffffff, 2.4);
      key.position.set(2, 4, 5);
      scene.add(key);
      const chibi = new Chibi(a.id, def, appearance);
      scene.add(chibi.root);
      chibi.update(0);
      renderer.render(scene, camera);
      output[a.id] = renderer.domElement.toDataURL("image/png");
      scene.remove(chibi.root);
      chibi.dispose();
    }
  } catch {
    // WebGL 사용 불가 환경: 선택 단추는 별도의 기본색·이름으로 유지한다.
  } finally {
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
  if (Object.keys(output).length) cached.set(key, output);
  return output;
}
