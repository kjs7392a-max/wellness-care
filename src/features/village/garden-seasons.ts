import * as T from "three";
import {OUTDOOR_EDGES,NODES,PLACES,closestEdge} from "./navigation";
import type {RoomId} from "./navigation";

/** Seasonal scenery is a Korea-calendar illustration, not live snow/weather data. */
export type GardenSeason="spring"|"summer"|"autumn"|"winter";
export const SEASON_KO:Record<GardenSeason,string>={spring:"봄",summer:"여름",autumn:"가을",winter:"겨울"};

export function koreanSeason(date=new Date()):GardenSeason {
 const month=Number(new Intl.DateTimeFormat("en-US",{month:"numeric",timeZone:"Asia/Seoul"}).format(date));
 if(month>=3&&month<=5)return "spring";
 if(month>=6&&month<=8)return "summer";
 if(month>=9&&month<=11)return "autumn";
 return "winter";
}

type Roof={id:RoomId;roof:T.Group};
type Entry={geometry:T.BufferGeometry;material:T.Material;object:T.Object3D};

export function decorateGardenSeason(
 scene:T.Scene,worldRoot:T.Group,season:GardenSeason,
 ground:T.MeshStandardMaterial,grass:T.MeshStandardMaterial,flowers:T.Group,
 trees:{x:number;z:number}[],
 random:()=>number,height:(x:number,z:number)=>number,
 roofs:ReadonlyArray<Roof>=[]
){
 const owned:Entry[]=[];
 const snow=season==="winter";
 const colors={
   spring:{sky:"#b9d9e8",fog:"#b9d9e8",ground:"#9db187",grass:"#8ca76c"},
   summer:{sky:"#92c8d1",fog:"#92c8d1",ground:"#839e68",grass:"#648852"},
   autumn:{sky:"#c3c6b6",fog:"#c3c6b6",ground:"#a99772",grass:"#a08b62"},
   winter:{sky:"#bacbd9",fog:"#bacbd9",ground:"#929f98",grass:"#a2aea6"},
 }[season];
 scene.background=new T.Color(colors.sky);
 if(scene.fog instanceof T.Fog)scene.fog.color.set(colors.fog);
 ground.color.set(colors.ground);
 if(snow){ground.map=null;ground.needsUpdate=true}
 grass.color.set(colors.grass);
 flowers.visible=season==="spring"||season==="summer";

 const own=(geo:T.BufferGeometry,mat:T.Material,obj:T.Object3D,parent:T.Object3D=worldRoot)=>{
   parent.add(obj);owned.push({geometry:geo,material:mat,object:obj});
 };
 const m=(color:string)=>new T.MeshStandardMaterial({color,roughness:.96});
 const bulk=(count:number,geo:T.BufferGeometry,mat:T.MeshStandardMaterial,
   positions:(i:number,dummy:T.Object3D)=>boolean)=>{
   const items=new T.InstancedMesh(geo,mat,count);
   const dummy=new T.Object3D();let filled=0;
   for(let i=0;i<count;i++)if(positions(i,dummy)){
     dummy.updateMatrix();items.setMatrixAt(filled++,dummy.matrix);
   }
   items.count=filled;
   items.instanceMatrix.needsUpdate=true;
   items.castShadow=false;items.receiveShadow=true;
   own(geo,mat,items);
   return items;
 };

 if(snow){
   // Previous white ground with very thin (0.03) fragments had no visible depth.
   // Leave dark, cold earth partially exposed between raised, rounded snow drifts.
   const fresh=m("#f0f4f1"),cool=m("#d7e1e4"),edge=m("#e5ece9");
   const snowShape=new T.SphereGeometry(1,10,7);
   bulk(950,snowShape,fresh,(i,d)=>{
     const x=(random()-.5)*108,z=35-random()*110;
     const nearRoad=closestEdge({x,z}).distance;
     if(nearRoad<3.45||Math.hypot(x,z-4)<8.2)return false;
     if(PLACES.some(p=>Math.hypot(p.position.x-x,p.position.z-z)<8.2))return false;
     if(Math.hypot(x+6.6,z-11.4)<5.3)return false;
     // Each patch sits partly in the terrain, creating a thick rounded upper rim.
     const size=1.5+random()*2.25;
     d.position.set(x,height(x,z)+.035+size*.075,z);
     d.scale.set(size,.19+size*.095,size*(.6+random()*.75));
     d.rotation.set(0,random()*Math.PI*2,0);
     return true;
   });
   // Snow plowed / settled naturally along both sides of WALKABLE trails.
   // These continuous raised ridges make the depth readable from ground level.
   const bankShape=new T.SphereGeometry(1,12,8);
   bulk(850,bankShape,edge,(i,d)=>{
     const [a,b]=OUTDOOR_EDGES[i%OUTDOOR_EDGES.length];
     const p=NODES[a],q=NODES[b],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);
     if(len<2)return false;
     const t=.03+random()*.94,side=i%2?-1:1;
     const offset=2.05+random()*.64;
     const x=p.x+dx*t+side*(-dz/len)*offset;
     const z=p.z+dz*t+side*(dx/len)*offset;
     if(Math.hypot(x,z-4)<7.8)return false;
     if(PLACES.some(site=>Math.hypot(site.position.x-x,site.position.z-z)<7.5))return false;
     const size=.75+random()*.92;
     d.position.set(x,height(x,z)+.17,z);
     d.scale.set(size,.23+random()*.23,size*(.68+random()*.44));
     d.rotation.set(0,Math.atan2(dx,dz),0);
     return true;
   });
   // Slightly blue compact snow in shaded drifts and at the pond's rocky shore.
   const iced=new T.SphereGeometry(1,10,7);
   bulk(150,iced,cool,(i,d)=>{
     const a=random()*Math.PI*2,r=4.4+random()*1.2;
     const x=-6.6+Math.cos(a)*r,z=11.4+Math.sin(a)*r;
     d.position.set(x,height(x,z)+.115,z);
     d.scale.set(.42+random()*.62,.17+random()*.14,.56+random()*.65);
     d.rotation.set(0,random()*6.28,0);
     return true;
   });

   // On the actual four temple/church/cathedral/meditation roofs.
   // Snow must have a visible raised edge; the roof color remains exposed.
   const roofSnow=m("#f4f7f4"),eaveSnow=m("#dce8e8");
   function roofPatch(parent:T.Group,w:number,depth:number,x:number,y:number,z:number,rotation:number,material:T.Material){
     const geo=new T.BoxGeometry(w,.105,depth);
     const mesh=new T.Mesh(geo,material);
     mesh.position.set(x,y,z);mesh.rotation.z=rotation;
     mesh.receiveShadow=true;mesh.castShadow=false;own(geo,material,mesh,parent);
   }
   for(const building of roofs){
     const {id,roof}=building;
     if(id==="meditation"){
       const geo=new T.CylinderGeometry(6.9,7.05,.18,48);
       const cap=new T.Mesh(geo,roofSnow);cap.position.set(0,.61+5.75+.245,0);
       cap.receiveShadow=true;own(geo,roofSnow,cap,roof);
       for(let i=0;i<28;i++){
         const a=i/28*Math.PI*2;
         const drift=new T.Mesh(new T.SphereGeometry(1,8,5),eaveSnow);
         drift.position.set(Math.cos(a)*6.75,.61+5.75+.19,Math.sin(a)*6.75);
         drift.scale.set(.47,.13,.48);drift.receiveShadow=true;
         own(drift.geometry,eaveSnow,drift,roof);
       }
       continue;
     }
     const w=id==="church"?11.8:12.5;
     const depth=id==="church"?14.5:id==="cathedral"?15:13.5;
     const base=(id==="temple"?1.37:id==="church"?.66:.66)+(id==="temple"?5.5:id==="cathedral"?8.5:6.6);
     const levels=id==="temple"?2:1;
     for(let level=0;level<levels;level++){
       const span=id==="temple"?w+2.4-level*2:id==="church"?w+1.1:w+1;
       const d=id==="temple"?depth+2-level*1.5:depth+1;
       const rise=id==="temple"?1.45-level*.2:id==="cathedral"?3.5:2.7;
       const y=base+level*1.05;
       const pitch=Math.atan2(rise,span/2);
       const length=Math.hypot(span/2,rise)+.55;
       for(const sign of [-1,1]){
         const angle=sign===-1?pitch:-pitch;
         // Wide, but NOT complete, snow blankets on the pitched roof planes.
         roofPatch(roof,length*.68,d*.78,sign*span/4,y+rise/2+.23,0,angle,roofSnow);
         // Thick eave build-up hanging over the outside of the roof.
         roofPatch(roof,length*.23,d*.85,sign*span*.405,y+rise*.18+.22,0,angle,eaveSnow);
         for(let j=0;j<7;j++){
           const zz=-d*.39+j*d*.13,offset=(j%3-1)*.16;
           roofPatch(roof,.56+(j%3)*.18,.32+(j%2)*.24,
             sign*span*.39+offset,y+rise*.21+.30,zz,angle,roofSnow);
         }
       }
       roofPatch(roof,.31,d*.91,0,y+rise+.16,0,0,roofSnow);
     }
   }
   // Visible snow cushions ON TOP of the wooden benches (not on the ground).
   const benches:[number,number,number][]=[[-6,7,.5],[10,-5,-.7],[-15,-8,.3],[17,6,-.5]];
   for(const [x,z,angle] of benches){
     const group=new T.Group();group.position.set(x,height(x,z),z);group.rotation.y=angle;
     worldRoot.add(group);
     const seatGeo=new T.BoxGeometry(2.13,.14,.63),seatSnow=new T.Mesh(seatGeo,roofSnow);
     seatSnow.position.set(0,.69,0);
     group.add(seatSnow);owned.push({geometry:seatGeo,material:roofSnow,object:group});
     const backGeo=new T.BoxGeometry(2.13,.11,.16),backSnow=new T.Mesh(backGeo,eaveSnow);
     backSnow.position.set(0,1.41,-.32);group.add(backSnow);owned.push({geometry:backGeo,material:eaveSnow,object:backSnow});
   }
   // Light settling on tree crowns, distinct from flat white disks.
   const crownGeo=new T.SphereGeometry(1,10,7);
   bulk(trees.length*5,crownGeo,roofSnow,(i,d)=>{
     const tree=trees[Math.floor(i/5)];
     const k=i%5,a=k*Math.PI*2/5;
     const r=k===0?0:1.18;
     d.position.set(tree.x+Math.sin(a)*r,height(tree.x,tree.z)+3.15+(k%3)*.53,
       tree.z+Math.cos(a)*r);
     d.scale.set(.62+(k%2)*.23,.17,.66+(k%3)*.18);
     d.rotation.set(0,a,0);
     return true;
   });
   // Snow falling is a supporting effect; the actual settled snow remains static.
   const positions=new Float32Array(155*3);
   for(let i=0;i<155;i++){
     positions[i*3]=(random()-.5)*78;
     positions[i*3+1]=2+random()*16;
     positions[i*3+2]=24-random()*77;
   }
   const particleGeo=new T.BufferGeometry();
   particleGeo.setAttribute("position",new T.BufferAttribute(positions,3));
   const particleMat=new T.PointsMaterial({color:"#ffffff",size:.14,transparent:true,opacity:.82,depthWrite:false});
   const particles=new T.Points(particleGeo,particleMat);
   worldRoot.add(particles);
   return {season,label:SEASON_KO[season],update(dt:number){
     const attr=particleGeo.getAttribute("position") as T.BufferAttribute;
     for(let i=0;i<attr.count;i++){
       let y=attr.getY(i)-dt*(.42+(i%4)*.14);
       if(y<.1)y=10+(i%7);
       attr.setY(i,y);
     }
     attr.needsUpdate=true;
   },dispose(){
     worldRoot.remove(particles);particleGeo.dispose();particleMat.dispose();
     // Shared winter roof materials are disposed once by the caller at stage teardown.
     for(const x of owned){x.object.removeFromParent();x.geometry.dispose()}
     [fresh,cool,edge,roofSnow,eaveSnow].forEach(mat=>mat.dispose());
   }};
 }
 if(season==="spring"){
   const geo=new T.SphereGeometry(.35,8,6);
   const flowerMat=m("#eec4d0");
   const blossoms=new T.InstancedMesh(geo,flowerMat,trees.length*5);
   const d=new T.Object3D();
   trees.forEach((p,i)=>{for(let k=0;k<5;k++){
     const a=k/5*Math.PI*2,distance=.6+random()*1.5;
     d.position.set(p.x+Math.cos(a)*distance,height(p.x,p.z)+2.2+random()*2.5,p.z+Math.sin(a)*distance);
     d.scale.setScalar(.55+random()*.6);d.updateMatrix();
     blossoms.setMatrixAt(i*5+k,d.matrix);
   }});
   own(geo,flowerMat,blossoms);
 }
 return {season,label:SEASON_KO[season],update(_dt:number){},
   dispose(){for(const x of owned){x.object.removeFromParent();x.geometry.dispose();x.material.dispose()}}};
}
