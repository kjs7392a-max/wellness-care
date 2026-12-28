/**
 * V2 산책길 디테일: 기존 지형/길을 유지하며 길가 꽃·관목·돌계단·표지판을 배치한다.
 * 실제 이용자용 버튼이 아닌, 걸어가는 동안 자연스럽게 보이는 배경 오브젝트다.
 * worldRoot는 미리 설정된 XZ/높이 확대 그룹이다.
 */
import * as T from "three";
import { OUTDOOR_EDGES, NODES, PLACES, distance, walkable, type Point } from "./navigation";

export function addGardenVillageDetails(root: T.Group, random: () => number, terrainY: (x:number,z:number)=>number) {
  const geometry: T.BufferGeometry[] = [];
  const materials: T.Material[] = [];
  const createMat = (hex:number,roughness=.91) => { const m = new T.MeshStandardMaterial({color:hex,roughness}); materials.push(m);return m; };
  const leaves=[createMat(0x728f62),createMat(0x85a46f),createMat(0x5e7e67),createMat(0x97aa70)];
  const petals=[createMat(0xf3e4c5),createMat(0xf0d4d6),createMat(0xffedc1),createMat(0xdac7eb),createMat(0xb7c5df)];
  const bark=createMat(0x786650),stone=createMat(0xb7ac92),gold=createMat(0xc3a977);
  const leafGeo=new T.SphereGeometry(.63,8,6),petalGeo=new T.DodecahedronGeometry(.17,0),rockGeo=new T.DodecahedronGeometry(.45,0);
  const trunkGeo=new T.CylinderGeometry(.10,.16,.92,6),signGeo=new T.BoxGeometry(.17,.92,.17),signHeadGeo=new T.BoxGeometry(1.55,.47,.12);
  geometry.push(leafGeo,petalGeo,rockGeo,trunkGeo,signGeo,signHeadGeo);
  const dummy=new T.Object3D();

  const shrubs=new T.InstancedMesh(leafGeo,leaves[0],450);
  const blossoms=petals.map(m=>new T.InstancedMesh(petalGeo,m,230));
  const stones=new T.InstancedMesh(rockGeo,stone,160);
  shrubs.castShadow=true;shrubs.receiveShadow=true;
  let shrubsN=0,stonesN=0;const flowerN=petals.map(()=>0);
  const grow=(x:number,z:number)=>{
    if(PLACES.some(p=>distance({x,z},p.position)<9)||Math.hypot(x+6.6,z-11.4)<5.6)return;
    if(!walkable({x,z})&&random()>.35)return;
    const y=terrainY(x,z);
    const scale=.42+random()*.53;
    if(shrubsN<450){
      dummy.position.set(x,y+.36*scale,z);dummy.scale.set(scale,scale*.76,scale);
      dummy.rotation.y=random()*6.28;dummy.updateMatrix();shrubs.setMatrixAt(shrubsN++,dummy.matrix);
    }
    for(let j=0;j<3;j++){
      const k=Math.floor(random()*petals.length);
      if(flowerN[k]>=230)continue;
      dummy.position.set(x+(random()-.5)*.8,y+.37+random()*.17,z+(random()-.5)*.8);
      dummy.scale.setScalar(.45+random()*.58);dummy.rotation.y=random()*6.28;dummy.updateMatrix();
      blossoms[k].setMatrixAt(flowerN[k]++,dummy.matrix);
    }
  };
  for(let i=0;i<280;i++){
    const [a,b]=OUTDOOR_EDGES[i%OUTDOOR_EDGES.length],from=NODES[a],to=NODES[b];
    const t=.04+random()*.93,dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz)||1;
    const side=i%2?-1:1,away=2.55+random()*2.5;
    grow(from.x+dx*t+side*(-dz/length)*away,from.z+dz*t+side*(dx/length)*away);
  }
  // 길 바깥쪽을 따라 자연스러운 디딤돌과 큰 바위
  for(let i=0;i<145;i++){
    const [a,b]=OUTDOOR_EDGES[(i*5)%OUTDOOR_EDGES.length],p=NODES[a],q=NODES[b];
    const t=random(),dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)||1;
    const side=i%2?-1:1,away=2.5+random()*2.1,x=p.x+dx*t-side*dz/l*away,z=p.z+dz*t+side*dx/l*away;
    if(PLACES.some(site=>distance({x,z},site.position)<9)||Math.hypot(x+6.6,z-11.4)<5.2)continue;
    dummy.position.set(x,terrainY(x,z)+.07,z);dummy.rotation.set(random()*.5,random()*6.28,random()*.2);
    dummy.scale.set(.48+random()*.7,.19+random()*.21,.4+random()*.75);
    dummy.updateMatrix();stones.setMatrixAt(stonesN++,dummy.matrix);
  }
  shrubs.count=shrubsN;shrubs.instanceMatrix.needsUpdate=true;root.add(shrubs);
  blossoms.forEach((obj,i)=>{obj.count=flowerN[i];obj.instanceMatrix.needsUpdate=true;root.add(obj)});
  stones.count=stonesN;stones.instanceMatrix.needsUpdate=true;root.add(stones);
  // 연못 가장자리 수련: 상호작용 버튼 없이 길에서 보이는 경관
  const lilyMat=createMat(0x83ad85);
  const lilyGeo=new T.CircleGeometry(.35,14);geometry.push(lilyGeo);
  for(let i=0;i<17;i++){
    const angle=i*2.399,rad=1+random()*2.1;
    const leaf=new T.Mesh(lilyGeo,lilyMat);leaf.rotation.x=-Math.PI/2;
    leaf.position.set(-6.6+Math.cos(angle)*rad,.078,11.4+Math.sin(angle)*rad);
    leaf.rotation.z=angle;root.add(leaf);
  }
  // 산책로 안내판: 건물 선택은 하단 메뉴에서, 안내판 자체는 마을의 배경 디테일
  for(const [x,z,rot] of [[-2.0,16.2,.3],[5.0,4.0,-.65],[-9,-5,.6]]){
    const group=new T.Group();group.position.set(x,terrainY(x,z),z);group.rotation.y=rot;root.add(group);
    const pole=new T.Mesh(signGeo,bark);pole.position.y=.47;group.add(pole);
    const cap=new T.Mesh(signHeadGeo,gold);cap.position.y=1.05;group.add(cap);
    const trim=new T.Mesh(new T.BoxGeometry(1.64,.08,.16),stone);trim.position.y=1.33;group.add(trim);
    geometry.push(trim.geometry);
  }
  return () => {for(const geo of geometry)geo.dispose();for(const mat of materials)mat.dispose()};
}
