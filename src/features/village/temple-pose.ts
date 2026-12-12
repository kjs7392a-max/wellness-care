import * as T from 'three';
import type {TempleRitual} from './temple-ritual';
/** Retarget to the loaded avatar's own bone lengths; no whole-body tipping or scaling. */
export function templePose(model:T.Object3D){
 const by=(n:string)=>model.getObjectByName('mixamorig'+n)??model.getObjectByName('mixamorig:'+n),hips=by('Hips');
 model.updateWorldMatrix(true,true);const origin=model.getWorldPosition(new T.Vector3()),hipHeight=hips?hips.getWorldPosition(new T.Vector3()).y-origin.y:.96;
 function world(local:T.Vector3){return local.clone().applyQuaternion(model.getWorldQuaternion(new T.Quaternion()))}
 function aim(b:T.Object3D|undefined,c:T.Object3D|undefined,dir:T.Vector3,weight=1){if(!b||!c||weight<=0)return;b.updateWorldMatrix(true,true);const current=c.getWorldPosition(new T.Vector3()).sub(b.getWorldPosition(new T.Vector3())).normalize(),target=new T.Quaternion().setFromUnitVectors(current,dir.clone().normalize()).multiply(b.getWorldQuaternion(new T.Quaternion())),local=b.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(target);b.quaternion.slerp(local,weight);b.updateWorldMatrix(false,true)}
 function direction(a:string,b:string,dir:T.Vector3,w:number){aim(by(a),by(b),world(dir),w)}
 function arm(side:'Left'|'Right',target:T.Vector3,bend:T.Vector3,w:number){
  const upper=by(side+'Arm'),fore=by(side+'ForeArm'),hand=by(side+'Hand');if(!upper||!fore||!hand)return;upper.updateWorldMatrix(true,true);const start=upper.getWorldPosition(new T.Vector3()),elbow=fore.getWorldPosition(new T.Vector3()),end=hand.getWorldPosition(new T.Vector3()),l1=start.distanceTo(elbow),l2=elbow.distanceTo(end),delta=target.clone().sub(start),d=T.MathUtils.clamp(delta.length(),Math.abs(l1-l2)+.001,l1+l2-.001),axis=delta.normalize(),a=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-a*a)),pole=bend.clone().addScaledVector(axis,-bend.dot(axis)).normalize(),joint=start.clone().addScaledVector(axis,a).addScaledVector(pole,height);
  aim(upper,fore,joint.sub(start),w);fore.updateWorldMatrix(true,true);aim(fore,hand,target.clone().sub(fore.getWorldPosition(new T.Vector3())),w);
 }
 function palm(side:'Left'|'Right',finger:T.Vector3,normal:T.Vector3,w:number){
  const hand=by(side+'Hand'),middle=by(side+'HandMiddle1'),index=by(side+'HandIndex1'),pinky=by(side+'HandPinky1');aim(hand,middle,finger,w);if(!hand||!index||!pinky||!middle)return;hand.updateWorldMatrix(true,true);const p=hand.getWorldPosition(new T.Vector3()),n=index.getWorldPosition(new T.Vector3()).sub(p).cross(pinky.getWorldPosition(new T.Vector3()).sub(p)).normalize(),axis=finger.clone().normalize(),current=n.addScaledVector(axis,-n.dot(axis)).normalize(),want=normal.clone().addScaledVector(axis,-normal.dot(axis)).normalize(),angle=Math.atan2(axis.dot(current.clone().cross(want)),current.dot(want)),worldQ=new T.Quaternion().setFromAxisAngle(axis,angle*w).multiply(hand.getWorldQuaternion(new T.Quaternion()));hand.quaternion.copy(hand.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldQ));
 }
 return {hipHeight,
  body(r:TempleRitual){const w=r.kneel*(1-r.settle),bend=r.bow*2.04;for(const [a,b,f]of [['Hips','Spine',1],['Spine','Spine1',1],['Spine1','Spine2',1],['Spine2','Neck',.95],['Neck','Head',.88],['Head','HeadTop_End',.75]]as const)direction(a,b,new T.Vector3(0,Math.cos(bend*f),Math.sin(bend*f)),w);for(const side of ['Left','Right']){const sign=side==='Left'?1:-1;direction(side+'UpLeg',side+'Leg',new T.Vector3(sign*.08,-.90,.43),w);direction(side+'Leg',side+'Foot',new T.Vector3(-sign*.04,.03,-1),w);direction(side+'Foot',side+'ToeBase',new T.Vector3(0,-.10,-1),w)}},
  hands(r:TempleRitual,floor:number,pad:number){if(!hips||r.prayer<=0)return;model.updateWorldMatrix(true,true);const hip=hips.getWorldPosition(new T.Vector3()),h=hipHeight;
   for(const side of ['Left','Right']as const){const sign=side==='Left'?1:-1,prayer=hip.clone().add(world(new T.Vector3(sign*.025*h,.38*h,.28*h))),down=hip.clone().add(world(new T.Vector3(sign*.23*h,0,.78*h)));down.y=floor+pad+.10;const target=prayer.lerp(down,r.bow),pole=world(new T.Vector3(sign,-.15,.08));arm(side,target,pole,r.prayer);const finger=world(new T.Vector3(0,1-r.bow,r.bow)),normal=world(new T.Vector3(-sign*(1-r.bow),-r.bow,0));palm(side,finger,normal,r.prayer)}
  },
 };
}
