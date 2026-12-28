/**
 * 마음정원 V2의 건물 내부 프로토타입.
 * 건물별로 넓은 실내와 실제 눈에 보이는 좌석을 제작한다.
 * 물리적으로 여러 사용자가 함께 앉을 수 있는 모델의 시작 단계이며,
 * 서버의 좌석 동기화나 최종 PBR 에셋을 구현한 것은 아니다.
 */
import * as T from "three";
import { SEATS, type RoomId } from "./navigation";
import { addFourSpaceDetails } from "./garden-architecture-details";
import { makeSurfaceMaterial } from "./garden-pbr-materials";

export interface GardenBuilding {
  root: T.Group;
  roof: T.Group;
  front: T.Group;
}

export function buildGardenInterior(id: RoomId): GardenBuilding {
  const root = new T.Group();
  const roof = new T.Group(), front = new T.Group();
  root.add(roof, front);
  const floor = id === "temple" ? 1.37 : id === "meditation" ? .61 : .66;
  const palette = {
    church: {wall:0xe5d9c4,accent:0x79624b,roof:0x596b64,floor:0xb5a38b},
    cathedral:{wall:0xd1d0cb,accent:0x6e655e,roof:0x565f73,floor:0xc9beb1},
    temple:{wall:0xc9b99b,accent:0x74503b,roof:0x535d5b,floor:0x9d8263},
    meditation:{wall:0xdee7da,accent:0x718771,roof:0x839d89,floor:0xc1bba7}
  }[id];
  const mat = (color:number,roughness=.85)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide});
  const wallMat=makeSurfaceMaterial(palette.wall,id==="temple"?"paint":"stone");
  const wood=makeSurfaceMaterial(palette.accent,"wood");
  const ground=makeSurfaceMaterial(palette.floor,id==="cathedral"?"marble":id==="meditation"?"floor":"wood");
  const roofMat=makeSurfaceMaterial(palette.roof,"roof");
  const trim=makeSurfaceMaterial(0xe9e0ce,"marble");
  const metal=makeSurfaceMaterial(0xbd9c59,"gold",.37);
  const glass=new T.MeshPhysicalMaterial({color:0xc6e4e9,transparent:true,opacity:.50,roughness:.15,side:T.DoubleSide,depthWrite:false});
  const stained=[mat(0xb55d69,.2),mat(0x4f83a2,.2),mat(0xe4b45f,.2)];
  const box=(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);
    o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
  };
  const cyl=(rt:number,rb:number,h:number,m:T.Material,x:number,y:number,z:number,n=12,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.CylinderGeometry(rt,rb,h,n),m);
    o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
  };
  const w=id==="cathedral"?12.5:id==="temple"?12.5:id==="meditation"?13:11.8;
  const d=id==="cathedral"?15:id==="temple"?13.5:id==="meditation"?13:14.5;
  const height=id==="cathedral"?8.5:id==="temple"?5.5:6.6;

  // 발밑부터 좌석이 보이는 일관된 실내 바닥, 계단 없이 바로 입장.
  box(w,.28,d,ground,0,floor-.14,0);
  // 양쪽 벽과 뒷벽은 가로로 충분히 넓고 천장은 높다.
  // 입구 쪽 벽은 카메라 가림을 줄이기 위해 분리하여 선택적으로 숨긴다.
  if(id!=="meditation"){
    // Window openings must be cut into the wall itself. Previously translucent
    // panes sat in front of a solid wall and blocked all exterior light.
    for(const side of [-1,1]){
      const x=side*w/2;
      box(.30,2.12,d,wallMat,x,floor+1.06,0);
      const upperHeight=Math.max(.24,height-5.15);
      box(.30,upperHeight,d,wallMat,x,floor+5.15+upperHeight/2,0);
      const openings=[[-d/2,-4.74],[-3.26,-.74],[.74,3.26],[4.74,d/2]];
      for(const [zStart,zEnd] of openings){
        if(zEnd<=zStart)continue;
        box(.30,3.03,zEnd-zStart,wallMat,x,floor+3.635,(zStart+zEnd)/2);
      }
      for(const z of [-4,0,4]){
        box(.09,2.78,.07,wood,x+side*.14,floor+3.59,z);
        box(.09,.10,1.60,wood,x+side*.14,floor+2.22,z);
        box(.09,.10,1.60,wood,x+side*.14,floor+4.97,z);
      }
    }
    box(w,height,.28,wallMat,0,floor+height/2,-d/2);
    box((w-3.0)/2,height,.27,wallMat,-(w+3.0)/4,floor+height/2,d/2,front);
    box((w-3.0)/2,height,.27,wallMat,(w+3.0)/4,floor+height/2,d/2,front);
    box(3.0,height-3.3,.27,wallMat,0,floor+3.3+(height-3.3)/2,d/2,front);
    // 벽을 뚫은 느낌을 주는 창틀과 스테인드글라스 패널
    for(const side of [-1,1])for(const z of [-4,0,4]){
      const glassPanel=box(.07,2.6,1.25,id==="cathedral"?stained[(Math.round(z)+8)%3]:glass,side*(w/2-.20),floor+3.6,z);
      glassPanel.castShadow=false;
      for(const top of [-1.3,1.3])box(.1,.08,1.40,wood,side*(w/2-.18),floor+3.6+top,z);
    }
    // 지붕은 통째로 별도 그룹에 두어 실내에 들어오면 숨길 수 있다.
    // The V3 pitched roofs provide the exterior silhouette.
    // A flat rooftop at this height obscures the gables and makes every
    // building look like a box, so do not add that old slab.
  } else {
    // 명상룸: 넓은 원형 채광 공간과 바깥 풍경을 보는 유리벽
    cyl(6.5,6.5,.22,ground,0,floor-.11,0,48);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const x=Math.sin(a)*6,z=Math.cos(a)*6;
      cyl(.16,.16,5.4,wood,x,floor+2.7,z);
      if(i!==0&&i!==11){
        const pane=box(3.0,4.1,.08,glass,Math.sin(a+Math.PI/12)*6,floor+2.5,Math.cos(a+Math.PI/12)*6);
        pane.rotation.y=a+Math.PI/12;
      }
    }
    cyl(6.7,6.7,.28,roofMat,0,floor+5.6,0,32,roof);
    cyl(.78,1.08,.46,wood,0,floor+.22,-.4);
    cyl(.38,.38,.07,metal,0,floor+.49,-.4);
  }


  // V3 EXTERIOR: different building silhouettes, not four flat boxes.
  // All added roof/facade parts follow the scene's preview-only scaling.
  const ridgeMat=makeSurfaceMaterial(0x514c45,"roof"),tileMat=makeSurfaceMaterial(0x535c66,"roof"),goldMat=makeSurfaceMaterial(0xb39a61,"gold",.42);
  function gableRoof(span:number,depth:number,rise:number,y:number){
    const angle=Math.atan2(rise,span/2);
    const length=Math.hypot(span/2,rise)+.55;
    for(const sign of [-1,1]){
      const panel=box(length,.30,depth+1.3,roofMat,sign*span/4,y+rise/2,0,roof);
      panel.rotation.z=sign===-1?angle:-angle;
    }
    box(.20,.28,depth+1.3,ridgeMat,0,y+rise,0,roof);
  }
  if(id==="church"){
    gableRoof(w+1.1,d+1.0,2.7,floor+height);
    // Raised wooden bell tower and porch clearly visible outside.
    box(2.4,3.8,2.4,wallMat,0,floor+height+1.5,-d/2+2.5,roof);
    const bellRoof=cyl(0,1.55,2.0,tileMat,0,floor+height+4.45,-d/2+2.5,6,roof);
    bellRoof.rotation.y=Math.PI/6;
    cyl(.5,.5,.6,goldMat,0,floor+height+2.8,-d/2+3.75,12,roof);
    for(const x of [-2.4,2.4])cyl(.22,.22,3,wood,x,floor+1.5,d/2+.6);
    box(5.4,.22,2.0,roofMat,0,floor+3.1,d/2+.65,roof);
    box(1.7,.04,d-3,trim,0,floor+.02,0);
    // 실제 앉는 자리에는 SEATS 기반 의자만 둔다.
    // 이전의 대형 장의자가 같은 위치에 중복으로 생성돼 캐릭터 허리를 가렸다.
  }else if(id==="cathedral"){
    gableRoof(w+1.0,d+1.0,3.5,floor+height);
    // Two tall front towers and a colored circular rose window.
    for(const x of [-w/2+1.1,w/2-1.1]){
      box(2.3,height+3.7,2.4,wallMat,x,floor+(height+3.7)/2,d/2-1.0,front);
      cyl(0,1.6,3.7,tileMat,x,floor+height+5.3,d/2-1.0,6,roof);
      box(.12,1.35,1.0,stained[1],x,floor+height-1.8,d/2+.25,front);
    }
    const rose=new T.Mesh(new T.TorusGeometry(1.4,.18,7,28),trim);
    rose.position.set(0,floor+height-1.7,d/2+.24);front.add(rose);
    const pane=new T.Mesh(new T.CircleGeometry(1.27,28),stained[0]);
    pane.position.set(0,floor+height-1.7,d/2+.23);front.add(pane);
    box(1.65,.03,d-3.4,trim,0,floor+.02,.2);
    // 성당도 SEATS 기반 좌석 외의 중복 장의자를 제거한다.
  }else if(id==="temple"){
    // Multi-level temple eaves, deep red columns and prayer mats.
    for(const level of [0,1]){
      const span=w+2.4-level*2;
      gableRoof(span,d+2-level*1.5,1.45-level*.2,floor+height+level*1.05);
    }
    for(const x of [-w/2+.85,w/2-.85])for(const z of [-d/2+1,d/2-1]){
      cyl(.32,.32,5.1,wood,x,floor+2.55,z);
      box(.75,.22,.75,goldMat,x,floor+5.15,z);
    }
    // 불당에서도 인물의 하체를 가리는 추가 방석은 만들지 않는다.
  }else{
    // Meditation glass rotunda, broad canopy, skylight dome.
    cyl(7.2,7.2,.35,roofMat,0,floor+5.75,0,32,roof);
    cyl(3.8,5.5,2.1,glass,0,floor+7.0,0,24,roof);
    cyl(.85,.85,.18,goldMat,0,floor+8.25,0,20,roof);
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6;
      const x=Math.sin(angle)*5.45,z=Math.cos(angle)*5.45;
      box(.12,4.6,.12,wood,x,floor+2.6,z);
    }
    // 명상룸의 추가 장식 방석도 실제 좌석과 겹치지 않게 생략한다.
  }

  // 기존 네 공간의 좌석 좌표와 동일한 곳에 시각적으로 확실한 벤치/쿠션 배치.
  // 캐릭터가 자동 착석할 때 좌석이 그림상으로도 존재하도록 한다.
  // 마을 바닥은 X/Z 2.35배, 높이는 1.18배 확장돼 있다.
  // 의자만 역비율로 보정해야 실제 캐릭터(높이 약 1.2 세계단위)와 맞는다.
  // 수치들은 *최종 월드 단위*로 작성한다.
  const scaledFootprint=2.35, scaledHeight=1.18;
  for(const seat of SEATS.filter(s=>s.room===id)){
    const node=new T.Group();
    node.position.set(seat.local.x,floor,seat.local.z);
    node.scale.set(1/scaledFootprint,1/scaledHeight,1/scaledFootprint);
    root.add(node);
    if(seat.floor){
      // 바닥 명상용 0.78m 쿠션. 사람 다리를 가리지 않도록 얕게 배치한다.
      box(.85,.10,.74,wood,0,.05,0,node);
      box(.77,.08,.68,trim,0,.13,0,node);
    }else{
      // 캐릭터의 몸통 폭(~0.4m)과 앉은 골반 높이에 맞춘 0.86m 의자.
      // 캐릭터는 -Z를 바라보므로 등받이는 반대쪽인 +Z에 둔다.
      const seatTop=.43,seatThickness=.11;
      box(.86,seatThickness,.57,wood,0,seatTop-seatThickness/2,0,node);
      box(.90,.48,.09,wood,0,seatTop+.22,.33,node);
      for(const x of [-.32,.32])for(const z of [-.19,.19]){
        box(.09,seatTop-.06,.09,wood,x,(seatTop-.06)/2,z,node);
      }
    }
  }

  if(id==="church"){
    // 넓은 회중석과 앞쪽 강단, 차분한 목재 인테리어
    box(5.8,.38,2.3,wood,0,floor+.19,-d/2+1.75);
    box(1.5,1.3,.8,wood,0,floor+1.0,-d/2+1.75);
    box(.18,2.3,.15,metal,0,floor+4.25,-d/2+.31);
    box(1.35,.17,.15,metal,0,floor+4.6,-d/2+.31);
    for(const x of [-3.6,3.6])cyl(.22,.30,2.1,trim,x,floor+1.04,-d/2+1.5);
  } else if(id==="cathedral"){
    box(6.4,.40,2.5,trim,0,floor+.2,-d/2+1.75);
    box(3.0,1.1,.9,wallMat,0,floor+.75,-d/2+1.6);
    for(const x of [-4,4])cyl(.23,.32,3.5,wallMat,x,floor+1.75,-d/2+1.8);
    box(2.0,3.2,.10,stained[1],0,floor+5,-d/2+.25);
  } else if(id==="temple"){
    box(6.7,.35,2.35,wood,0,floor+.18,-d/2+1.6);
    cyl(.95,1.15,1.2,metal,0,floor+.98,-d/2+1.5);
    for(const x of [-4,4])cyl(.35,.40,2.7,wood,x,floor+1.35,-d/2+1.7);
    for(const x of [-3.6,3.6])box(.44,.75,.44,trim,x,floor+.5,-d/2+2.0);
  }
  // Material-specific detail pass. Respect existing door and seat coordinates.
  addFourSpaceDetails(id,root,roof,front,floor,w,d,height);
  // 천장 조명은 좌석의 전체적인 입체감에만 사용
  const light=new T.PointLight(0xffe8bc,id==="cathedral"?28:19,16,2);
  light.position.set(0,floor+height-1,0);root.add(light);
  return {root,roof,front};
}
