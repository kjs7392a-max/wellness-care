import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Chibi} from '../wellness/walk/walk-chibi';
import {createGardenResidents} from './garden-residents';
import {buildGardenInterior, type GardenBuilding} from './garden-architecture';
import {addGardenVillageDetails} from './garden-v2-landscape';
import {decorateGardenSeason,koreanSeason} from './garden-seasons';
import {wearGardenWinterClothes} from './garden-winter-clothes';
import {avatarOf} from '../wellness/space-avatars';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {freeFloor,freePath,cursorSeat,cursorPath} from './free-navigation';
import {floorPose} from './pose';
import {templePose} from './temple-pose';
import {ritualFor,templeRitual} from './temple-ritual';
import {destinationPath} from './destination-path';
import {dragOrbit,orbitOffset} from './camera-orbit';
import {SEATS,seatOf,roomAt,floorHeight,interiorEntry,toWorld,OUTDOOR_EDGES,type Seat,PLACES,START,NODES,EDGES,pathBetween,closestEdge,walkable,nearbyRoom,moveToward,distance,avatarModel,placeOf,type Point,type RoomId} from './navigation';
export interface VillageFrame{position:Point;moving:boolean;near:RoomId|null;destination:RoomId|null;remaining:number;room:RoomId|null;seat:string|null;posture:'standing'|'praying'|'bowing'|'sitting'|'seated'|'rising';landmark:'pond'|'wish-stone'|null;coinCount:number;templeActivity:'bowing'|'meditating'|null}
export interface LabelPoint{id:RoomId;x:number;y:number;visible:boolean;seat?:string}
export interface VillageStage{setViewFocus(focus:'avatar'|'altar'):void;resetView():void;templeAction(action:'bow'|'meditate'|'stop'):void;go(id:RoomId):void;visitLandmark(id:'pond'|'wish-stone'):void;tossCoin():void;pause():void;resume():void;setActive(on:boolean):void;canEnter(id:RoomId):boolean;enter(id:RoomId):void;sit(id:string):void;autoSeat():void;stand():void;exit():void;sitHere():void;manual(key:string,on:boolean):void;setAvatar(id:string):void;dispose():void}
export interface VillageEvents{frame(value:VillageFrame):void;labels(value:LabelPoint[]):void;loading(done:number,total:number):void;ready():void;error():void}
export function createVillage(canvas:HTMLCanvasElement,events:VillageEvents,avatarId='haneul',opts:{pilotVillage?:boolean}={}):VillageStage{
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:opts.pilotVillage?'high-performance':'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,opts.pilotVillage?2:1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=opts.pilotVillage?1.12:.95;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.setClearColor('#829aa0');
 const scene=new T.Scene();scene.background=new T.Color('#829aa0');scene.fog=new T.Fog('#829aa0',opts.pilotVillage?160:65,opts.pilotVillage?400:145);const camera=new T.PerspectiveCamera(opts.pilotVillage?54:48,1,.1,opts.pilotVillage?550:200);
 scene.add(new T.HemisphereLight('#e8e5d5','#3f5143',1.65));const sun=new T.DirectionalLight('#ffdfad',2.5);sun.position.set(-32,55,25);sun.castShadow=true;sun.shadow.mapSize.set(opts.pilotVillage?3072:2048,opts.pilotVillage?3072:2048);Object.assign(sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:150});sun.shadow.normalBias=opts.pilotVillage?.035:.06;sun.shadow.bias=-.00018;sun.shadow.radius=opts.pilotVillage?2.7:1;
 scene.add(sun,sun.target);
 if(opts.pilotVillage){
   // Directional and ambient fill reveal wood grain, stone joints, and sculpted metal.
   const bounce=new T.DirectionalLight('#c8d9da',.62);
   bounce.position.set(25,18,-28);scene.add(bounce);
   const horizon=new T.AmbientLight('#e9e1d0',.28);scene.add(horizon);
 }
 // Preview only: enlarge the world *around* the existing-size characters.
 // This includes actual building meshes, interiors, paths, foliage and seat geometry.
 const villageScale=opts.pilotVillage?2.35:1;
 const villageHeightScale=opts.pilotVillage?1.18:1;
 // Expand the footprint, not the height of pews, doors and furniture.
 const worldRoot=new T.Group();worldRoot.scale.set(villageScale,villageHeightScale,villageScale);scene.add(worldRoot);
 if(opts.pilotVillage){Object.assign(sun.shadow.camera,{left:-125,right:125,top:125,bottom:-125,far:350});sun.shadow.camera.updateProjectionMatrix();}
 const pmrem=new T.PMREMGenerator(renderer),envScene=new RoomEnvironment(),env=pmrem.fromScene(envScene,.04);scene.environment=env.texture;scene.environmentIntensity=opts.pilotVillage?.58:.32;envScene.dispose();pmrem.dispose();
 const resources=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>(),roots:T.Object3D[]=[];
 const material=(color:string,roughness=.9)=>{const m=new T.MeshStandardMaterial({color,roughness});materials.add(m);return m};
 const add=(geometry:T.BufferGeometry,mat:T.Material,parent:T.Object3D=worldRoot)=>{resources.add(geometry);const mesh=new T.Mesh(geometry,mat);parent.add(mesh);mesh.receiveShadow=true;return mesh};
 let seed=905;const random=()=>{seed=seed*16807%2147483647;return (seed-1)/2147483646};
 function grain(base:string,repeat:number){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d')!;g.fillStyle=base;g.fillRect(0,0,256,256);for(let i=0;i<15000;i++){g.globalAlpha=.08+random()*.16;g.fillStyle=i%2?'#e6ddbc':'#243429';const s=.5+random()*2;g.fillRect(random()*256,random()*256,s,s)}g.globalAlpha=1;const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(repeat,repeat);tex.anisotropy=4;textures.add(tex);return tex}
 const groundMat=material('#bbbd9b');groundMat.map=grain('#596446',65);const groundGeo=new T.PlaneGeometry(190,190,80,80);groundGeo.rotateX(-Math.PI/2);groundGeo.translate(0,-.065,-10);const gp=groundGeo.getAttribute('position');
 const height=(x:number,z:number)=>T.MathUtils.smoothstep(closestEdge({x,z}).distance,6,20)*(1.1+Math.sin(x*.05)*Math.cos(z*.09)*.8);
 for(let i=0;i<gp.count;i++)gp.setY(i,height(gp.getX(i),gp.getZ(i))-.065);groundGeo.computeVertexNormals();add(groundGeo,groundMat);
 const pathMat=material('#e1d5b8');pathMat.map=grain('#a89f85',1);pathMat.bumpMap=pathMat.map;pathMat.bumpScale=.025;
 for(const [a,b]of OUTDOOR_EDGES){const p=NODES[a],q=NODES[b],d=distance(p,q),dx=(q.x-p.x)/d,dz=(q.z-p.z)/d,w=1.8;const vs=[p.x-dz*w,.015,p.z+dx*w,p.x+dz*w,.015,p.z-dx*w,q.x-dz*w,.015,q.z+dx*w,q.x+dz*w,.015,q.z-dx*w];const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,d/4,1,d/4],2));geo.setIndex([0,2,1,1,2,3]);geo.computeVertexNormals();add(geo,pathMat)}
 const plaza=add(new T.CircleGeometry(7,64),pathMat);plaza.rotation.x=-Math.PI/2;plaza.position.set(0,.02,4);
 const stoneMat=material('#8f9483'),dummy=new T.Object3D(),kerbGeo=new T.BoxGeometry(.45,.18,.32);resources.add(kerbGeo);const kerbs=new T.InstancedMesh(kerbGeo,stoneMat,1200);kerbs.castShadow=true;kerbs.receiveShadow=true;worldRoot.add(kerbs);let ki=0;
 for(const [a,b]of OUTDOOR_EDGES){const p=NODES[a],q=NODES[b],len=distance(p,q),dx=(q.x-p.x)/len,dz=(q.z-p.z)/len;for(let t=0;t<len;t+=.55)for(const side of [-1,1]){const x=p.x+dx*t-dz*2*side,z=p.z+dz*t+dx*2*side;if(distance({x,z},NODES.plaza)<7||ki>=1200)continue;dummy.position.set(x,.04,z);dummy.rotation.set(0,Math.atan2(dx,dz)+Math.PI/2,0);dummy.scale.set(1,1,1);dummy.updateMatrix();kerbs.setMatrixAt(ki++,dummy.matrix)}}kerbs.count=ki;
 // A quiet pond sits clear of the walking network.
 const pondMat=material('#526d65',.16);pondMat.metalness=.25;const pond=add(new T.CircleGeometry(3.7,48),pondMat);pond.rotation.x=-Math.PI/2;pond.scale.set(1,1.25,1);pond.position.set(opts.pilotVillage?-6.6:-12,.04,opts.pilotVillage?11.4:14);
 const rockGeo=new T.DodecahedronGeometry(1,1);resources.add(rockGeo);const pondRocks=new T.InstancedMesh(rockGeo,stoneMat,30);worldRoot.add(pondRocks);for(let i=0;i<30;i++){const a=i/30*Math.PI*2;dummy.position.set((opts.pilotVillage?-6.6:-12)+Math.cos(a)*3.9,.12,(opts.pilotVillage?11.4:14)+Math.sin(a)*4.8);dummy.scale.set(.4+random()*.3,.22+random()*.14,.4+random()*.25);dummy.rotation.set(random(),random()*6,random());dummy.updateMatrix();pondRocks.setMatrixAt(i,dummy.matrix)}
 const grassMat=material('#738053'),bladeGeo=new T.ConeGeometry(.035,.3,3);resources.add(bladeGeo);const grass=new T.InstancedMesh(bladeGeo,grassMat,3600);worldRoot.add(grass);let gi=0;
 for(let i=0;i<3600;i++){const x=(random()-.5)*105,z=35-random()*100;if(walkable({x,z})||PLACES.some(p=>distance(p.position,{x,z})<9))continue;dummy.position.set(x,height(x,z)+.08,z);dummy.scale.setScalar(.6+random()*.8);dummy.rotation.set(0,random()*6,0);dummy.updateMatrix();grass.setMatrixAt(gi++,dummy.matrix)}grass.count=gi;

 // ---- 마음정원 마을: 경관 요소. 건물 모델/충돌/좌석은 변경하지 않는다. ----
 const pathFlowerColors=['#f7e6a5','#d7b6ca','#fff3dc','#b9caa2','#e3ab82'];
 const flowers=new T.Group();worldRoot.add(flowers);
 const flowerMats=pathFlowerColors.map(c=>material(c));
 const stemMat=material('#55744b'),leafMat=material('#799463'),woodMat=material('#72553a');
 const petalGeo=new T.SphereGeometry(.16,7,5),stemGeo=new T.CylinderGeometry(.018,.025,.34,5);
 const leafGeo=new T.SphereGeometry(.13,6,4);
 for(let i=0;i<210;i++){
  const [a,b]=OUTDOOR_EDGES[i%OUTDOOR_EDGES.length];
  const p=NODES[a],q=NODES[b],t=.06+random()*.88;
  const dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz)||1,side=i%2?1:-1;
  const spread=2.75+random()*1.8;
  const x=p.x+dx*t-side*dz/len*spread,z=p.z+dz*t+side*dx/len*spread;
  if(Math.hypot(x-(opts.pilotVillage?-6.6:-12),z-(opts.pilotVillage?11.4:14))<5.9||PLACES.some(r=>distance(r.position,{x,z})<8)||!freeFloor({x,z}))continue;
  const scale=.65+random()*.8;
  const holder=new T.Group();holder.position.set(x,height(x,z),z);holder.scale.setScalar(scale);flowers.add(holder);
  add(stemGeo,stemMat,holder).position.y=.17;
  add(leafGeo,leafMat,holder).position.set(.10,.17,0);
  const head=add(petalGeo,flowerMats[i%flowerMats.length],holder);head.position.y=.39;head.scale.set(1.3,.6,1.3);
 }
 // 동선을 방해하지 않는 정원 쉼터와 작은 벤치들.
 const benchLeg=material('#555a4d');
 for(const [x,z,angle] of [[-6,7,.5],[10,-5,-.7],[-15,-8,.3],[17,6,-.5]]){
  const group=new T.Group();group.position.set(x,.02,z);group.rotation.y=angle;worldRoot.add(group);
  const seat=add(new T.BoxGeometry(2.15,.18,.6),woodMat,group);seat.position.y=.55;seat.castShadow=true;
  const back=add(new T.BoxGeometry(2.15,.75,.14),woodMat,group);back.position.set(0,1,-.32);back.castShadow=true;
  for(const side of [-.78,.78]){const leg=add(new T.BoxGeometry(.12,.55,.42),benchLeg,group);leg.position.set(side,.27,0)}
 }
 // 소원 비석: 정원의 공용 명소. 특정 종교의 상징으로 한정하지 않는다.
 const wishStone=new T.Group();wishStone.position.set(opts.pilotVillage?5.7:7,0,opts.pilotVillage?6.2:8.1);worldRoot.add(wishStone);
 const pedestal=add(new T.CylinderGeometry(.95,1.15,.25,8),stoneMat,wishStone);pedestal.position.y=.13;
 const inscription=add(new T.DodecahedronGeometry(.9,1),material('#b3b1a1'),wishStone);inscription.position.y=1.10;inscription.scale.set(.88,1.35,.53);inscription.castShadow=true;
 const wishRing=add(new T.TorusGeometry(1.25,.035,5,40),material('#bfa670'),wishStone);wishRing.rotation.x=-Math.PI/2;wishRing.position.y=.04;
 // 연못에 동전을 던지면 물결이 퍼지는 짧은 시각 효과.
 const rippleMat=new T.MeshBasicMaterial({color:'#f6edcb',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false});materials.add(rippleMat);
 const rippleGeo=new T.RingGeometry(.92,1.01,64);resources.add(rippleGeo);
 const ripple=new T.Mesh(rippleGeo,rippleMat);ripple.rotation.x=-Math.PI/2;ripple.position.set(opts.pilotVillage?-6.6:-12,.08,opts.pilotVillage?11.4:14);ripple.visible=false;worldRoot.add(ripple);
 // 3D coin physically travels from the avatar to the pond instead of an invisible click.
 const coinGeo=new T.CylinderGeometry(.20,.20,.045,32);
 const coinMat=material('#f2c34f',.34);coinMat.metalness=.66;
 const flyingCoin=add(coinGeo,coinMat);
 flyingCoin.visible=false;
 const splashMat=new T.MeshBasicMaterial({color:'#dff7ff',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false});
 materials.add(splashMat);
 const splashGeo=new T.SphereGeometry(.16,14,9);resources.add(splashGeo);
 const splash=new T.Mesh(splashGeo,splashMat);splash.visible=false;
 splash.position.set(opts.pilotVillage?-6.6:-12,.14,opts.pilotVillage?11.4:14);worldRoot.add(splash);
 const ring2Geo=new T.RingGeometry(.54,.72,64);resources.add(ring2Geo);
 const ring2Mat=new T.MeshBasicMaterial({color:'#f9ffff',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false});materials.add(ring2Mat);
 const ring2=new T.Mesh(ring2Geo,ring2Mat);ring2.rotation.x=-Math.PI/2;
 ring2.position.set(splash.position.x,.12,splash.position.z);ring2.visible=false;worldRoot.add(ring2);
 let coinFlight=-1,coinStart=new T.Vector3(),coinEnd=new T.Vector3();
 let rippleAge=100;
 const disposeLandscape=opts.pilotVillage?addGardenVillageDetails(worldRoot,random,height):null;
 // Buildings and foliage are the exported Blender models, not procedural stand-ins.
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);const buildingRoots:T.Group[]=[];const newInteriors=new Map<RoomId,GardenBuilding>();let dead=false,active=true,loaded=0,ready=false,avatarGeneration=0;
 const track=(root:T.Object3D)=>{roots.push(root);root.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.castShadow=true;m.receiveShadow=true}})};
 const disposeRoot=(root:T.Object3D)=>{root.traverse(o=>{const m=o as T.Mesh;if(!m.isMesh)return;m.geometry.dispose();for(const mat of Array.isArray(m.material)?m.material:[m.material]){for(const v of Object.values(mat))if(v instanceof T.Texture)v.dispose();mat.dispose()}})};
 const asset=async(name:string)=>{const gltf=await loader.loadAsync('/wellness/village/'+name+'.glb');if(dead){disposeRoot(gltf.scene);throw Error('Disposed')}track(gltf.scene);loaded++;events.loading(loaded,9);return gltf.scene};
 const buildingPromises=PLACES.map(async p=>{
  let root:T.Group;
  if(opts.pilotVillage){
    const building=buildGardenInterior(p.id);
    newInteriors.set(p.id,building);
    root=building.root;
    loaded++;events.loading(loaded,9);
  }else{
    root=await asset(p.id);
  }
  root.position.set(p.position.x,0,p.position.z);root.rotation.y=p.yaw;
  root.userData.room=p.id;
  root.traverse(o=>{o.userData.room=p.id});
  worldRoot.add(root);buildingRoots.push(root);
  if(!opts.pilotVillage){
    const interiorLight=new T.PointLight('#ffd4a1',24,17,2);
    interiorLight.position.set(0,2.7,1);root.add(interiorLight);
  }
});
 const trees:[number,number][]=[[-12,28],[13,30],[-17,15],[19,14],[-38,-8],[-39,-29],[-26,-39],[-21,-49],[-2,-51],[9,-52],[27,-49],[36,-35],[44,-18],[43,5],[-36,8],[34,25]];
 const treePromise=Promise.all([asset('maple-gold'),asset('maple-red')]).then(models=>{
  // Existing GLB foliage and trunk use separate materials, so seasons tint leaves only.
  const season=koreanSeason(),palette={
    spring:['#f2bac8','#ebd1d7','#e6b5c4','#f1e1d2'],
    summer:['#477e45','#6ca056','#82b46b','#568e50'],
    autumn:['#b64b25','#e39e3a','#a63921','#e4b85c'],
    winter:['#e8ece9','#d6e3e0','#c6d8d4','#f4f5f0']
  }[season];
  let foliageIndex=0;
  for(const model of models)model.traverse(n=>{
    const mesh=n as T.Mesh;
    if(!mesh.isMesh)return;
    const seasonalMaterial=(original:T.Material)=>{
      if(!original.name.includes('Autumn foliage'))return original;
      const next=original.clone() as T.MeshStandardMaterial;
      next.color.set(palette[foliageIndex++%palette.length]);
      if(season==='winter'){next.transparent=true;next.opacity=.12;next.depthWrite=false}
      materials.add(next);
      return next;
    };
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(seasonalMaterial):seasonalMaterial(mesh.material);
  });
  for(let i=0;i<trees.length;i++){const root=models[i%2].clone(true),[x,z]=trees[i];root.position.set(x,height(x,z),z);root.rotation.y=i*1.73;root.scale.setScalar(opts.pilotVillage?.55+(i%3)*.08:.9+(i%3)*.12);worldRoot.add(root)}
  // The original sixteen trees looked sparse. A surrounding canopy creates depth,
  // while preserving walkable routes, the wishing pond, building yards and plazas.
  if(opts.pilotVillage){
   const placed:{x:number;z:number}[]=[];
   for(let i=0;i<850&&placed.length<68;i++){
    const x=(random()-.5)*100,z=32-random()*103,p={x,z};
    if(walkable(p)||distance(p,NODES.plaza)<11||distance(p,{x:-6.6,z:11.4})<9)continue;
    if(PLACES.some(site=>distance(p,site.position)<11)||placed.some(q=>distance(q,p)<3.5))continue;
    const root=models[placed.length%2].clone(true);
    root.position.set(x,height(x,z),z);
    root.rotation.y=random()*Math.PI*2;
    root.scale.setScalar(.55+random()*.32);
    worldRoot.add(root);placed.push(p);
   }
  }
 });
 const seasonal=opts.pilotVillage?decorateGardenSeason(scene,worldRoot,koreanSeason(),groundMat,grassMat,flowers,trees.map(([x,z])=>({x,z})),random,height,Array.from(newInteriors.entries()).map(([id,building])=>({id,roof:building.roof}))):null;
 const lampPromise=asset('garden-lamp').then(model=>{const positions:Point[]=[];for(const [a,b]of OUTDOOR_EDGES){const p=NODES[a],q=NODES[b],len=distance(p,q);for(let t=3;t<len-2;t+=9){const dx=(q.x-p.x)/len,dz=(q.z-p.z)/len;positions.push({x:p.x+dx*t-dz*2.4,z:p.z+dz*t+dx*2.4})}}for(const p of positions){const root=model.clone(true);root.position.set(p.x,0,p.z);worldRoot.add(root);const light=new T.PointLight('#ffd19a',2.4,5,2);light.position.set(p.x,1.1,p.z);worldRoot.add(light)}});
 const gatePromise=asset('garden-gate').then(root=>{root.position.set(0,0,26);worldRoot.add(root)});
 const residents=opts.pilotVillage?createGardenResidents(scene,villageScale,villageHeightScale):null;
 const person=new T.Group();person.position.set(START.x*villageScale,.08,START.z*villageScale);person.rotation.y=Math.PI;scene.add(person);let avatar:T.Group|null=null,mixer:T.AnimationMixer|null=null,walkAction:T.AnimationAction|null=null,idleAction:T.AnimationAction|null=null,avatarMoving=false;
 let gardenCharacter:Chibi|null=null;
 let disposePlayerWinterOutfit:(()=>void)|null=null;
 let sitAction:T.AnimationAction|null=null,seatedAction:T.AnimationAction|null=null,riseAction:T.AnimationAction|null=null,pose:ReturnType<typeof floorPose>|null=null,ritualPose:ReturnType<typeof templePose>|null=null,posture:VillageFrame['posture']='standing',postureTime=0,chosenSeat:Seat|null=null,pending:(()=>void)|null=null,targetSeat:Seat|null=null,turning=false;
 const cursorMat=new T.MeshBasicMaterial({color:'#fff1b6',transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide});materials.add(cursorMat);const cursorGeo=new T.RingGeometry(.43,.49,48);resources.add(cursorGeo);const cursorRing=new T.Mesh(cursorGeo,cursorMat);cursorRing.rotation.x=-Math.PI/2;cursorRing.visible=false;/* 위치 선택 링은 더 이상 장면에 추가하지 않는다. */let hovered:Seat|null=null;
 const seatMarkers:T.Mesh[]=[];const markerGeo=new T.RingGeometry(.42,.48,36);resources.add(markerGeo);
 for(const seat of SEATS){const mat=new T.MeshBasicMaterial({color:'#f5df9d',transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide});materials.add(mat);const marker=new T.Mesh(markerGeo,mat);marker.rotation.x=-Math.PI/2;marker.position.set(seat.point.x,floorHeight(seat.point)+.025,seat.point.z);marker.userData.seat=seat.id;marker.visible=false;scene.add(marker);seatMarkers.push(marker)}
 const avatarAbort=new AbortController();
 async function setAvatar(id:string,initial=false){
  const generation=++avatarGeneration;
  try {
   const def=avatarOf(id)??avatarOf('haneul');
   if(!def)throw new Error('Avatar not found');
   const next=new Chibi(def.id,def);
   if(dead||generation!==avatarGeneration){next.dispose();return}
   if(avatar){disposePlayerWinterOutfit?.();disposePlayerWinterOutfit=null;person.remove(avatar);gardenCharacter?.dispose();gardenCharacter=null;mixer?.stopAllAction();if(mixer)mixer.uncacheRoot(avatar);}
   gardenCharacter=next;avatar=next.root;
   if(opts.pilotVillage&&koreanSeason()==='winter')disposePlayerWinterOutfit=wearGardenWinterClothes(next,5);
   // 기존 마음정원과 같은 모델. 기존 마을 이동 경로·건물·상호작용은 보존.
   // Increase actual 3D avatar visibility beyond the earlier unseen adjustment.
   avatar.scale.setScalar(opts.pilotVillage?.95*1.3*1.3:.95);
   person.add(avatar);
   mixer=null;walkAction=null;idleAction=null;sitAction=null;seatedAction=null;riseAction=null;
   pose=null;ritualPose=null;avatarMoving=false;
   if(initial){loaded++;events.loading(loaded,9)}
  }catch{if(!dead)events.error()}
 }
 Promise.all([...buildingPromises,treePromise,lampPromise,gatePromise,setAvatar(avatarId,true)]).then(()=>{if(!dead){ready=true;events.ready()}}).catch(()=>{if(!dead)events.error()});
 let position:Point={...START},route:Point[]=[],index=0,moving=false,destination:RoomId|null=null,frame=0,last=performance.now(),lastReport=0,yaw=0,tilt=.42,zoom=5.2,dragging=false,didDrag=false,downX=0,downY=0,lastX=0,lastY=0;
 // Separate interactive camera orbit from avatar heading, so mouse drags cannot change walking controls.
 let orbitYaw=0,orbitTilt=.38,viewFocus:'avatar'|'altar'='avatar';
 const setViewFocus=(focus:'avatar'|'altar')=>{viewFocus=focus;orbitYaw=0;orbitTilt=.38};
 const resetView=()=>{viewFocus='avatar';orbitYaw=0;orbitTilt=.38;zoom=5.2};
 let landmark:'pond'|'wish-stone'|null=null,landmarkTarget:'pond'|'wish-stone'|null=null,coinCount=0;
 let templeActivity:VillageFrame['templeActivity']=null,templeActivityTime=0;
 const keys=new Set<string>();
 const remaining=()=>{let result=0,from=position;for(let i=index;i<route.length;i++){result+=distance(from,route[i]);from=route[i]}return result};
 const report=()=>events.frame({position:{...position},moving,near:nearbyRoom(position),destination,remaining:remaining(),room:roomAt(position),seat:chosenSeat?.id??targetSeat?.id??null,posture,landmark,coinCount,templeActivity});
 function play(action:T.AnimationAction|null,fade=.25){if(!action)return;for(const a of [walkAction,idleAction,sitAction,seatedAction,riseAction])if(a&&a!==action)a.fadeOut(fade);action.reset().fadeIn(fade).play()}
 function afterStanding(task:()=>void){if(posture==='standing'){task();return}pending=task;stand()}
 function travel(target:Point,id:RoomId|null,seat:Seat|null=null,followRoad=false){destination=id;route=followRoad&&id?destinationPath(position,id):freePath(position,target);index=0;moving=route.length>0;targetSeat=seat;turning=false;keys.clear();report()}
 function go(id:RoomId){
  templeActivity=null;templeActivityTime=0;
  if(!ready||!active)return;
  landmark=null;landmarkTarget=null;
  // 공간 이름만 선택하면 캐릭터가 직접 길을 따라 걷는다.
  // 바닥을 눌러 이동 위치를 지정하는 방식은 사용하지 않는다.
  const start=()=>{
   const entry=interiorEntry(id);
   const seats=SEATS.filter(seat=>seat.room===id);
   const selected=seats.sort((a,b)=>distance(entry,a.approach)-distance(entry,b.approach))[0]??null;
   const outdoor=destinationPath(position,id);
   const inside=selected?pathBetween(placeOf(id).door,selected.point):pathBetween(placeOf(id).door,entry);
   const path=[...outdoor,...inside].filter((point,i,all)=>i===0||distance(point,all[i-1])>.04);
   if(!path.length)return;
   route=path;index=0;moving=true;destination=id;
   chosenSeat=null;targetSeat=selected;turning=false;keys.clear();cursorRing.visible=false;
   posture='standing';postureTime=0;pending=null;
   report();
  };
  afterStanding(start);
 }
 function enter(id:RoomId){if(!canEnter(id))return;travel(interiorEntry(id),id);yaw=-placeOf(id).yaw;report()}
 function canEnter(id:RoomId){return ready&&active&&posture==='standing'&&!moving&&keys.size===0&&!roomAt(position)&&nearbyRoom(position)===id}
 function sitHere(){if(!ready||!active)return;const seat=cursorSeat(position);if(seat)chooseSeat(seat)}
 function chooseSeat(seat:Seat){afterStanding(()=>{const path=cursorPath(position,seat);if(!path.length)return;destination=roomAt(seat.point);route=path;index=0;moving=true;targetSeat=seat;turning=false;keys.clear();cursorRing.position.set(seat.point.x,seat.number?seat.hipHeight-.13:floorHeight(seat.point)+.035,seat.point.z);cursorRing.visible=false;report()})}
 function sit(id:string){
  templeActivity=null;templeActivityTime=0;
  const seat=seatOf(id);if(!ready||!active||!seat||roomAt(position)!==seat.room)return;
  position={...seat.point};route=[];index=0;moving=false;destination=seat.room;
  chosenSeat=seat;targetSeat=null;turning=false;keys.clear();cursorRing.visible=false;
  posture='seated';postureTime=0;pending=null;person.rotation.y=seat.yaw;
  report();
 }
 function autoSeat(){
  if(!ready||!active)return;
  const room=roomAt(position);
  if(!room)return;
  // 현재 인스턴스에서 점유 중인 자리(내가 사용 중인 자리 포함)를 제외한다.
  // 실시간 인원 서버와 연동되지 않았으므로 다른 이용자의 점유는 판별하지 못한다.
  const available=SEATS.filter(s=>s.room===room&&s.id!==chosenSeat?.id&&s.id!==targetSeat?.id);
  const selected=available.sort((a,b)=>distance(position,a.approach)-distance(position,b.approach))[0];
  if(selected)chooseSeat(selected);
 }
 function templeAction(action:'bow'|'meditate'|'stop'){
  if(!opts.pilotVillage||!ready||!active||roomAt(position)!=='temple'||!chosenSeat||moving||posture!=='seated')return;
  if(action==='stop'){templeActivity=null;templeActivityTime=0}
  else if(action==='bow'){templeActivity='bowing';templeActivityTime=0}
  else {templeActivity='meditating';templeActivityTime=0}
  report();
 }
 function stand(){
  templeActivity=null;templeActivityTime=0;if(posture==='standing'||posture==='rising')return;if(posture==='sitting'||posture==='praying'||posture==='bowing')return;posture='rising';postureTime=0;play(chosenSeat?.floor?idleAction:riseAction,chosenSeat?.floor?1.3:.25);report()}
 function visitLandmark(id:'pond'|'wish-stone'){
  if(!ready||!active)return;
  const target=id==='pond'?(opts.pilotVillage?{x:-2.4,z:11.4}:{x:-6.4,z:14.4}):(opts.pilotVillage?{x:3.5,z:6.2}:{x:5.8,z:7.8});
  const start=()=>{
   landmark=null;landmarkTarget=id;destination=null;
   chosenSeat=null;targetSeat=null;posture='standing';turning=false;keys.clear();
   route=freePath(position,target);
   index=0;moving=route.length>0;
   if(!moving){landmark=id;landmarkTarget=null}
   report();
  };
  afterStanding(start);
 }
 function tossCoin(){
  // A nearby visitor can throw even if landmark state lags one render frame.
  const pondCenter=opts.pilotVillage?{x:-6.6,z:11.4}:{x:-12,z:14};
  if(!ready||!active||!!roomAt(position)||(landmark!=='pond'&&distance(position,pondCenter)>9))return;
  if(coinFlight>=0)return;
  landmark='pond';
  coinCount+=1;
  coinFlight=0;
  coinStart.set(position.x,1.25,position.z);
  coinEnd.set(pondCenter.x,.10,pondCenter.z);
  flyingCoin.position.copy(coinStart);
  flyingCoin.visible=true;
  rippleAge=100;
  report();
 }
 function exit(){
  templeActivity=null;templeActivityTime=0;
  if(!roomAt(position)||!ready||!active)return;
  landmark=null;landmarkTarget=null;
  // 나갈 때에도 긴 길을 다시 걷지 않고 공간 선택 화면으로 돌아온다.
  position={...START};route=[];index=0;moving=false;destination=null;
  chosenSeat=null;targetSeat=null;turning=false;keys.clear();cursorRing.visible=false;
  posture='standing';postureTime=0;pending=null;
  report();
 }
 const pause=()=>{moving=false;keys.clear();cursorRing.visible=false;report()};
 const resize=()=>{const b=canvas.getBoundingClientRect();if(b.width<1||b.height<1)return;renderer.setSize(b.width,b.height,false);camera.aspect=b.width/b.height;camera.updateProjectionMatrix()};const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const raycaster=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0),hit=new T.Vector3();
 const down=(e:PointerEvent)=>{if(!ready||!active)return;didDrag=false;downX=lastX=e.clientX;downY=lastY=e.clientY;dragging=true;canvas.setPointerCapture(e.pointerId)};
 function hover(e:PointerEvent){hovered=null;cursorRing.visible=false;if(!ready||!active)return;const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),camera);
  const picked=raycaster.intersectObjects(buildingRoots,true)[0];
  if(picked){const fixed=SEATS.find(s=>distance(s.point,{x:picked.point.x,z:picked.point.z})<.6&&Math.abs(picked.point.y-(s.hipHeight-.15))<.6);if(fixed&&roomAt(position)===fixed.room){hovered=fixed}}
  if(!hovered){plane.constant=-floorHeight(position);if(!raycaster.ray.intersectPlane(plane,hit))return;const point={x:hit.x,z:hit.z};if(Math.abs(floorHeight(point)-hit.y)>.3||picked&&picked.distance<camera.position.distanceTo(hit)-.2)return;hovered=cursorSeat(point)}
  if(hovered){cursorRing.position.set(hovered.point.x,hovered.number?hovered.hipHeight-.13:floorHeight(hovered.point)+.035,hovered.point.z);cursorRing.visible=true;canvas.style.cursor='pointer'}else canvas.style.cursor='grab';
 }
 const pointerMove=(e:PointerEvent)=>{if(dragging){
    const dx=e.clientX-lastX,dy=e.clientY-lastY;
    if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)didDrag=true;
    if(didDrag){
      cursorRing.visible=false;hovered=null;
      if(opts.pilotVillage){
        orbitYaw-=dx*.009;
        orbitTilt=T.MathUtils.clamp(orbitTilt+dy*.006,-.18,1.05);
      }else{
        const orbit=dragOrbit({yaw,tilt,zoom},dx,dy);yaw=orbit.yaw;tilt=orbit.tilt;
      }
      canvas.style.cursor='grabbing';
    }
    lastX=e.clientX;lastY=e.clientY;
  }else canvas.style.cursor='grab'};
 const up=(e:PointerEvent)=>{dragging=false;if(!ready||!active||didDrag)return;
  // 바닥 클릭으로 이동 좌표를 지정하지 않는다. 건물 선택만 허용.
  const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),camera);
  const picked=raycaster.intersectObjects(buildingRoots,true)[0];
  if(picked?.object.userData.room&&!roomAt(position))go(picked.object.userData.room);
 };
 const cancelPointer=()=>{dragging=false;hovered=null;cursorRing.visible=false;canvas.style.cursor='grab'};const wheel=(e:WheelEvent)=>{if(e.ctrlKey||!active)return;e.preventDefault();zoom=T.MathUtils.clamp(zoom+e.deltaY*.008,opts.pilotVillage?3.5:3.5,opts.pilotVillage?14:12)};
 const keyName=(key:string)=>({w:'forward',ArrowUp:'forward',s:'back',ArrowDown:'back',a:'left',ArrowLeft:'left',d:'right',ArrowRight:'right'} as Record<string,string>)[key.length===1?key.toLowerCase():key];
 const keydown=(e:KeyboardEvent)=>{if(!active||!ready||e.metaKey||e.ctrlKey||e.altKey||(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable="true"]'))return;const key=keyName(e.key);if(key){e.preventDefault();if(posture!=='standing'){stand();return}keys.add(key);moving=false;route=[];index=0;destination=null;targetSeat=null;turning=false;pending=null}else if(e.key==='Escape')pause()};const keyup=(e:KeyboardEvent)=>{const key=keyName(e.key);if(key)keys.delete(key)};
 const blur=()=>pause(),visibility=()=>{if(document.hidden)pause()},lost=(e:Event)=>{e.preventDefault();pause();events.error()};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',cancelPointer);canvas.addEventListener('pointerleave',cancelPointer);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('webglcontextlost',lost);window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);document.addEventListener('visibilitychange',visibility);
 camera.position.set(0,opts.pilotVillage?10:4.3,START.z*villageScale+(opts.pilotVillage?18:zoom));camera.lookAt(0,1.6,START.z*villageScale-5);
 function draw(now:number){if(dead)return;const dt=Math.min((now-last)/1000,.06);last=now;if(active&&!document.hidden){let didMove=false;const before={...position};
  if(ready&&posture==='standing'&&keys.size){let x=0,z=0;if(keys.has('forward')){x+=Math.sin(yaw);z-=Math.cos(yaw)}if(keys.has('back')){x-=Math.sin(yaw);z+=Math.cos(yaw)}if(keys.has('left')){x-=Math.cos(yaw);z-=Math.sin(yaw)}if(keys.has('right')){x+=Math.cos(yaw);z+=Math.sin(yaw)}const length=Math.hypot(x,z);if(length){const next={x:position.x+x/length*dt*2.4,z:position.z+z/length*dt*2.4};if(freeFloor(next))position=next}}
  else if(ready&&posture==='standing'&&moving){while(index<route.length&&distance(position,route[index])<.06)index++;if(index>=route.length){moving=false;if(targetSeat)turning=true;if(landmarkTarget){landmark=landmarkTarget;landmarkTarget=null;report()}}else{const step=moveToward(position,route[index],dt,opts.pilotVillage?3.7:destination?9:4.5);position=step.point;if(step.done)index++}}
  if(opts.pilotVillage&&!roomAt(position)){
    const nearPond=distance(position,{x:-6.6,z:11.4})<8.7;
    const nearStone=distance(position,{x:5.7,z:6.2})<7.3;
    landmark=nearPond?'pond':nearStone?'wish-stone':null;
  }else if(opts.pilotVillage&&roomAt(position)){landmark=null}
  // PR #9 original temple interaction: one uncomplicated 3.5 second bow.
  // Do not run the later 10.6 second full-prostration timeline.
  let originalBow=0;
  if(opts.pilotVillage&&roomAt(position)==='temple'&&posture==='seated'&&templeActivity==='bowing'){
    templeActivityTime+=dt;
    const phase=Math.min(1,templeActivityTime/3.5);
    originalBow=Math.sin(Math.PI*phase)**2;
    if(phase>=1){templeActivity=null;templeActivityTime=0;report()}
  }
  didMove=distance(before,position)>.0001;
  const groundY=floorHeight(position)*villageHeightScale;
  const seatLift=chosenSeat&&opts.pilotVillage?(chosenSeat.floor?.10:.18):0;
  if(didMove)person.rotation.y=Math.atan2(position.x-before.x,position.z-before.z);
  // The original bow does not alter the person's world-space walking position.
  person.position.set(position.x*villageScale,groundY+.02+seatLift,position.z*villageScale);
  if(turning&&targetSeat&&posture==='standing'){
   const delta=T.MathUtils.euclideanModulo(targetSeat.yaw-person.rotation.y+Math.PI,Math.PI*2)-Math.PI;person.rotation.y+=delta*Math.min(1,dt*7);
   if(Math.abs(delta)<.035){person.rotation.y=targetSeat.yaw;chosenSeat=targetSeat;targetSeat=null;turning=false;posture=(!opts.pilotVillage&&ritualFor(roomAt(position)))?'praying':'sitting';postureTime=0;play(posture==='praying'?idleAction:chosenSeat.floor?seatedAction:sitAction,posture==='praying'?.25:chosenSeat.floor?1.6:.25);report()}
  }
  if(mixer&&walkAction&&idleAction){if(posture==='standing'&&didMove!==avatarMoving){play(didMove?walkAction:idleAction,.18)}avatarMoving=didMove;mixer.update(dt)}
  seasonal?.update(dt);
  if(coinFlight>=0){
   coinFlight+=dt;
   const t=Math.min(1,coinFlight/1.03);
   flyingCoin.position.lerpVectors(coinStart,coinEnd,t);
   flyingCoin.position.y+=Math.sin(Math.PI*t)*2.6;
   flyingCoin.rotation.set(t*Math.PI*10,0,t*Math.PI*7);
   if(t>=1){flyingCoin.visible=false;coinFlight=-1;rippleAge=0}
  }
  rippleAge+=dt;
  ripple.visible=rippleAge<2.4;
  if(ripple.visible){
   const progress=rippleAge/2.4;
   ripple.scale.setScalar(.4+progress*4.7);
   rippleMat.opacity=(1-progress)*.9;
   ripple.position.y=.11+progress*.015;
  }
  splash.visible=rippleAge<.65;
  if(splash.visible){
   const t=rippleAge/.65;splash.scale.setScalar(.6+Math.sin(Math.PI*t)*4);
   splashMat.opacity=(1-t)*.86;
  }
  ring2.visible=rippleAge<1.6;
  if(ring2.visible){ring2.scale.setScalar(.4+rippleAge*3);ring2Mat.opacity=(1-rippleAge/1.6)*.78}
  residents?.update(dt,position);
  if(gardenCharacter){
    gardenCharacter.pose.fullProstration=undefined;
    gardenCharacter.pose.walking=didMove&&posture==='standing';
    gardenCharacter.pose.seated=posture!=='standing'&&posture!=='rising';
    gardenCharacter.pose.floor=!!chosenSeat?.floor;
    gardenCharacter.pose.talking=false;
    gardenCharacter.update(dt);
  }
  if(avatar){
    avatar.rotation.x=0;
    avatar.position.set(0,0,0);
    if(opts.pilotVillage&&roomAt(position)==='temple'&&posture==='seated'){
      if(templeActivity==='bowing'){
        avatar.rotation.x=originalBow*.88;
        avatar.position.y=-originalBow*.035;
      }else if(templeActivity==='meditating'){
        templeActivityTime+=dt;
        avatar.rotation.x=Math.sin(templeActivityTime*.85)*.018;
      }
    }
    avatar.updateWorldMatrix(true,true);
  }
  if(posture!=='standing')cursorRing.visible=false;
  if(chosenSeat&&(posture==='praying'||posture==='bowing')){
   postureTime+=dt;const ritual=templeRitual(postureTime),pad=Math.max(0,chosenSeat.hipHeight-groundY-.24);
   if(ritual.phase!==posture){posture=ritual.phase;report()}
   pose?.apply(ritual.settle);ritualPose?.body(ritual);
   if(avatar&&pose?.hips){avatar.updateWorldMatrix(true,true);const hip=pose.hips.getWorldPosition(new T.Vector3()),local=person.worldToLocal(hip.clone()),standY=groundY+.02+(ritualPose?.hipHeight??.96),kneelY=groundY+pad+.52-ritual.bow*.08,targetY=T.MathUtils.lerp(T.MathUtils.lerp(standY,kneelY,ritual.kneel),chosenSeat.hipHeight,ritual.settle);avatar.position.x-=local.x;avatar.position.z-=local.z;avatar.position.y+=targetY-hip.y;avatar.updateWorldMatrix(true,true);ritualPose?.hands(ritual,groundY,pad)}
   if(ritual.done){posture='seated';postureTime=0;play(seatedAction,.3);if(pending)stand();report()}
  }else if(chosenSeat&&posture!=='standing'){
   postureTime+=dt;const floor=chosenSeat.floor,duration=posture==='rising'?(floor?1.4:riseAction?.getClip().duration??2.2):(floor?1.6:sitAction?.getClip().duration??2.2),t=Math.min(1,postureTime/duration),progress=posture==='seated'?1:posture==='rising'?1-t:t,w=T.MathUtils.smoothstep(progress,0,1);
   if(floor)pose?.apply(w);
   if(avatar&&pose?.hips){avatar.updateWorldMatrix(true,true);const hip=pose.hips.getWorldPosition(new T.Vector3()),localHip=person.worldToLocal(hip.clone());avatar.position.x-=localHip.x*w;avatar.position.z-=localHip.z*w;avatar.position.y+=(chosenSeat.hipHeight-hip.y)*w;}
   if(t===1&&posture==='sitting'){posture='seated';play(seatedAction,.3);if(pending)stand();report()}
   else if(t===1&&posture==='rising'){posture='standing';chosenSeat=null;postureTime=0;play(idleAction,.2);const next=pending;pending=null;next?.();report()}
  }
  const inside=roomAt(position),r=inside?placeOf(inside):null;
  if(opts.pilotVillage){
    for(const [id,building] of newInteriors){
      const cameraInside=id===inside;
      building.roof.visible=!cameraInside;
      building.front.visible=!cameraInside;
    }
  }
  const lookY=groundY+(chosenSeat?(chosenSeat.floor?.65:1.25):1.45),offset=orbitOffset({yaw:opts.pilotVillage?orbitYaw:yaw,tilt:opts.pilotVillage?orbitTilt:tilt,zoom:opts.pilotVillage&&!r?zoom*3.1:zoom},!!r,!!chosenSeat);
  const desired=new T.Vector3(position.x*villageScale+offset.x,Math.max(groundY+.28,lookY+offset.y),position.z*villageScale+offset.z),look=new T.Vector3(position.x*villageScale,lookY,position.z*villageScale);
  // V2 시범: 착석 때 카메라를 건물 내부의 높은 근거리 시점으로 옮겨
  // 벽 밖에서 실내를 보는 기존 카메라 문제를 완화한다.
  if(opts.pilotVillage&&inside&&chosenSeat){
    const building=placeOf(inside);
    {
      // Preserve free 360-degree orbit while the short bow and meditation run.
      // The old fixed offset replaced yaw/tilt on EVERY frame, so dragging appeared broken.
      const altar=viewFocus==='altar'&&inside==='temple';
      const focusPoint=altar?toWorld('temple',{x:0,z:-5.2}):position;
      const focusY=altar?floorHeight(focusPoint)*villageHeightScale+2.20:groundY+(chosenSeat.floor?.48:.66);
      const azimuth=building.yaw+.54+orbitYaw;
      const radius=T.MathUtils.clamp(zoom*1.08,3.8,15);
      const lateral=Math.cos(orbitTilt)*radius;
      const centerX=focusPoint.x*villageScale,centerZ=focusPoint.z*villageScale;
      desired.set(centerX+Math.sin(azimuth)*lateral,
        focusY+Math.sin(orbitTilt)*radius+1.0,
        centerZ+Math.cos(azimuth)*lateral);
      look.set(centerX,focusY,centerZ);
    }
  }
  // Change FOV together with the ritual camera; restore the normal view afterwards.
  if(opts.pilotVillage){
    const targetFov=54;
    const nextFov=T.MathUtils.lerp(camera.fov,targetFov,Math.min(1,dt*6));
    if(Math.abs(nextFov-camera.fov)>.015){camera.fov=nextFov;camera.updateProjectionMatrix()}
  }
  // Stop the camera before walls/roof instead of switching to another room scene.
  const eye=new T.Vector3(position.x*villageScale,groundY+(r?2.25:1.8),position.z*villageScale),direction=desired.clone().sub(eye),length=direction.length();raycaster.set(eye,direction.normalize());raycaster.far=length;const obstruction=opts.pilotVillage&&inside&&chosenSeat?undefined:raycaster.intersectObjects(buildingRoots,true).find(h=>h.distance>.12);if(obstruction)desired.copy(eye).addScaledVector(direction,Math.max(.25,obstruction.distance-.2));raycaster.far=Infinity;
  camera.position.lerp(desired,1-Math.exp(-dt*6));camera.lookAt(look);if(avatar)avatar.visible=camera.position.distanceTo(look)>.85;
  for(const marker of seatMarkers)marker.visible=false;
  const rect=canvas.getBoundingClientRect();events.labels([...PLACES.map(p=>{const v=new T.Vector3(p.position.x*villageScale,p.labelHeight*villageHeightScale,p.position.z*villageScale).project(camera);return {id:p.id,x:(v.x*.5+.5)*rect.width,y:(-.5*v.y+.5)*rect.height,visible:!inside&&v.z>-1&&v.z<1&&v.x>-1.3&&v.x<1.3&&v.y>-1.3&&v.y<1.3}}),...SEATS.map(s=>{const v=new T.Vector3(s.point.x*villageScale,(s.hipHeight+.25)*villageHeightScale,s.point.z*villageScale).project(camera);return {id:s.room,seat:s.id,x:(v.x*.5+.5)*rect.width,y:(-.5*v.y+.5)*rect.height,visible:s.room===inside&&posture==='standing'&&v.z>-1&&v.z<1&&Math.abs(v.x)<1&&Math.abs(v.y)<.9}})]);
  if(now-lastReport>150){report();lastReport=now}renderer.render(scene,camera)}frame=requestAnimationFrame(draw)}frame=requestAnimationFrame(draw);
 return {setViewFocus,resetView,templeAction,go,visitLandmark,tossCoin,enter,sit,autoSeat,stand,exit,sitHere,pause,resume(){if(ready&&active&&route.length&&index<route.length){moving=true;report()}},setActive(on){active=on;if(!on)pause();else resize()},canEnter,manual(key,on){if(on&&ready&&active){if(posture!=='standing'){stand();return}targetSeat=null;turning=false;keys.add(key);moving=false;destination=null;route=[];index=0}else keys.delete(key)},setAvatar(id){void setAvatar(id)},dispose(){dead=true;avatarGeneration++;avatarAbort.abort();cancelAnimationFrame(frame);observer.disconnect();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',cancelPointer);canvas.removeEventListener('pointerleave',cancelPointer);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('webglcontextlost',lost);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);mixer?.stopAllAction();if(avatar)mixer?.uncacheRoot(avatar);disposePlayerWinterOutfit?.();gardenCharacter?.dispose();residents?.dispose();seasonal?.dispose();disposeLandscape?.();scene.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){resources.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material]){materials.add(mat);for(const v of Object.values(mat))if(v instanceof T.Texture)textures.add(v)}}});for(const g of resources)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();env.dispose();renderer.dispose()}};
}
