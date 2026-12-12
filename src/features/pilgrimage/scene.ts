import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {buildLandscape} from './landscape';
import {PATHS,nextDistance,nextStop,type Trail,type Stop} from './journey';
export interface JourneyScene {walk(on:boolean):void;choose(trail:Trail):void;resume():void;equip(on:boolean):void;reset():void;dispose():void}
export function createJourney(canvas:HTMLCanvasElement,onFrame:(progress:number,walking:boolean)=>void,onStop:(stop:Stop)=>void,onError:()=>void):JourneyScene {
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
 const scene=new T.Scene();scene.background=new T.Color('#b9c9c2');scene.fog=new T.Fog('#b9c9c2',65,245);
 const camera=new T.PerspectiveCamera(48,1,.1,430);scene.add(new T.HemisphereLight('#e6eee8','#6e7353',1.8));
 const sun=new T.DirectionalLight('#ffdfa8',2.8);sun.position.set(-35,65,35);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-65;sun.shadow.camera.right=65;sun.shadow.camera.top=65;sun.shadow.camera.bottom=-65;sun.shadow.camera.far=260;sun.shadow.normalBias=.08;scene.add(sun,sun.target);
 const materials=new Map<string,T.MeshStandardMaterial>();
 const mat=(color:string,roughness=1)=>{if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness}));return materials.get(color)!};
 const geometries:T.BufferGeometry[]=[];
 const mesh=(geo:T.BufferGeometry,color:string,parent:T.Object3D=scene)=>{geometries.push(geo);const o=new T.Mesh(geo,mat(color));o.castShadow=true;o.receiveShadow=true;parent.add(o);return o};
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,parent:T.Object3D=scene)=>{const o=mesh(new T.BoxGeometry(w,h,d),color,parent);o.position.set(x,y,z);return o};
 const curves=Object.fromEntries(Object.entries(PATHS).map(([k,p])=>[k,new T.CatmullRomCurve3(p.map(([x,z])=>new T.Vector3(x,0,z)),false,'catmullrom',.2)])) as Record<Trail,T.CatmullRomCurve3>;
 const landscape=buildLandscape(scene,Object.values(curves));
 // A stylized pilgrim. Separate limbs animate with traveled distance; scarf is an earned wearable.
 const person=new T.Group();scene.add(person);const hips=new T.Group();person.add(hips);
 const torso=mesh(new T.CapsuleGeometry(.32,.55,5,10),'#e9d8b6',hips);torso.position.y=1.35;
 const head=mesh(new T.SphereGeometry(.3,16,12),'#c7926b',hips);head.position.y=2.13;
 const brim=mesh(new T.CylinderGeometry(.48,.48,.07,18),'#b39765',hips);brim.position.y=2.35;
 const crown=mesh(new T.CylinderGeometry(.29,.35,.24,16),'#b39765',hips);crown.position.y=2.49;
 const pack=box(0,1.4,.38,.6,.7,.3,'#416c63',hips);box(0,1.75,.4,.65,.12,.34,'#365d55',hips);box(.17,1.38,.56,.12,.4,.02,'#e2c88a',hips);
 const leftLeg=new T.Group(),rightLeg=new T.Group(),leftArm=new T.Group(),rightArm=new T.Group();
 for(const [limb,x,y,color,len,r] of [[leftLeg,-.18,.99,'#596861',.72,.13],[rightLeg,.18,.99,'#596861',.72,.13],[leftArm,-.43,1.65,'#e9d8b6',.65,.1],[rightArm,.43,1.65,'#e9d8b6',.65,.1]] as const){hips.add(limb);limb.position.set(x,y,0);const m=mesh(new T.CapsuleGeometry(r,len-.2,4,8),color,limb);m.position.y=-len/2}
 box(0,-.75,-.1,.28,.18,.43,'#6c5944',leftLeg);box(0,-.75,-.1,.28,.18,.43,'#6c5944',rightLeg);
 const scarf=mesh(new T.TorusGeometry(.29,.09,5,12),'#bd7253',hips);scarf.rotation.x=Math.PI/2;scarf.position.y=1.83;scarf.visible=false;const tail=box(.2,1.6,.42,.17,.5,.06,'#bd7253',hips);tail.visible=false;
 let branch:Trail='forest',distance=0,walking=false,blocked=false,dead=false,frame=0,last=performance.now(),lastReport=0,drag=false,lastX=0,yaw=0;
 const visited=new Set<Stop>();const clock=new T.Clock();let targetDistance:number|null=null;
 let avatar:T.Group|null=null,mixer:T.AnimationMixer|null=null,walkAction:T.AnimationAction|null=null,idleAction:T.AnimationAction|null=null,wasMoving=false;
 const assetAbort=new AbortController();
 const disposeModel=(root:T.Object3D)=>root.traverse(o=>{const mesh=o as T.Mesh;if(!mesh.isMesh)return;mesh.geometry.dispose();for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){for(const value of Object.values(material))if(value instanceof T.Texture)value.dispose();material.dispose()}});
 void Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/wellness/space/3d/haneul.glb'),fetch('/wellness/space/3d/haneul.anim.json',{signal:assetAbort.signal}).then(response=>{if(!response.ok)throw Error('Avatar animation unavailable');return response.json()})]).then(([gltf,data])=>{
  if(dead){disposeModel(gltf.scene);return}avatar=gltf.scene;avatar.scale.setScalar(2.15);avatar.rotation.y=Math.PI;avatar.traverse(o=>{const mesh=o as T.Mesh;if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false}});person.add(avatar);hips.visible=false;person.add(pack,scarf,tail);
  mixer=new T.AnimationMixer(avatar);const walkClip=T.AnimationClip.parse(data.clips.walk),standClip=T.AnimationUtils.subclip(T.AnimationClip.parse(data.clips.sitdown),'standing',0,1,30);walkAction=mixer.clipAction(walkClip);idleAction=mixer.clipAction(standClip);idleAction.play();
 }).catch(()=>{if(!dead)onError()});
 const size=()=>{const b=canvas.getBoundingClientRect();renderer.setSize(b.width,b.height,false);camera.aspect=b.width/Math.max(1,b.height);camera.updateProjectionMatrix()};const observer=new ResizeObserver(size);observer.observe(canvas);size();
 const raycaster=new T.Raycaster();const plane=new T.Plane(new T.Vector3(0,1,0),0);const intersection=new T.Vector3();
 let downX=0,downY=0;
 const down=(e:PointerEvent)=>{downX=e.clientX;downY=e.clientY;lastX=e.clientX;drag=true;canvas.setPointerCapture(e.pointerId)};
 const move=(e:PointerEvent)=>{if(drag&&Math.abs(e.clientX-downX)>6){yaw=Math.max(-1.1,Math.min(1.1,yaw+(e.clientX-lastX)*.004));lastX=e.clientX}};
 const up=(e:PointerEvent)=>{drag=false;if(Math.hypot(e.clientX-downX,e.clientY-downY)>8||blocked)return;const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),camera);if(!raycaster.ray.intersectPlane(plane,intersection))return;let best=Infinity,u=0;for(let i=0;i<=200;i++){const p=curves[branch].getPointAt(i/200),d=p.distanceTo(intersection);if(d<best){best=d;u=i/200}}if(best<9&&u*curves[branch].getLength()>distance){targetDistance=u*curves[branch].getLength();walking=true}};
 const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.closest('button,input,textarea,a')||e.repeat)return;if(['ArrowUp','w','W',' '].includes(e.key)){e.preventDefault();if(!blocked){walking=!walking;targetDistance=null}}};
 const visibility=()=>{if(document.hidden){walking=false;targetDistance=null;onFrame(distance/curves[branch].getLength(),false)}};
 const contextLost=(e:Event)=>{e.preventDefault();walking=false;onError()};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',()=>{drag=false});canvas.addEventListener('webglcontextlost',contextLost);window.addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);
 const initial=curves[branch].getPointAt(0);camera.position.set(initial.x,4.5,initial.z+8);camera.lookAt(initial.x,1.4,initial.z-5);
 function draw(now:number){if(dead)return;const dt=Math.min((now-last)/1000,.1);last=now;const curve=curves[branch],length=curve.getLength();
  if(walking&&!blocked&&!document.hidden){distance=nextDistance(distance,dt,length);if(targetDistance!==null&&distance>=targetDistance){walking=false;targetDistance=null}const stop=nextStop(distance/length,visited);if(stop){visited.add(stop);walking=false;blocked=true;targetDistance=null;onStop(stop)}}
  const progress=distance/length,p=curve.getPointAt(Math.min(1,progress)),t=curve.getTangentAt(Math.min(.999,progress));person.position.copy(p);person.rotation.y=Math.atan2(-t.x,-t.z);
  const gait=walking&&!blocked?Math.sin(distance*2.5):0;leftLeg.rotation.x=gait*.45;rightLeg.rotation.x=-gait*.45;leftArm.rotation.x=-gait*.3;rightArm.rotation.x=gait*.3;hips.position.y=Math.abs(gait)*.045;
  const behind=t.clone().multiplyScalar(-7.5);behind.applyAxisAngle(new T.Vector3(0,1,0),yaw);const desired=p.clone().add(behind).add(new T.Vector3(0,3.65,0));camera.position.lerp(desired,1-Math.exp(-dt*5));camera.lookAt(p.x+t.x*4,1.35,p.z+t.z*4);
  // Soft movement of vegetation rather than camera bob keeps the path comfortable.
  pack.rotation.z=Math.sin(clock.getElapsedTime()*1.2)*.008;
  const moving=walking&&!blocked;if(mixer&&walkAction&&idleAction){if(moving!==wasMoving){if(moving){idleAction.fadeOut(.2);walkAction.reset().fadeIn(.2).play()}else{walkAction.fadeOut(.2);idleAction.reset().fadeIn(.2).play()}wasMoving=moving}mixer.update(dt*(moving?1.7:1))}
  sun.position.set(p.x-35,55,p.z+25);sun.target.position.copy(p);
  if(now-lastReport>140){onFrame(progress,walking);lastReport=now}renderer.render(scene,camera);frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);
 return {walk(on){if(!blocked){walking=on;targetDistance=null}},choose(value){branch=value;blocked=false;walking=true},resume(){blocked=false;walking=distance<curves[branch].getLength()},equip(on){scarf.visible=on;tail.visible=on},reset(){distance=0;visited.clear();blocked=false;walking=false;branch='forest';targetDistance=null;yaw=0;onFrame(0,false)},dispose(){dead=true;cancelAnimationFrame(frame);observer.disconnect();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('webglcontextlost',contextLost);window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',visibility);assetAbort.abort();mixer?.stopAllAction();if(avatar){mixer?.uncacheRoot(avatar);disposeModel(avatar)}landscape.dispose();for(const g of new Set(geometries))g.dispose();for(const m of materials.values())m.dispose();renderer.dispose()}};
}
