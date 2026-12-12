import * as T from 'three';
const directions:[string,string,[number,number,number]][]=[
 ['LeftUpLeg','LeftLeg',[.72,-.16,.67]],['LeftLeg','LeftFoot',[-.93,-.06,-.36]],['LeftFoot','LeftToeBase',[-.55,-.35,.45]],
 ['RightUpLeg','RightLeg',[-.72,-.12,.69]],['RightLeg','RightFoot',[.93,.02,-.25]],['RightFoot','RightToeBase',[.55,-.3,.5]],
 ['LeftArm','LeftForeArm',[.28,-.92,.2]],['LeftForeArm','LeftHand',[.18,-.62,.76]],['LeftHand','LeftHandMiddle1',[.25,-.55,.8]],
 ['RightArm','RightForeArm',[-.28,-.92,.2]],['RightForeArm','RightHand',[-.18,-.62,.76]],['RightHand','RightHandMiddle1',[-.25,-.55,.8]],
];
/** Retarget the existing seated clip to a floor cushion using the avatar's own skeleton. */
export function floorPose(model:T.Object3D){
 const bone=(n:string)=>model.getObjectByName('mixamorig'+n)??model.getObjectByName('mixamorig:'+n);
 model.updateMatrixWorld(true);const inv=model.getWorldQuaternion(new T.Quaternion()).invert();
 const torso:[string,string,number][]=[['Hips','Spine',0],['Spine','Spine1',2],['Spine1','Spine2',2],['Spine2','Neck',3],['Neck','Head',4],['Head','HeadTop_End',8]];
 const pairs=torso.flatMap(([a,b,deg])=>{const x=bone(a),y=bone(b);if(!x||!y)return [];const d=y.getWorldPosition(new T.Vector3()).sub(x.getWorldPosition(new T.Vector3())).normalize().applyQuaternion(inv).applyAxisAngle(new T.Vector3(1,0,0),T.MathUtils.degToRad(deg));return [{x,y,d}]}).concat(directions.flatMap(([a,b,v])=>{const x=bone(a),y=bone(b);return x&&y?[{x,y,d:new T.Vector3(...v).normalize()}]:[]}));
 return {hips:bone('Hips'),apply(weight:number){if(weight<=0)return;const mq=model.getWorldQuaternion(new T.Quaternion());for(const {x,y,d}of pairs){x.parent!.updateWorldMatrix(true,false);x.updateWorldMatrix(false,true);const current=y.getWorldPosition(new T.Vector3()).sub(x.getWorldPosition(new T.Vector3())).normalize(),want=d.clone().applyQuaternion(mq),world=new T.Quaternion().setFromUnitVectors(current,want).multiply(x.getWorldQuaternion(new T.Quaternion())),local=x.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(world);x.quaternion.slerp(local,weight)}}};
}
