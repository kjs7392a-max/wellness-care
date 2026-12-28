import * as T from "three";

/** Preview villagers are autonomous NPCs. They are not live users. */
export function createGardenV3Residents(scene:T.Scene, scale=1.6){
 const bodies:T.Group[]=[];
 const routes=[
  [[0,33],[-1,7],[-9,-17],[-19,-32]],
  [[0,20],[7,2],[18,-16],[26,-39]],
  [[0,30],[-7,7],[-16,13],[-25,21]],
  [[2,24],[13,7],[28,-5],[43,-19]],
  [[-6,18],[-13,13],[-16,24]],
  [[7,14],[17,11],[20,19]],
  [[-10,-9],[-4,-21],[-14,-40]],
  [[10,-11],[12,-24],[23,-39]],
 ];
 const materials:T.Material[]=[];
 const geometry:T.BufferGeometry[]=[];
 const skin=new T.MeshStandardMaterial({color:0xe4bb9f,roughness:.86});
 const hair=new T.MeshStandardMaterial({color:0x3d332f,roughness:.90});
 materials.push(skin,hair);
 const clothing=[0x8eada1,0xcfaa8c,0x9a99be,0xb8c38d,0x9faec4,0xbc8f8e,0x7e9d83,0xc5b496].map(color=>{
   const m=new T.MeshStandardMaterial({color,roughness:.88});materials.push(m);return m;
 });
 const ballGeo=new T.SphereGeometry(1,12,9),limbGeo=new T.CapsuleGeometry(.065,.40,3,7);
 geometry.push(ballGeo,limbGeo);
 const add=(group:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{
   const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;
   group.add(mesh);return mesh;
 };
 const models:{root:T.Group;arms:T.Group[];legs:T.Group[];path:T.Vector3[];progress:number;speed:number;rest:boolean;offset:number}[]=[];
 for(let i=0;i<14;i++){
   const root=new T.Group();scene.add(root);bodies.push(root);
   root.scale.setScalar(.87+(i%4)*.09);
   const top=clothing[i%clothing.length];
   add(root,ballGeo,top,0,1.02,0,.29,.41,.22);
   add(root,ballGeo,skin,0,1.66,0,.29,.31,.27);
   add(root,ballGeo,hair,0,1.87,-.045,.30,.145,.28);
   const arms:T.Group[]=[],legs:T.Group[]=[];
   for(const side of [-1,1]){
     const arm=new T.Group();arm.position.set(side*.29,1.25,0);root.add(arm);
     add(arm,limbGeo,top,0,-.21,0,1,1,1);arms.push(arm);
     const leg=new T.Group();leg.position.set(side*.13,.65,0);root.add(leg);
     add(leg,limbGeo,clothing[(i+3)%clothing.length],0,-.22,0,1,.9,1);legs.push(leg);
   }
   // Autonomous visitors use multiple public paths, not identical synchronized loops.
   const path=routes[i%routes.length].map(p=>new T.Vector3(p[0]*scale,.075,p[1]*scale));
   const rest=i>=11;
   if(rest){root.position.set((i-12)*10*scale,.075,(i%2?12:22)*scale);root.rotation.y=.5}
   else root.position.copy(path[0]);
   models.push({root,arms,legs,path,progress:(i%4)*.33,speed:.65+(i%5)*.16,rest,offset:i*1.36});
 }
 function update(dt:number,elapsed:number){
  for(const p of models){
   if(p.rest){
     p.arms[0].rotation.x=-.35;p.arms[1].rotation.x=-.35;
     p.legs.forEach(leg=>leg.rotation.x=-1.05);
     p.root.position.y=.075+Math.sin(elapsed*.5+p.offset)*.012;
     continue;
   }
   const points=p.path,length=points.length;
   if(length<2)continue;
   p.progress+=dt*p.speed/9;
   const pathPosition=p.progress%(2*(length-1));
   const mirrored=pathPosition>length-1?2*(length-1)-pathPosition:pathPosition;
   const n=Math.min(length-2,Math.floor(mirrored)),t=mirrored-n;
   const a=points[n],b=points[n+1];
   p.root.position.lerpVectors(a,b,t);
   const forward=pathPosition>length-1?-1:1;
   p.root.rotation.y=Math.atan2((b.x-a.x)*forward,(b.z-a.z)*forward);
   const sway=Math.sin(elapsed*5.0+p.offset)*.48;
   p.arms[0].rotation.x=sway;p.arms[1].rotation.x=-sway;
   p.legs[0].rotation.x=-sway;p.legs[1].rotation.x=sway;
   p.root.position.y=.075+Math.abs(Math.sin(elapsed*5+p.offset))*.05;
  }
 }
 return {update,count:models.length,dispose(){bodies.forEach(x=>scene.remove(x));geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())}};
}
