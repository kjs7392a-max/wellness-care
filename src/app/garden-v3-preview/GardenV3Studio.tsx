"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import GardenV3Village from "./GardenV3Village";
import {Chibi} from "@/features/wellness/walk/walk-chibi";
import {avatarOf} from "@/features/wellness/space-avatars";

type Space="temple"|"church"|"cathedral"|"meditation";
const ROOMS:{id:Space;name:string;detail:string}[]=[
  {id:"temple",name:"불당",detail:"불상 앞에서 잠시 머물고 절할 수 있는 공간"},
  {id:"church",name:"교회",detail:"원목 장의자·설교단·오르간·종탑"},
  {id:"cathedral",name:"성당",detail:"고딕 아치·대리석 제대·색유리"},
  {id:"meditation",name:"명상룸",detail:"원형 정원·천창·명상 방석·자연석"},
];
const asset=(p:string)=>"/wellness/v3/"+p+".glb";

type SceneApi={
  playBow():boolean;
  reset():void;
  exterior(on:boolean):void;
  dispose():void;
};

function createScene(
  canvas:HTMLCanvasElement,
  room:Space,
  onLoad:(loaded:string)=>void,
  onError:(message:string)=>void,
  onBowFinished:()=>void
):SceneApi{
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;

  const scene=new T.Scene();
  scene.background=new T.Color("#a9c5c3");
  const camera=new T.PerspectiveCamera(48,1,.15,200);
  camera.position.set(11,7,17);
  const controls=new OrbitControls(camera,canvas);
  controls.target.set(0,2.3,0);
  controls.enableDamping=true;
  controls.dampingFactor=.055;
  controls.enableZoom=true;
  controls.enableRotate=true;
  controls.enablePan=true;
  controls.minDistance=2;
  controls.maxDistance=42;
  controls.maxPolarAngle=Math.PI*.54;
  controls.update();

  scene.add(new T.HemisphereLight("#eaf2ed","#605243",2.1));
  const sun=new T.DirectionalLight("#ffefcf",3.2);
  sun.position.set(8,16,10);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:24,bottom:-24,near:1,far:70});
  sun.shadow.bias=-.00015;sun.shadow.normalBias=.025;
  scene.add(sun,sun.target);
  const bounce=new T.DirectionalLight("#d5e8fb",1.12);
  bounce.position.set(-8,8,-10);scene.add(bounce);
  const altarLight=new T.PointLight("#ffdab1",58,28,1.45);
  altarLight.position.set(0,7,-7);scene.add(altarLight);
  const ground=new T.Mesh(
    new T.PlaneGeometry(120,120),
    new T.MeshStandardMaterial({color:"#698b6b",roughness:1})
  );
  ground.rotation.x=-Math.PI/2;
  ground.position.y=-.21;
  ground.receiveShadow=true;
  scene.add(ground);
  const path=new T.Mesh(
    new T.CylinderGeometry(21,21,.04,72),
    new T.MeshStandardMaterial({color:"#d2c9ae",roughness:.93})
  );
  path.position.y=-.18;path.receiveShadow=true;scene.add(path);

  const loader=new GLTFLoader();
  const clock=new T.Clock();
  const resize=()=>{
    const b=canvas.getBoundingClientRect();
    if(!b.width||!b.height)return;
    renderer.setSize(b.width,b.height,false);
    camera.aspect=b.width/b.height;
    camera.updateProjectionMatrix();
  };
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();

  let destroyed=false,frame=0,mixer:T.AnimationMixer|null=null,action:T.AnimationAction|null=null;
  let templeChibi:Chibi|null=null,bowAge=-1;
  let actor:T.Object3D|null=null,building:T.Object3D|null=null;
  let roofs:T.Object3D[]=[];
  const destruct=(object:T.Object3D)=>{
    object.traverse(n=>{
      if(!(n instanceof T.Mesh))return;
      n.geometry.dispose();
      for(const mat of Array.isArray(n.material)?n.material:[n.material]){
        for(const value of Object.values(mat))if(value instanceof T.Texture)value.dispose();
        mat.dispose();
      }
    });
    scene.remove(object);
  };

  // Buildings are binary GLB exports from native Blender, not JS-generated boxes.
  loader.load(asset(room),gltf=>{
    if(destroyed){gltf.scene.traverse(n=>{if(n instanceof T.Mesh)n.geometry.dispose()});return}
    building=gltf.scene;scene.add(building);
    roofs=[];
    building.traverse(n=>{
      if(n.name.startsWith("ROOF_")){roofs.push(n);n.visible=false}
      if(n instanceof T.Mesh){
        n.castShadow=true;n.receiveShadow=true;
      }
    });
    onLoad("Blender 건축 모델");
  },undefined,err=>{
    if(!destroyed)onError("건물 GLB를 불러오지 못했습니다: "+String(err));
  });

  // Bring back the original cute character and the first, simple bow.
  if(room==="temple"){
    const def=avatarOf("haneul");
    if(!def)onError("기본 캐릭터를 찾지 못했습니다.");
    else{
      templeChibi=new Chibi(def.id,def);
      actor=templeChibi.root;
      actor.position.set(0,.08,4.4);
      actor.scale.setScalar(1.45);
      actor.rotation.y=Math.PI;
      scene.add(actor);
      onLoad("캐릭터 · 간단한 절하기");
    }
  }else loader.load(asset("devotee"),gltf=>{
    if(destroyed){gltf.scene.traverse(n=>{if(n instanceof T.Mesh)n.geometry.dispose()});return}
    actor=gltf.scene;
    actor.position.set(0,0,room==="cathedral"?6:room==="church"?5:4.4);
    actor.scale.setScalar(.91);
    actor.traverse(n=>{if(n instanceof T.Mesh){n.castShadow=true;n.receiveShadow=true}});
    scene.add(actor);
    if(gltf.animations.length){
      const clip=gltf.animations.find(a=>a.name==="FullProstration")??gltf.animations[0];
      mixer=new T.AnimationMixer(actor);
      action=mixer.clipAction(clip);
      action.clampWhenFinished=true;
      action.loop=T.LoopOnce;
      mixer.addEventListener("finished",()=>{if(!destroyed)onBowFinished()});
      onLoad("캐릭터 · 절하기");

    }else onError("캐릭터 GLB에 애니메이션 클립이 없습니다.");
  },undefined,err=>{
    if(!destroyed)onError("리깅 캐릭터를 불러오지 못했습니다: "+String(err));
  });

  const render=()=>{
    if(destroyed)return;
    frame=requestAnimationFrame(render);
    const dt=Math.min(clock.getDelta(),.06);
    if(mixer)mixer.update(dt);
    if(templeChibi){
      templeChibi.pose.seated=false;templeChibi.pose.walking=false;
      templeChibi.update(dt);
      if(bowAge>=0){
        bowAge+=dt;
        // One short original-style bow: upright, bend, upright.
        const progress=Math.min(1,bowAge/2.6);
        const bend=Math.sin(Math.PI*progress)**2;
        templeChibi.pose.simpleBow=bend;
        if(progress>=1){bowAge=-1;templeChibi.pose.simpleBow=0;onBowFinished()}
      }
    }
    controls.update();
    renderer.render(scene,camera);
  };
  render();

  return {
    playBow(){
      if(!actor)return false;
      if(room==="temple"&&templeChibi){
        bowAge=0;
        controls.target.set(0,1.4,4.4);
        camera.position.set(3.0,2.6,8.8);
        controls.update();
        return true;
      }
      if(!action||!mixer)return false;
      // The view must actually show the knees, head and both hands; a room-wide
      // shot makes even a correct motion essentially invisible.
      controls.target.set(actor.position.x,1.05,actor.position.z-.25);
      camera.position.set(actor.position.x+3.0,3.2,actor.position.z+4.7);
      controls.update();
      action.stop();action.reset();action.setEffectiveWeight(1);
      // One clear bow per click: no multi-step ritual controls or repeated loops.
      action.setEffectiveTimeScale(1.35);
      action.play();
      return true;
    },
    reset(){
      controls.target.set(0,2.3,0);
      camera.position.set(11,7,17);
      controls.update();
    },
    exterior(on){
      for(const n of roofs)n.visible=on;
      if(on){
        camera.position.set(23,17,30);
        controls.target.set(0,4,0);
      }else{
        camera.position.set(10,6,15);
        controls.target.set(0,2.2,0);
      }
      controls.update();
    },
    dispose(){
      destroyed=true;
      cancelAnimationFrame(frame);
      observer.disconnect();controls.dispose();
      if(mixer)mixer.stopAllAction();
      if(templeChibi){templeChibi.dispose();templeChibi=null}
      if(building)destruct(building);
      if(actor&&room!=="temple")destruct(actor);
      if(actor&&room==="temple")scene.remove(actor);
      ground.geometry.dispose();(ground.material as T.Material).dispose();
      path.geometry.dispose();(path.material as T.Material).dispose();
      renderer.dispose();
    }
  };
}

