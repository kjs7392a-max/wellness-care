/**
 * 마음 산책 2.5D 시험용 인물: 기존 2D 원화에서 앞모습/걸음/앉음을 가져와
 * 원래 3D 배경 위에 세운다. 얼굴 선택은 avatarSvgSrc와 동일한 원화다.
 * 전체 앱에 적용하지 않으며 WalkProto의 pilot2D 옵션에서만 사용한다.
 */
import * as THREE from "three";
import { figureSrc, type AvatarId, type FigurePose } from "../space-avatars";

export class Walk2DCharacter {
  root = new THREE.Group();
  pose = { walking: false, seated: false, floor: false, talking: false };
  speed = 0.9;
  private textures: Record<FigurePose, THREE.Texture>;
  private material: THREE.SpriteMaterial;
  private sprite: THREE.Sprite;
  private lastPose: FigurePose = "stand";
  private elapsed = 0;
  private nodRemaining = 0;
  private waveRemaining = 0;

  constructor(public id: AvatarId) {
    const loader = new THREE.TextureLoader();
    const poses: FigurePose[] = ["stand", "walk", "sit", "pew"];
    this.textures = Object.fromEntries(poses.map(p => {
      const tex = loader.load(figureSrc(id, p, "front"));
      tex.colorSpace = THREE.SRGBColorSpace;
      return [p, tex];
    })) as Record<FigurePose, THREE.Texture>;
    this.material = new THREE.SpriteMaterial({
      map: this.textures.stand, transparent: true,
      depthWrite: false, alphaTest: 0.015, color: 0xffffff,
    });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.center.set(0.5, 0);
    this.sprite.scale.set(0.82, 1.23, 1);
    this.root.add(this.sprite);
  }

  nod() { this.nodRemaining = 0.7; }
  wave() { this.waveRemaining = 0.9; }

  update(dt: number) {
    this.elapsed += dt;
    this.nodRemaining = Math.max(0, this.nodRemaining - dt);
    this.waveRemaining = Math.max(0, this.waveRemaining - dt);
    const next: FigurePose = this.pose.seated
      ? (this.pose.floor ? "sit" : "pew") : this.pose.walking ? "walk" : "stand";
    if (next !== this.lastPose) {
      this.material.map = this.textures[next];
      this.material.needsUpdate = true;
      this.lastPose = next;
    }
    const walking = this.pose.walking && !this.pose.seated;
    // 부자연스러운 3D 관절 회전은 사용하지 않는다. 스프라이트 내부의 SVG 보행 주기와
    // 약한 체중 이동만 적용하고 말하는 동안에는 고개를 자연스럽게 살짝 기울인다.
    const step = walking ? Math.sin(this.elapsed * 7) * 0.014 : 0;
    const breath = Math.sin(this.elapsed * 1.8) * 0.004;
    this.sprite.position.y = Math.abs(step) + breath;
    this.sprite.scale.set(0.82, this.pose.seated ? 1.04 : 1.23, 1);
    this.material.rotation =
      (this.nodRemaining > 0 ? Math.sin((0.7 - this.nodRemaining) * 8) * 0.025 : 0) +
      (this.pose.talking ? Math.sin(this.elapsed * 2.2) * 0.006 : 0) +
      (this.waveRemaining > 0 ? Math.sin(this.elapsed * 5) * 0.022 : 0);
  }
  headTop(out = new THREE.Vector3()) {
    this.root.updateWorldMatrix(true, false);
    return this.root.localToWorld(out.set(0, this.pose.seated ? 1.02 : 1.22, 0));
  }
  dispose() {
    this.root.removeFromParent();
    Object.values(this.textures).forEach(t => t.dispose());
    this.material.dispose();
  }
}
