"use client";
import {useEffect,useRef,useState} from "react";
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {createGardenV3Residents} from "./garden-v3-residents";
import {Chibi} from "@/features/wellness/walk/walk-chibi";
import {avatarOf} from "@/features/wellness/space-avatars";

export type GardenRoom="temple"|"church"|"cathedral"|"meditation";
const EXPAND=1.6;
const SITES=([
 {id:"temple",name:"불당",x:-34,z:-19,yaw:-2.10,scale:.64},
 {id:"church",name:"교회",x:-13,z:-37,yaw:-2.81,scale:.59},
 {id:"cathedral",name:"성당",x:17,z:-36,yaw:2.71,scale:.56},
 {id:"meditation",name:"명상룸",x:36,z:-12,yaw:1.92,scale:.66},
] as {id:GardenRoom;name:string;x:number;z:number;yaw:number;scale:number}[]).map(site=>({...site,x:site.x*EXPAND,z:site.z*EXPAND}));
const START=new T.Vector3(0,.08,29*EXPAND);
const HOUSE_ASSET=(id:GardenRoom)=>"/wellness/v3/"+id+".glb";
const PALETTE={sage:0x839a79,moss:0x56744f,forest:0x345c45,soil:0xbdb293,sand:0xd7c5a1,stone:0xccc8b8};

