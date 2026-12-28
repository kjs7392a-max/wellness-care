/**
 * 마음정원 V2의 건물 내부 프로토타입.
 * 건물별로 넓은 실내와 실제 눈에 보이는 좌석을 제작한다.
 * 물리적으로 여러 사용자가 함께 앉을 수 있는 모델의 시작 단계이며,
 * 서버의 좌석 동기화나 최종 PBR 에셋을 구현한 것은 아니다.
 */
import * as T from "three";
import { SEATS, type RoomId } from "./navigation";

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
  const wallMat=mat(palette.wall),wood=mat(palette.accent),ground=mat(palette.floor),roofMat=mat(palette.roof),trim=mat(0xe9e0ce),metal=mat(0xbd9c59,.37);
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
    box(.30,height,d,wallMat,-w/2,floor+height/2,0);
    box(.30,height,d,wallMat,w/2,floor+height/2,0);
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
    const panel=box(w+1.1,.26,d+1.0,roofMat,0,floor+height+.1,0,roof);
    panel.castShadow=true;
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


  // V3: 외부를 보고서도 네 건물을 구별할 수 있는 고유 실루엣.
  // 이전 버전은 네모 벽에 평평한 지붕만 올려 건물이 모두 비슷했다.
  const externalTrim=mat(0xe8d8b3), darkTrim=mat(0x594934), copper=mat(0x9e855e,.53),tile=mat(0x495a5b);
  const sphere=(r:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.SphereGeometry(r,16,10),m);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;
  };
  const pitchRoof=(width:number,depth:number,y:number,rise:number,m:T.Material,parent:T.Object3D=roof)=>{
    const length=Math.hypot(width/2,rise)+.7;
    const angle=Math.atan2(rise,width/2);
    for(const side of [-1,1]){
      const slab=box(length,.30,depth+1.25,m,side*width/4,y+rise/2,0,parent);
      slab.rotation.z=side===-1?angle:-angle;
    }
    box(.22,.35,depth+1.3,externalTrim,0,y+rise,0,parent);
  };
  if(id==="church"){
    // Country chapel: prominent pitched roof, timber porch, bell tower, clear main entrance.
    pitchRoof(w+1.0,d+.4,floor+height,3.1,roofMat);
    for(const x of [-2.5,2.5]){
      cyl(.23,.26,3.2,wood,x,floor+1.6,d/2+1.05);
      const porch=box(3.3,.28,2.3,roofMat,x/2,floor+3.2,d/2+.85,roof);porch.rotation.z=x<0?.10:-.10;
    }
    box(2.9,4.1,2.8,wallMat,0,floor+height+1.25,-d/2+2.2,roof);
    pitchRoof(3.4,3.4,floor+height+3.3,1.55,roofMat,roof);
    for(const x of [-.9,.9])box(.12,1.5,.12,darkTrim,x,floor+height+1.3,-d/2+3.64,roof);
    sphere(.55,copper,0,floor+height+3,-d/2+3.68,roof);
    box(2.4,.3,.20,wood,0,floor+2.85,d/2+.05,front);
    for(const side of [-1,1])for(const z of [-3.5,0,3.5]){
      box(.18,3.1,.24,wood,side*(w/2+.12),floor+3.55,z,front);
    }
    // Indoor wall sconces, a central aisle and visible rows of long wooden pews.
    box(1.6,.025,d-3.2,trim,0,floor+.018,.2);
    for(const z of [-3.1,-.5,2.1]){
      for(const side of [-1,1]){
        const x=side*3.15;
        box(2.8,.14,.71,wood,x,floor+.42,z);
        box(2.8,.73,.12,wood,x,floor+.77,z+.38);
        for(const dx of [-1.1,1.1])box(.14,.40,.52,darkWood,x+dx,floor+.2,z);
      }
    }
  }else if(id==="cathedral"){
    // Twin stone towers, colored rose window and high vaulted roof.
    pitchRoof(w+1.3,d+.3,floor+height,4.1,roofMat);
    for(const x of [-w/2+1.2,w/2-1.2]){
      box(2.5,height+4.0,2.65,churchStone,x,floor+(height+4)/2,d/2-1.0,front);
      cyl(1.5,1.5,2.35,roofMat,x,floor+height+5.1,d/2-1.0,6,roof);
      sphere(.19,metal,x,floor+height+6.55,d/2-1.0,roof);
      for(const y of [floor+2.4,floor+5.1,floor+8.0]){
        box(.12,1.25,1.05,stained[(Math.round(y)*3)%3],x-.04,y,d/2+.4,front);
      }
    }
    const rose=new T.Mesh(new T.TorusGeometry(1.35,.22,8,32),trim);
    rose.position.set(0,floor+height-1.4,d/2+.20);front.add(rose);
    const roseGlass=new T.Mesh(new T.CircleGeometry(1.20,32),stained[1]);
    roseGlass.position.set(0,floor+height-1.4,d/2+.19);front.add(roseGlass);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const spoke=box(.075,2.4,.06,externalTrim,0,floor+height-1.4,d/2+.27,front);
      spoke.rotation.z=a;
    }
    for(const x of [-4.7,4.7])for(const z of [-4.8,0,4.8]){
      cyl(.42,.50,5.4,churchStone,x,floor+2.7,z);
      box(.9,.35,.9,trim,x,floor+5.4,z);
    }
    box(1.6,.03,d-3.6,trim,0,floor+.02,.15);
    for(const z of [-3.0,-.5,2.0])for(const side of [-1,1]){
      const x=side*3.25;
      box(2.85,.12,.78,darkWood,x,floor+.41,z);
      box(2.85,.73,.13,wood,x,floor+.76,z+.43);
      for(const dx of [-1.15,1.15])box(.12,.39,.55,darkWood,x+dx,floor+.2,z);
    }
  }else if(id==="temple"){
    // Buddhist hall with layered curved eaves and red-brown wooden columns.
    for(const level of [0,1]){
      const y=floor+height+level*1.25,wide=w+1.9-level*2.0;
      pitchRoof(wide,d+1.8-level*1.8,y,1.45-level*.2,roofMat);
      for(const side of [-1,1]){
        const eave=box(.33,.35,d+2.5-level*1.3,tile,side*(wide/2+.15),y+.18,0,roof);
        eave.rotation.z=side*.20;
      }
    }
    for(const x of [-w/2+1.0,w/2-1.0])for(const z of [-d/2+1.2,d/2-1.2]){
      cyl(.34,.37,5.1,wood,x,floor+2.55,z);
      box(.85,.40,.85,externalTrim,x,floor+5.1,z);
    }
    for(const z of [-2.8,0,2.8])for(const x of [-3.7,3.7]){
      box(.20,2.0,.17,wood,x,floor+3.3,z);
      box(2.5,.17,.16,copper,x,floor+4.35,z);
    }
    // Side meditation mats and lotus stands balance the altar.
    for(const z of [-2.8,0,2.6])for(const x of [-3.1,3.1]){
      box(1.25,.12,.95,trim,x,floor+.07,z);
      cyl(.24,.3,.50,copper,x+1.05,floor+.25,z);
    }
  }else{
    // Meditation pavilion: open glass rotunda and a visible double glass lantern dome.
    const crown=mat(0xb7c6b7,.5);
    cyl(7.2,7.2,.36,roofMat,0,floor+5.65,0,32,roof);
    cyl(4.3,5.35,2.0,crown,0,floor+6.75,0,24,roof);
    cyl(1.8,3.5,1.65,glass,0,floor+8.3,0,24,roof);
    cyl(.8,.8,.2,metal,0,floor+9.2,0,24,roof);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,x=Math.sin(a)*5.4,z=Math.cos(a)*5.4;
      box(.14,4.8,.14,wood,x,floor+2.65,z);
    }
    for(let i=0;i<16;i++){
      const a=i*2*Math.PI/16,x=Math.sin(a)*3.7,z=Math.cos(a)*3.7;
      const cushion=box(.9,.12,.65,trim,x,floor+.075,z);cushion.rotation.y=a;
    }
    const ring=new T.Mesh(new T.TorusGeometry(2.5,.11,8,48),metal);
    ring.rotation.x=Math.PI/2;ring.position.set(0,floor+.05,0);root.add(ring);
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
      box(.90,.63,.10,wood,0,seatTop+.29,.31,node);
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
  // 천장 조명은 좌석의 전체적인 입체감에만 사용
  const light=new T.PointLight(0xffe8bc,id==="cathedral"?28:19,16,2);
  light.position.set(0,floor+height-1,0);root.add(light);
  return {root,roof,front};
}