export default function GardenV3Studio({onClose}:{onClose?:()=>void}={}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<SceneApi|null>(null);
  // Outdoors is the entry point. Every visit begins in the common garden.
  const [space,setSpace]=useState<Space|null>(null);
  const enterSpace=useCallback((id:Space)=>setSpace(id),[]);
  const [loading,setLoading]=useState(true);
  const [loaded,setLoaded]=useState<string[]>([]);
  const [error,setError]=useState<string|null>(null);
  const [showRoof,setShowRoof]=useState(false);
  const [lastAction,setLastAction]=useState("");
  const [bowing,setBowing]=useState(false);
  const [bowCount,setBowCount]=useState(0);
  useEffect(()=>{
    const target=canvas.current;
    if(!target||!space)return;
    let live=true;
    const pieces=new Set<string>();
    setLoading(true);setError(null);setLoaded([]);setLastAction("");setBowing(false);setBowCount(0);
    try{
      stage.current=createScene(target,space,piece=>{
        if(!live)return;
        pieces.add(piece);
        setLoaded([...pieces]);
        if(pieces.size>=2)setLoading(false);
      },message=>{if(live){setError(message);setLoading(false)}},()=>{if(live){setBowing(false);setBowCount(n=>n+1);setLastAction("절을 마쳤습니다. 다시 절할 수 있습니다.")}});
    }catch(e){setError(String(e));setLoading(false)}
    return()=>{live=false;stage.current?.dispose();stage.current=null};
  },[space]);

  const bow=useCallback(()=>{
    const accepted=stage.current?.playBow();
    if(accepted)setBowing(true);
    setLastAction(accepted?"절하고 있습니다.":"캐릭터를 불러오지 못했습니다.");
  },[]);
  if(!space)return <GardenV3Village onEnter={enterSpace} onClose={onClose}/>;
  return <main style={{position:"fixed",inset:0,overflow:"hidden",background:"#d8e6dd",color:"#203b32",fontFamily:"Pretendard,system-ui,sans-serif"}}>
    <canvas ref={canvas} style={{width:"100%",height:"100%",display:"block",touchAction:"none",cursor:"grab"}} aria-label="Blender 3D 모델링 마음정원 V3. 드래그로 360도 회전하고 마우스 휠로 확대 축소합니다."/>
    <header style={{position:"absolute",top:16,left:16,right:16,display:"flex",justifyContent:"space-between",gap:12,alignItems:"start",pointerEvents:"none"}}>
      <div style={{background:"rgba(247,248,239,.94)",borderRadius:15,padding:"13px 18px",boxShadow:"0 5px 24px #16322530",pointerEvents:"auto"}}>
        <div style={{fontSize:11,letterSpacing:1.1,color:"#668075"}}>마음정원 · 새로운 3D 공간</div>
        <h1 style={{fontSize:21,margin:"4px 0"}}>마음정원 · V3 NPC 복원판</h1>
        <p style={{fontSize:12,margin:0,color:"#547163"}}>각 공간을 천천히 둘러보고 마음을 쉬어가세요.</p>
      </div>
      <button type="button" onClick={()=>{setSpace(null);setBowing(false)}} style={{pointerEvents:"auto",background:"rgba(247,248,239,.94)",border:"1px solid #c4d1c2",padding:"10px 13px",borderRadius:12,color:"#2e4b3c",fontSize:13,cursor:"pointer"}}>← 정원으로 돌아가기</button>
    </header>
    <aside style={{position:"absolute",top:132,left:16,width:"min(320px,calc(100vw - 32px))",maxHeight:"calc(100vh - 175px)",overflowY:"auto",background:"rgba(250,249,241,.95)",padding:14,borderRadius:18,boxShadow:"0 8px 35px #15342728"}}>
      <strong style={{fontSize:13}}>공간 안에서 머무르기</strong>
      <p style={{fontSize:13,marginTop:10,color:"#315440",fontWeight:700}}>{ROOMS.find(r=>r.id===space)?.name}</p>
      <p style={{fontSize:12,lineHeight:1.6,color:"#6c7c70"}}>{ROOMS.find(s=>s.id===space)?.detail}</p>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
        <button onClick={()=>{const next=!showRoof;setShowRoof(next);stage.current?.exterior(next)}} style={{border:"1px solid #bdc7b9",background:"white",borderRadius:10,padding:10,cursor:"pointer",color:"#294532"}}>{showRoof?"실내 보기":"건물 외관 보기"}</button>
        <button onClick={()=>stage.current?.reset()} style={{border:"1px solid #bdc7b9",background:"white",borderRadius:10,padding:10,cursor:"pointer",color:"#294532"}}>카메라 초기화</button>
      </div>
      {space==="temple"&&<div style={{marginTop:10,background:"#e7f0df",borderRadius:10,padding:9,fontSize:12,color:"#3c6045"}}>처음 캐릭터의 간단한 절 동작 · 절한 횟수: {bowCount}회</div>}
      {space==="meditation"&&<div style={{fontSize:12,marginTop:10,color:"#537264"}}>명상 공간 3D 모델을 360도 둘러볼 수 있습니다.</div>}
      <p aria-live="polite" style={{fontSize:11,lineHeight:1.7,color:error?"#a83731":"#60796b",marginBottom:0}}>
        {error??(loading?"3D 모델을 불러오는 중…":lastAction||"모델 로딩 완료 · 마우스로 자유롭게 둘러보세요.")}
      </p>
      <small style={{display:"block",fontSize:10,color:"#718678",marginTop:5}}>{loaded.join(" / ")}</small>
    </aside>
    {space==="temple"&&<div style={{position:"absolute",bottom:36,left:"50%",transform:"translateX(-50%)",width:"min(330px,calc(100vw - 32px))",zIndex:30,display:"flex",flexDirection:"column",alignItems:"center",gap:7}}>
      <button type="button" disabled={loading||bowing||!!error} onClick={bow} style={{width:"100%",padding:"15px 18px",border:"2px solid #ecf2e8",background:"#476d4f",borderRadius:18,color:"white",fontWeight:800,fontSize:18,boxShadow:"0 8px 28px #173b2566",cursor:loading||bowing?"default":"pointer",opacity:(loading||bowing)?0.75:1}}>
        {bowing?"🙏 절하는 중…":loading?"캐릭터 불러오는 중…":"🙏 절하기"}
      </button>
      <span style={{borderRadius:20,background:"rgba(248,247,238,.96)",color:"#3b6148",fontSize:12,padding:"5px 12px",boxShadow:"0 3px 16px #102d1822"}}>{bowing?"정면 카메라로 절 동작을 보여줍니다.":bowCount?bowCount+"회 절했습니다 · 다시 절할 수 있습니다.":"버튼을 누르면 캐릭터가 한 번 절합니다."}</span>
    </div>}
    <div style={{position:"absolute",bottom:14,right:16,background:"rgba(248,248,240,.92)",borderRadius:12,padding:"9px 12px",fontSize:11,pointerEvents:"none"}}>드래그로 둘러보기 · 휠로 확대·축소</div>
  </main>;
}