function prepareVillage(canvas:HTMLCanvasElement,enter:(id:GardenRoom)=>void,onReady:()=>void,onFail:(message:string)=>void){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<700?1.2:1.65));
 renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.06;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;

 const scene=new T.Scene();
 scene.background=new T.Color("#bbd4d2");
 scene.fog=new T.Fog("#bbd4d2",155,390);
 const camera=new T.PerspectiveCamera(54,1,.2,520);
 camera.position.set(8,15,71);
 const controls=new OrbitControls(camera,canvas);
 controls.enableDamping=true;controls.dampingFactor=.06;
 controls.enablePan=false;
 controls.minDistance=8;controls.maxDistance=215;
 controls.minPolarAngle=.23;controls.maxPolarAngle=1.32;
 controls.target.set(0,1.5,36);
 controls.update();
 scene.add(new T.HemisphereLight("#f4f0da","#536947",1.85));
 const sun=new T.DirectionalLight("#ffe6bc",2.45);
 sun.position.set(-31,64,42);
 sun.castShadow=true;
 sun.shadow.mapSize.set(window.innerWidth<700?1024:2048,window.innerWidth<700?1024:2048);
 Object.assign(sun.shadow.camera,{left:-150,right:150,top:150,bottom:-150,near:1,far:250});
 sun.shadow.bias=-.00018;sun.shadow.normalBias=.055;
 scene.add(sun,sun.target);
 const fill=new T.DirectionalLight("#bbdbd9",.75);fill.position.set(28,20,-33);scene.add(fill);

 const owned: T.Object3D[]=[];
 const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
 const mat=(color:number,roughness=.88)=>{const m=new T.MeshStandardMaterial({color,roughness});materials.add(m);return m};
 const grass=mat(PALETTE.sage),water=mat(0x6aaca8,.17),stone=mat(PALETTE.stone),
       paving=mat(PALETTE.sand),trunk=mat(0x766348),leaf=mat(PALETTE.forest),
       leafAlt=mat(PALETTE.moss),flower=[mat(0xf2ddb1),mat(0xe9bcc9),mat(0xffffe7),mat(0xc9d7a7)];
 const mesh=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=scene)=>{
   geometry.add(g);const o=new T.Mesh(g,m);o.position.set(x,y,z);o.receiveShadow=true;parent.add(o);return o;
 };
 const ground=mesh(new T.CircleGeometry(158,112),grass,0,-.16,-6);
 ground.rotation.x=-Math.PI/2;
 const edge=mesh(new T.CylinderGeometry(145,145,.38,112),stone,0,-.29,-6);
 edge.receiveShadow=true;
 const trail=(a:T.Vector3,b:T.Vector3,width=1.32)=>{
   const delta=new T.Vector3().subVectors(b,a),length=delta.length();
   const seg=mesh(new T.BoxGeometry(width,.055,length),paving,(a.x+b.x)/2,-.065,(a.z+b.z)/2);
   seg.rotation.y=Math.atan2(delta.x,delta.z);
   return seg;
 };
 const center=new T.Vector3(0,0,1*EXPAND);
 const fork=new T.Vector3(0,0,-12*EXPAND);
 trail(START,center,2.5);trail(center,fork,2.6);
 for(const s of SITES){
   const turn=new T.Vector3(s.x*.62,0,s.z*.62);
   const door=new T.Vector3(s.x-Math.sin(s.yaw)*7.3,0,s.z-Math.cos(s.yaw)*7.3);
   trail(fork,turn,1.85);trail(turn,door,1.85);
   const round=mesh(new T.CylinderGeometry(6.3,6.3,.055,56),stone,s.x,-.09,s.z);
   round.receiveShadow=true;
 }
 const plaza=mesh(new T.CylinderGeometry(14.2,14.2,.065,64),paving,0,-.09,1*EXPAND);
 plaza.receiveShadow=true;
 // Meaningful natural landmarks; not a row of destination selector buttons.
 const pond=new T.Mesh(new T.CircleGeometry(9.3,64),water);
 pond.rotation.x=-Math.PI/2;pond.scale.set(1.4,.92,1);pond.position.set(-22,-.04,16);
 scene.add(pond);geometry.add(pond.geometry);
 for(let i=0;i<34;i++){
   const t=i/34*Math.PI*2;
   const x=-22+Math.cos(t)*13.5,z=16+Math.sin(t)*9.6;
   const rock=mesh(new T.DodecahedronGeometry(.45,0),stone,x,-.01,z);
   rock.scale.set(.75+(i%3)*.24,.40,.85);rock.rotation.y=t;
 }
 const wishing=mesh(new T.DodecahedronGeometry(1.9,1),stone,27,1.45,14);
 wishing.scale.set(.85,1.24,.65);wishing.castShadow=true;
 const wishingBase=mesh(new T.CylinderGeometry(2.3,2.55,.36,9),paving,27,.08,14);
 wishingBase.castShadow=true;

 // Instanced trees and path flowers keep the scene visually full without hundreds of draw calls.
 const count=150,geomStem=new T.CylinderGeometry(.22,.35,3.6,7),geomCrown=new T.ConeGeometry(2.45,7.0,8);
 const stems=new T.InstancedMesh(geomStem,trunk,count);
 const canopy=new T.InstancedMesh(geomCrown,leaf,count);
 geometry.add(geomStem);geometry.add(geomCrown);
 const dummy=new T.Object3D();let placed=0,attempt=0;
 const random=(()=>{let n=811;return()=>{n=n*16807%2147483647;return (n-1)/2147483646}})();
 const nearPath=(x:number,z:number)=> {
   if(Math.hypot(x,z-2)<16||Math.hypot(x+22,z-16)<18)return true;
   if(Math.hypot(x-27,z-14)<10)return true;
   if(SITES.some(s=>Math.hypot(s.x-x,s.z-z)<18))return true;
   if(Math.abs(x)<7&&z>-22&&z<58)return true;
   return false;
 };
 while(placed<count&&attempt++<5000){
   const x=(random()-.5)*255,z=(random()-.5)*240-5;
   if(nearPath(x,z)||Math.hypot(x,z+6)>132)continue;
   const scl=.7+random()*.9;
   dummy.position.set(x,1.8*scl,z);dummy.scale.set(scl,scl,scl);
   dummy.rotation.y=random()*6.28;dummy.updateMatrix();stems.setMatrixAt(placed,dummy.matrix);
   dummy.position.y=5.8*scl;dummy.rotation.y=random()*6.28;dummy.updateMatrix();canopy.setMatrixAt(placed,dummy.matrix);
   placed++;
 }
 stems.count=canopy.count=placed;stems.castShadow=true;canopy.castShadow=true;scene.add(stems,canopy);
 const flowers=new T.InstancedMesh(new T.DodecahedronGeometry(.25,0),flower[0],500);
 geometry.add(flowers.geometry);
 for(let i=0;i<500;i++){
   const a=random()*Math.PI*2,r=14+random()*61;
   const x=Math.sin(a)*r,z=Math.cos(a)*r;
   dummy.position.set(x,.1,z);dummy.rotation.set(random(),random()*6,0);
   dummy.scale.setScalar(.5+random()*1.4);dummy.updateMatrix();flowers.setMatrixAt(i,dummy.matrix);
 }
 scene.add(flowers);
 // Low benches look intentional on the winding paths.
 const benchWood=mat(0x876d51),benchLeg=mat(0x59604c);
 for(const [x,z,yaw] of [[-4,21,.32],[13,-8,-.6],[-40,-9,.5],[36,-9,-.7]]){
   const group=new T.Group();group.position.set(x,0,z);group.rotation.y=yaw;scene.add(group);
   mesh(new T.BoxGeometry(2.8,.19,.62),benchWood,0,.55,0,group);
   mesh(new T.BoxGeometry(2.8,.72,.14),benchWood,0,.96,-.30,group);
   for(const j of [-1,1])mesh(new T.BoxGeometry(.16,.53,.5),benchLeg,j*1.05,.26,0,group);
 }

 // Character arrives at the garden before choosing a building.
 const player=new T.Group();player.position.copy(START);scene.add(player);
 // Use the same recognizable Chibi character as in the original V2.
 const playerDef=avatarOf("haneul");
 const playerChibi=playerDef?new Chibi(playerDef.id,playerDef):null;
 if(playerChibi){playerChibi.root.scale.setScalar(1.22);player.add(playerChibi.root)}

 const residents=createGardenV3Residents(scene,EXPAND);
 const loader=new GLTFLoader();
 let dead=false,frames=0,readyCount=0,travel:{id:GardenRoom;points:T.Vector3[];index:number}|null=null;
 let follow=false,clock=new T.Clock();
 // Clicking a visible building (not only its HUD button) starts the same path.
 const raycaster=new T.Raycaster();
 const cursor=new T.Vector2();
 let downX=0,downY=0;
 const pointerDown=(e:PointerEvent)=>{downX=e.clientX;downY=e.clientY};
 const pointerUp=(e:PointerEvent)=>{
   if(travel||Math.hypot(e.clientX-downX,e.clientY-downY)>8)return;
   const bounds=canvas.getBoundingClientRect();
   cursor.set((e.clientX-bounds.left)/bounds.width*2-1,-(e.clientY-bounds.top)/bounds.height*2+1);
   raycaster.setFromCamera(cursor,camera);
   const visible=Array.from(houses.values());
   const hits=raycaster.intersectObjects(visible,true);
   for(const hit of hits){
     for(const [id,root] of houses){
       let n:T.Object3D|null=hit.object;
       while(n){
         if(n===root){choose(id);return}
         n=n.parent;
       }
     }
   }
 };
 canvas.addEventListener("pointerdown",pointerDown);
 canvas.addEventListener("pointerup",pointerUp);
 const houses=new Map<GardenRoom,T.Group>();
 for(const site of SITES){
   loader.load(HOUSE_ASSET(site.id),gltf=>{
     if(dead){gltf.scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});return}
     const root=gltf.scene;
     root.position.set(site.x,0,site.z);
     root.rotation.y=site.yaw;
     root.scale.setScalar(site.scale);
     root.traverse(obj=>{if(obj instanceof T.Mesh){obj.castShadow=true;obj.receiveShadow=true}});
     scene.add(root);owned.push(root);houses.set(site.id,root);
     readyCount++;
     if(readyCount===4)onReady();
   },undefined,()=>{if(!dead)onFail("건물 모델을 불러오지 못했습니다. 새로고침해 주세요.")});
 }
 const choose=(id:GardenRoom)=>{
   if(dead||readyCount!==4||travel)return false;
   const site=SITES.find(s=>s.id===id)!;
   const door=new T.Vector3(site.x-Math.sin(site.yaw)*7.3,.08,site.z-Math.cos(site.yaw)*7.3);
   travel={id,points:[new T.Vector3(0,.08,1*EXPAND),new T.Vector3(site.x*.62,.08,site.z*.62),door],index:0};
   follow=true;return true;
 };
 const resize=()=>{
   const b=canvas.getBoundingClientRect();if(!b.width||!b.height)return;
   renderer.setSize(b.width,b.height,false);camera.aspect=b.width/b.height;camera.updateProjectionMatrix();
 };
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const render=()=>{
   if(dead)return;frames=requestAnimationFrame(render);
   const dt=Math.min(.055,clock.getDelta());
   residents.update(dt,clock.elapsedTime);
   if(travel){
     const to=travel.points[travel.index];
     const delta=to.clone().sub(player.position);
     const d=delta.length(),step=dt*18;
     if(d<step){player.position.copy(to);travel.index++;
       if(travel.index===travel.points.length){
         const id=travel.id;travel=null;enter(id);return;
       }
     }else{
       delta.normalize();player.position.addScaledVector(delta,step);
       player.rotation.y=Math.atan2(delta.x,delta.z);
     }
     if(playerChibi){playerChibi.pose.walking=true;playerChibi.pose.seated=false;}

   }
   if(playerChibi){if(!travel)playerChibi.pose.walking=false;playerChibi.update(dt)}
   if(follow){
     const target=new T.Vector3(player.position.x,1.65,player.position.z);
     controls.target.lerp(target,Math.min(1,dt*2.8));
     const desired=target.clone().add(new T.Vector3(0,12,22));
     camera.position.lerp(desired,Math.min(1,dt*2));
   }
   controls.update();renderer.render(scene,camera);
 };
 render();
 return {
   choose,
   reset(){
     follow=false;camera.position.set(8,15,71);controls.target.set(0,1.5,36);controls.update();
   },
   dispose(){
     dead=true;cancelAnimationFrame(frames);observer.disconnect();
     canvas.removeEventListener("pointerdown",pointerDown);
     canvas.removeEventListener("pointerup",pointerUp);
     controls.dispose();residents.dispose();playerChibi?.dispose();
     for(const object of owned){
       object.traverse(o=>{if(o instanceof T.Mesh){
         o.geometry.dispose();
         for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();
       }});
       scene.remove(object);
     }
     for(const g of geometry)g.dispose();
     for(const m of materials)m.dispose();
     renderer.dispose();
   }
 };
}

