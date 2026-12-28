import * as T from "three";
import type {Chibi} from "../wellness/walk/walk-chibi";

/**
 * 마음정원 V2: 인물마다 구별되는 겨울 외출복.
 * 기존 Chibi 머리·얼굴과 보행·착석·절 애니메이션은 그대로 사용하며,
 * 외투·소매·머플러·모자만 본래 관절 그룹에 덧입힌다.
 */
type Coat="puffer"|"duffle"|"wool"|"parka"|"short-jacket"|"long-coat";
type Hat="beanie"|"pom-pom"|"earmuffs"|"hood"|"beret"|"none";
type Scarf="long"|"loop"|"short"|"knitted"|"none";
type Look={
 coat:Coat;hat:Hat;scarf:Scarf;
 jacket:string;trim:string;scarfColor:string;hatColor:string;
 gloves:boolean;boots:boolean;
};

/** Distinct winter outfits: silhouettes, hats, scarves, accessories, not just colors. */
export const GARDEN_WINTER_LOOKS:readonly Look[]=[
 {coat:"puffer",hat:"beanie",scarf:"long",jacket:"#668a9c",trim:"#294d65",scarfColor:"#c66c65",hatColor:"#e7c2a0",gloves:true,boots:true},
 {coat:"long-coat",hat:"none",scarf:"loop",jacket:"#ad8c71",trim:"#694d3d",scarfColor:"#d3b86e",hatColor:"#7b5949",gloves:false,boots:true},
 {coat:"duffle",hat:"pom-pom",scarf:"knitted",jacket:"#b26e67",trim:"#67383e",scarfColor:"#e3d6b7",hatColor:"#8e5455",gloves:true,boots:true},
 {coat:"parka",hat:"hood",scarf:"none",jacket:"#788b64",trim:"#4c6045",scarfColor:"#e2d2bc",hatColor:"#677b57",gloves:true,boots:true},
 {coat:"wool",hat:"beret",scarf:"short",jacket:"#9a839b",trim:"#5a485d",scarfColor:"#dec5c6",hatColor:"#5a496b",gloves:false,boots:true},
 {coat:"short-jacket",hat:"earmuffs",scarf:"long",jacket:"#597e76",trim:"#365b54",scarfColor:"#edb86c",hatColor:"#d3e0ce",gloves:true,boots:false},
 {coat:"puffer",hat:"none",scarf:"knitted",jacket:"#d2a05c",trim:"#9b6d35",scarfColor:"#586c94",hatColor:"#eee3d6",gloves:true,boots:true},
 {coat:"wool",hat:"beanie",scarf:"none",jacket:"#65739b",trim:"#414d70",scarfColor:"#efe5cf",hatColor:"#ba8e70",gloves:false,boots:true},
 {coat:"long-coat",hat:"beret",scarf:"long",jacket:"#a46779",trim:"#764652",scarfColor:"#e5cbb6",hatColor:"#8c4f5f",gloves:true,boots:true},
 {coat:"duffle",hat:"earmuffs",scarf:"loop",jacket:"#9f9570",trim:"#655e45",scarfColor:"#ab6456",hatColor:"#f1e8d9",gloves:false,boots:true},
 {coat:"parka",hat:"pom-pom",scarf:"short",jacket:"#738fa0",trim:"#45637b",scarfColor:"#d9a67d",hatColor:"#ddd6c8",gloves:true,boots:true},
 {coat:"short-jacket",hat:"hood",scarf:"knitted",jacket:"#9a7569",trim:"#644e47",scarfColor:"#9ab3af",hatColor:"#b09a86",gloves:true,boots:false},
];

