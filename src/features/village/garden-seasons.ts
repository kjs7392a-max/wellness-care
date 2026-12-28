import * as T from "three";

/** Korea's calendar seasons; not a weather API or a guess about current snowfall. */
export type GardenSeason="spring"|"summer"|"autumn"|"winter";
export const SEASON_KO:Record<GardenSeason,string>={spring:"봄",summer:"여름",autumn:"가을",winter:"겨울"};
export function koreanSeason(date=new Date()):GardenSeason {
 const m=Number(new Intl.DateTimeFormat("en-US",{month:"numeric",timeZone:"Asia/Seoul"}).format(date));
 if(m>=3&&m<=5)return "spring";
 if(m>=6&&m<=8)return "summer";
 if(m>=9&&m<=11)return "autumn";
 return "winter";
}
type Entry={material:T.MeshStandardMaterial;geometry:T.BufferGeometry;object:T.Object3D};
export function decorateGardenSeason(
 scene:T.Scene,worldRoot:T.Group,season:GardenSeason,
 ground:T.MeshStandardMaterial,grass:T.MeshStandardMaterial,flowers:T.Group,
 trees:{x:number;z:number}[],
 random:()=>number,height:(x:number,z:number)=>number,
){
 const owned:Entry[]=[];
 const snow=season==="winter";
 const colors={
   spring:{sky:"#b9d9e8",fog:"#b9d9e8",ground:"#9db187",grass:"#8ca76c",sun:"#fff2dc"},
   summer:{sky:"#92c8d1",fog:"#92c8d1",ground:"#839e68",grass:"#648852",sun:"#fff2cb"},
   autumn:{sky:"#c3c6b6",fog:"#c3c6b6",ground:"#a99772",grass:"#a08b62",sun:"#ffe3b8"},
   winter:{sky:"#c8d7e2",fog:"#c8d7e2",ground:"#d7e0dd",grass:"#c4ceca",sun:"#eaf2ff"},
 }[season];
 scene.background=new T.Color(colors.sky);
 if(scene.fog instanceof T.Fog)scene.fog.color.set(colors.fog);
 ground.color.set(colors.ground);
 if(snow){ground.map=null;ground.needsUpdate=true}
 grass.color.set(colors.grass);
 flowers.visible=season==="spring"||season==="summer";
 // Existing paths, buildings, NPC routes, and all controls remain unchanged.
 const add=(geometry:T.BufferGeometry,material:T.MeshStandardMaterial,object:T.Object3D)=>{
   owned.push({geometry,material,object});worldRoot.add(object);
 };
 if(snow){
   // Soft snow over open ground with visible, bare walkways and plazas.
   const snowMaterial=new T.MeshStandardMaterial({color:"#f5f8f6",roughness:1,transparent:true,opacity:.96});
   const snowGeo=new T.SphereGeometry(1,7,4);
   const snowbanks=new T.InstancedMesh(snowGeo,snowMaterial,520);
   const dummy=new T.Object3D();let placed=0;
   for(let i=0;i<2500&&placed<520;i++){
     const x=(random()-.5)*110,z=37-random()*115;
     const nearPath=trees.some(p=>Math.hypot(x-p.x,z-p.z)<.8);
     if(Math.hypot(x,z-4)<8||nearPath)continue;
     dummy.position.set(x,height(x,z)-.035,z);
     dummy.scale.set(.42+random()*.8,.027+random()*.05,.40+random()*.82);
     dummy.rotation.set(0,random()*6.28,0);dummy.updateMatrix();
     snowbanks.setMatrixAt(placed++,dummy.matrix);
   }
   snowbanks.count=placed;snowbanks.receiveShadow=true;add(snowGeo,snowMaterial,snowbanks);
   // Scattered white winter-capped crowns make the existing red maples read as winter.
   const crownGeo=new T.SphereGeometry(1,10,6);
   const crownMaterial=new T.MeshStandardMaterial({color:"#eef4f4",roughness:1});
   const caps=new T.InstancedMesh(crownGeo,crownMaterial,trees.length);
   for(let i=0;i<trees.length;i++){
     const p=trees[i],dummy2=new T.Object3D();
     dummy2.position.set(p.x,height(p.x,p.z)+3.6,p.z);
     dummy2.scale.set(2.1,.19,2.1);dummy2.updateMatrix();caps.setMatrixAt(i,dummy2.matrix);
   }
   caps.count=trees.length;add(crownGeo,crownMaterial,caps);
   // Slow snowflakes; use one low-cost point cloud.
   const positions=new Float32Array(110*3);
   for(let i=0;i<110;i++){positions[i*3]=(random()-.5)*80;positions[i*3+1]=3+random()*17;positions[i*3+2]=25-random()*83}
   const particleGeo=new T.BufferGeometry();particleGeo.setAttribute("position",new T.BufferAttribute(positions,3));
   const particles=new T.Points(particleGeo,new T.PointsMaterial({color:"#ffffff",size:.13,transparent:true,opacity:.8,depthWrite:false}));
   worldRoot.add(particles);
   return {season,label:SEASON_KO[season],update(dt:number){
     const attr=particleGeo.getAttribute("position") as T.BufferAttribute;
     for(let i=0;i<attr.count;i++){let y=attr.getY(i)-dt*(.35+(i%3)*.16);if(y<.1)y=13+(i%5);attr.setY(i,y)}
     attr.needsUpdate=true;
   },dispose(){
     worldRoot.remove(particles);particleGeo.dispose();(particles.material as T.Material).dispose();
     for(const v of owned){worldRoot.remove(v.object);v.geometry.dispose();v.material.dispose()}
   }};
 }
 if(season==="spring"){
   const geo=new T.SphereGeometry(.35,8,6);
   const material=new T.MeshStandardMaterial({color:"#eec4d0",roughness:1});
   const blossoms=new T.InstancedMesh(geo,material,trees.length*5);const d=new T.Object3D();
   trees.forEach((p,i)=>{for(let k=0;k<5;k++){
     const theta=(k/5)*Math.PI*2,distance=.6+random()*1.5;
     d.position.set(p.x+Math.cos(theta)*distance,height(p.x,p.z)+2.2+random()*2.5,p.z+Math.sin(theta)*distance);
     d.scale.setScalar(.55+random()*.6);d.updateMatrix();blossoms.setMatrixAt(i*5+k,d.matrix)
   }});
   add(geo,material,blossoms);
 }
 return {season,label:SEASON_KO[season],update(_dt:number){},dispose(){for(const v of owned){worldRoot.remove(v.object);v.geometry.dispose();v.material.dispose()}}};
}
