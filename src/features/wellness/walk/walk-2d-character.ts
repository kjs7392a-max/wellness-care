/**
 * 마음 산책의 부드러운 2D 인물. 산책 배경(Three.js)과 이동 경로는 유지하고
 * 인물만 일러스트 스프라이트로 표현한다. 부자연스러운 3D 관절 동작을 사용하지 않는다.
 */
import * as THREE from "three";
import { type AvatarDef, type AvatarId } from "../space-avatars";
import type { LookColors } from "./walk-flow";
import { walkIllustrationUrl } from "./walk-2d-art";

export class Walk2DCharacter {
  root = new THREE.Group();
  pose = { walking:false, seated:false, floor:false, talking:false };
  speed = 0.9;
  private sprite:THREE.Sprite;
  private material:THREE.SpriteMaterial;
  private texture:THREE.Texture;
  private time = 0;
  private nodUntil = 0;
  private waveUntil = 0;
  private seat = 0;

  constructor(public id:AvatarId, def:AvatarDef, appearance:LookColors={hair:null,top:null}) {
    this.texture = new THREE.TextureLoader().load(walkIllustrationUrl(id,appearance));
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({ map:this.texture, transparent:true, depthWrite:false, alphaTest:0.02 });
    this.sprite=new THREE.Sprite(this.material);
    this.sprite.scale.set(0.77,1.20,1);
    this.sprite.center.set(0.5,0);
    this.root.add(this.sprite);
  }
  nod() { this.nodUntil = 0.8; }
  wave() { this.waveUntil = 1; }
  update(dt:number) {
    this.time+=dt;
    this.seat+=((this.pose.seated ? 1 : 0)-this.seat)*Math.min(1,dt*5);
    if(this.nodUntil>0) this.nodUntil=Math.max(0,this.nodUntil-dt);
    if(this.waveUntil>0) this.waveUntil=Math.max(0,this.waveUntil-dt);
    const walk = this.pose.walking ? 1 : 0;
    // 2D 동작: 관절 회전 대신 매우 작은 체중 이동과 고개 끄덕임.
    const step=Math.sin(this.time*7)*walk;
    const breathing=Math.sin(this.time*1.7)*0.005;
    this.sprite.position.y=0.008+Math.abs(step)*0.025+breathing-this.seat*(this.pose.floor?0.33:0.23);
    this.sprite.scale.set(0.77,1.2-this.seat*0.20,1);
    this.material.rotation=step*0.026 + (this.nodUntil>0?Math.sin((.8-this.nodUntil)*9)*0.07:0);
    if (this.pose.talking) this.material.rotation+=Math.sin(this.time*3)*0.008;
    if (this.waveUntil>0) this.material.rotation+=Math.sin(this.time*6)*0.026;
  }
  headTop(out=new THREE.Vector3()) {
    this.root.updateWorldMatrix(true,false);
    return this.root.localToWorld(out.set(0,1.18-this.seat*0.36,0));
  }
  dispose(){
    this.root.removeFromParent();
    this.material.dispose();
    this.texture.dispose();
  }
}