export function wearGardenWinterClothes(chibi:Chibi,index=0):()=>void{
 const body=chibi.root.children[0] as T.Group|undefined;
 if(!body)return ()=>{};
 const look=GARDEN_WINTER_LOOKS[((index%GARDEN_WINTER_LOOKS.length)+GARDEN_WINTER_LOOKS.length)%GARDEN_WINTER_LOOKS.length];
 const materials:T.Material[]=[];
 const geometries:T.BufferGeometry[]=[];
 const pieces:T.Object3D[]=[];
 const makeMaterial=(color:string)=>{
   const mat=new T.MeshStandardMaterial({color,roughness:.94});
   materials.push(mat);return mat;
 };
 const cloth=makeMaterial(look.jacket),trim=makeMaterial(look.trim),
       knitted=makeMaterial(look.scarfColor),headwear=makeMaterial(look.hatColor),
       fleece=makeMaterial("#f4eee1"),shoe=makeMaterial("#514b43");
 const add=(parent:T.Object3D,geo:T.BufferGeometry,material:T.Material,x:number,y:number,z:number)=>{
   const mesh=new T.Mesh(geo,material);
   mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;
   parent.add(mesh);pieces.push(mesh);geometries.push(geo);return mesh;
 };
 const box=(parent:T.Object3D,w:number,h:number,d:number,material:T.Material,x:number,y:number,z:number)=>{
   const mesh=add(parent,new T.BoxGeometry(w,h,d),material,x,y,z);
   return mesh;
 };
 const ball=(parent:T.Object3D,scale:[number,number,number],material:T.Material,x:number,y:number,z:number)=>{
   const mesh=add(parent,new T.SphereGeometry(1,14,10),material,x,y,z);
   mesh.scale.set(...scale);return mesh;
 };
 const padded=look.coat==="puffer"||look.coat==="parka";
 const elongated=look.coat==="long-coat"||look.coat==="duffle";
 const coatLength=elongated?.25:.14;
 const torso=add(body,new T.CapsuleGeometry(padded?.187:.167,.13+coatLength,6,14),cloth,0,.455-(elongated?.038:0),0);
 torso.scale.set(1,1,padded?.99:.88);
 // Distinct coat silhouettes: individual quilting, duffle toggles, wool lapels.
 if(look.coat==="puffer"){
   for(let i=0;i<3;i++){
     const seam=add(body,new T.TorusGeometry(.184,.011,6,16),trim,0,.35+i*.112,0);
     seam.rotation.x=Math.PI/2;seam.scale.z=.87;
   }
 }else if(look.coat==="duffle"){
   for(let i=0;i<3;i++){
     box(body,.09,.022,.035,trim,.042,.34+i*.112,.171);
     box(body,.03,.065,.035,fleece,.091,.34+i*.112,.173);
   }
 }else if(look.coat==="wool"||look.coat==="long-coat"){
   for(const side of [-1,1]){
     const lapel=box(body,.105,.17,.027,trim,side*.075,.548,.146);
     lapel.rotation.z=side*.30;
   }
   for(let i=0;i<2;i++)ball(body,[.017,.017,.012],fleece,.05,.37+i*.12,.164);
 }else if(look.coat==="parka"){
   for(const side of [-1,1])box(body,.088,.13,.028,trim,side*.106,.36,.163);
   const fur=add(body,new T.TorusGeometry(.14,.046,7,22),fleece,0,.666,-.002);
   fur.rotation.x=Math.PI/2;
 }else{
   box(body,.032,.36,.027,trim,0,.47,.168); // jacket zipper
   for(const side of [-1,1])box(body,.09,.075,.027,trim,side*.10,.365,.168);
 }
 if(elongated){
   const hem=add(body,new T.CylinderGeometry(.19,.225,.12,12),trim,0,.235,0);
   hem.scale.z=.82;
 }
 for(const side of [-1,1]){
   const arm=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.x-side*.175)<.012&&Math.abs(n.position.y-.6)<.015);
   if(!arm)continue;
   const sleeve=add(arm,new T.CapsuleGeometry(padded?.078:.063,.135,5,10),cloth,0,-.103,0);
   sleeve.scale.z=padded?1.13:1;
   add(arm,new T.CylinderGeometry(.073,.073,.047,10),trim,0,-.185,0);
   if(look.gloves){
     ball(arm,[.056,.075,.061],headwear,0,-.212,.01);
   }
 }
 // The old version gave EVERY character the same scarf and hat.
 // Here scarf, muffler, hood, earmuffs and hatless looks have different silhouettes.
 if(look.scarf!=="none"){
   const ring=add(body,new T.TorusGeometry(.128,look.scarf==="knitted"?.055:.042,8,22),
     knitted,0,.667,.012);
   ring.rotation.x=Math.PI/2;
   if(look.scarf==="long"||look.scarf==="knitted"){
     const first=box(body,.09,look.scarf==="long"?.29:.22,.05,knitted,-.055,.48,.183);
     first.rotation.z=.16;
     const second=box(body,.078,look.scarf==="long"?.22:.16,.051,knitted,.072,.522,.184);
     second.rotation.z=-.12;
     for(let j=0;j<3;j++){
       const tassel=box(body,.011,.035,.014,fleece,-.086+j*.025,.32,.19);
       tassel.rotation.z=.12;
     }
   }else if(look.scarf==="short"){
     const loose=box(body,.103,.152,.055,knitted,.052,.54,.184);
     loose.rotation.z=-.20;
   }else{
     const loop=add(body,new T.TorusGeometry(.15,.065,8,24),knitted,0,.613,.063);
     loop.rotation.x=Math.PI/2;
   }
 }
 const head=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.y-.68)<.015&&Math.abs(n.position.x)<.02);
 if(head){
   if(look.hat==="beanie"||look.hat==="pom-pom"){
     const hat=add(head,new T.SphereGeometry(.28,20,12,0,Math.PI*2,0,Math.PI*.58),headwear,0,.39,0);
     hat.scale.set(1.055,.85,1.035);
     const edge=add(head,new T.TorusGeometry(.259,.036,8,28),trim,0,.386,0);
     edge.rotation.x=Math.PI/2;
     if(look.hat==="pom-pom")ball(head,[.075,.075,.075],fleece,0,.625,0);
   }else if(look.hat==="beret"){
     const beret=ball(head,[.298,.098,.272],headwear,-.04,.51,0);
     beret.rotation.z=.19;
     box(head,.023,.065,.02,trim,-.075,.599,0);
   }else if(look.hat==="hood"){
     const hood=add(head,new T.SphereGeometry(.322,18,12,0,Math.PI*2,0,Math.PI*.74),cloth,0,.255,-.07);
     hood.scale.set(1.03,1.21,1.04);
     // Opening keeps the face visible. Do not cover the Chibi eyes.
     const edge=add(head,new T.TorusGeometry(.263,.032,8,24),fleece,0,.27,.19);
     edge.scale.set(1,1.04,1);
   }else if(look.hat==="earmuffs"){
     const arc=add(head,new T.TorusGeometry(.295,.023,6,30,Math.PI),headwear,0,.3,0);
     arc.rotation.z=0;
     for(const side of [-1,1])ball(head,[.071,.109,.074],headwear,side*.274,.22,0);
   }
 }
 for(const side of [-1,1]){
   const hip=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.x-side*.075)<.012&&Math.abs(n.position.y-.3)<.015);
   const knee=hip?.children.find(n=>n instanceof T.Group&&Math.abs(n.position.y+.15)<.015);
   if(knee&&look.boots){
     const boot=add(knee,new T.CapsuleGeometry(.074,.075,4,9),shoe,0,-.085,.016);
     boot.scale.z=1.17;
   }
 }
 return ()=>{
   for(const piece of pieces)piece.removeFromParent();
   geometries.forEach(g=>g.dispose());
   materials.forEach(m=>m.dispose());
 };
}