type GardenApi=ReturnType<typeof prepareVillage>;
export default function GardenV3Village({onEnter,onClose}:{onEnter:(id:GardenRoom)=>void;onClose?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const api=useRef<GardenApi|null>(null);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [going,setGoing]=useState<GardenRoom|null>(null);
 useEffect(()=>{
   let live=true;
   const element=canvas.current;
   if(!element)return;
   try{
     api.current=prepareVillage(element,id=>{if(live)onEnter(id)},()=>{if(live)setReady(true)},reason=>{if(live)setError(reason)});
   }catch(err){setError("3D 정원을 시작할 수 없습니다: "+String(err))}
   return()=>{live=false;api.current?.dispose();api.current=null};
 },[onEnter]);
 const choose=(id:GardenRoom)=>{
   if(!ready||going)return;
   if(api.current?.choose(id))setGoing(id);
 };
 return <main style={{position:"fixed",inset:0,background:"#bbd4d2",overflow:"hidden",fontFamily:"Pretendard,system-ui,sans-serif"}}>
   <canvas ref={canvas} style={{width:"100%",height:"100%",display:"block",touchAction:"none",cursor:"grab"}} aria-label="넓은 마음정원 속 네 건물. 마우스나 손가락으로 둘러볼 수 있습니다."/>
   <header style={{position:"absolute",top:14,left:14,right:14,display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:8,pointerEvents:"none"}}>
     <div style={{borderRadius:16,background:"rgba(252,249,237,.93)",padding:"13px 17px",boxShadow:"0 5px 24px #12382420",pointerEvents:"auto"}}>
       <div style={{fontSize:11,letterSpacing:1,color:"#527361"}}>마음정원 V3 · 12월 28일 NPC 복원판</div>
       <h1 style={{fontSize:22,color:"#294936",margin:"4px 0 0"}}>마음정원</h1>
       <div style={{fontSize:12,color:"#52705a",marginTop:5}}>{going?"선택한 공간까지 걸어가고 있어요.":"입구에서 NPC 캐릭터 14명을 가까이 볼 수 있습니다."}</div>
     </div>
     {onClose
       ? <button type="button" onClick={onClose} style={{background:"rgba(252,249,237,.93)",padding:"10px 12px",border:"1px solid #c4d1c2",borderRadius:11,color:"#355641",fontSize:12,pointerEvents:"auto",cursor:"pointer"}}>← 앱으로 돌아가기</button>
       : <a href="/garden-v2-preview" style={{background:"rgba(252,249,237,.93)",padding:"10px 12px",borderRadius:11,textDecoration:"none",color:"#355641",fontSize:12,pointerEvents:"auto"}}>이전 V2 보기</a>}
   </header>
   <div style={{position:"absolute",bottom:14,left:12,right:12,display:"flex",flexDirection:"column",alignItems:"center",gap:8,pointerEvents:"none"}}>
     <div aria-live="polite" style={{padding:"8px 14px",borderRadius:99,background:"rgba(248,246,235,.90)",fontSize:12,color:error?"#a13f36":"#355640",boxShadow:"0 3px 20px #15382620"}}>
       {error||(!ready?"건물을 불러오는 중 · 주민 캐릭터는 이미 움직이고 있습니다.":going?"선택한 장소로 걸어가고 있습니다.":"산책하는 NPC 11명 · 쉬는 NPC 3명 · 불당에서 간단히 절하기")}
     </div>
     <nav aria-label="마음정원 건물 선택" style={{width:"min(630px,100%)",padding:10,borderRadius:17,background:"rgba(250,248,238,.94)",boxShadow:"0 5px 26px #13382638",display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:7,pointerEvents:"auto"}}>
       {SITES.map((s,i)=><button key={s.id} type="button" disabled={!ready||!!going} onClick={()=>choose(s.id)}
         style={{padding:"12px 4px",borderRadius:11,border:"1px solid #c9d7c6",background:going===s.id?"#e0e8d7":"#fffdf5",color:"#315540",fontSize:13,fontWeight:700,cursor:ready&&!going?"pointer":"default",opacity:!ready?.65:1}}>
           <span style={{display:"block",fontSize:21,marginBottom:4}}>{["🪷","⛪","🕍","🌿"][i]}</span>{s.name}
         </button>)}
     </nav>
   </div>
   <div style={{position:"absolute",right:12,top:116,background:"rgba(247,247,237,.91)",borderRadius:12,padding:"8px 10px",color:"#466450",fontSize:11,display:"flex",flexDirection:"column",gap:6}}>
     <span>건물 클릭: 걸어서 입장</span><span>드래그: 360° 둘러보기</span><span>휠·두 손가락: 확대/축소</span>
     <button type="button" onClick={()=>api.current?.reset()} style={{padding:7,border:"1px solid #c8d1c2",background:"#fffdf8",borderRadius:8,color:"#345440",cursor:"pointer"}}>정원 전체 보기</button>
   </div>
 </main>;
}