/**
 * 2.5D 시험판의 장면 좌표/동작 상태 어댑터.
 * 실제 그림은 WalkProto의 DOM SVG 이미지로 렌더한다.
 * SVG를 WebGL 텍스처로 적재하면 환경별로 빈 그림이 생길 수 있어 사용하지 않는다.
 */
import * as THREE from "three";
import type { AvatarId } from "../space-avatars";

export class Walk2DCharacter {
  root = new THREE.Group();
  pose = { walking:false, seated:false, floor:false, talking:false };
  speed = 0.9;
  constructor(public id:AvatarId) {}
  nod() {}
  wave() {}
  update(_dt:number) {}
  headTop(out = new THREE.Vector3()) {
    this.root.updateWorldMatrix(true, false);
    return this.root.localToWorld(out.set(0, this.pose.seated ? 1.03 : 1.24, 0));
  }
  dispose() { this.root.removeFromParent(); }
}
