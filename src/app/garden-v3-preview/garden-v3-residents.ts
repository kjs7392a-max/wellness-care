import * as T from "three";
import {Chibi} from "@/features/wellness/walk/walk-chibi";
import {avatarOf, type AvatarId} from "@/features/wellness/space-avatars";

/**
 * V3의 가상 주민(NPC). 기존 V2 마음정원의 귀여운 Chibi 캐릭터를 재사용한다.
 * 실제 접속 이용자가 아니며 자동으로 길을 걷거나 주변 벤치에서 쉰다.
 */
export function createGardenV3Residents(scene:T.Scene, scale=1.6){
  const routes:[number,number][][]=[
    [[0,32],[-1,10],[-9,-9],[-19,-23]],
    [[0,22],[7,5],[16,-10],[24,-27]],
    [[-2,30],[-7,10],[-14,12],[-20,17]],
    [[2,25],[12,8],[25,-2],[32,-13]],
    [[-5,16],[-13,12],[-18,18],[-13,12]],
    [[6,13],[14,10],[18,16],[14,10]],
    [[-7,-5],[-4,-18],[-11,-28]],
    [[7,-8],[9,-19],[17,-28]],
    [[-3,29],[-9,9],[-21,-15]],
    [[3,26],[8,9],[20,-10]],
    [[-8,3],[-15,-7],[-25,-19]],
  ];
  const identities:AvatarId[]=["haneul","bada","saebyeok","sol","noeul","baram","sol","bada","noeul","haneul","saebyeok","baram","sol","bada"];
  type Resident={model:Chibi;root:T.Group;points:T.Vector3[];segment:number;fraction:number;speed:number;pause:number;rest:boolean;offset:number};
  const people:Resident[]=[];
  const group=new T.Group();scene.add(group);
  for(let i=0;i<14;i++){
    const def=avatarOf(identities[i]);if(!def)continue;
    const model=new Chibi(def.id,def),root=new T.Group();
    root.add(model.root);
    // Restore existing V2 character proportions, not the placeholder capsule NPC.
    root.scale.setScalar(1.04+(i%3)*.07);
    group.add(root);
    const rest=i>=11;
    const points=routes[i%routes.length].map(([x,z])=>new T.Vector3(x*scale,.08,z*scale));
    if(rest){
      const spots:[number,number,number][]=[[-4,20,.4],[13,-7,-.6],[-39,-10,.5]];
      const [x,z,yaw]=spots[i-11];root.position.set(x,.12,z);root.rotation.y=yaw;
      model.pose.seated=true;
    }else{
      root.position.copy(points[0]);root.position.y=.08;
    }
    people.push({model,root,points,segment:Math.min(i%3,points.length-2),fraction:(i*.17)%1,speed:3.2+(i%4)*.45,pause:i*.08,rest,offset:i*1.43});
  }
  function update(dt:number,elapsed:number){
    for(const p of people){
      if(p.rest){
        p.model.pose.seated=true;p.model.pose.walking=false;p.model.pose.floor=false;
        p.model.update(dt);continue;
      }
      p.model.pose.seated=false;p.model.pose.floor=false;
      const a=p.points[p.segment],b=p.points[p.segment+1],delta=new T.Vector3().subVectors(b,a);
      const length=delta.length()||1;
      if(p.pause>0){
        p.pause-=dt;p.model.pose.walking=false;
      }else{
        p.fraction+=dt*p.speed/length;
        if(p.fraction>=1){
          p.segment=(p.segment+1)%(p.points.length-1);
          p.fraction=0;p.pause=p.segment===0?.8:.15;
        }
        p.model.pose.walking=true;
      }
      const from=p.points[p.segment],to=p.points[p.segment+1];
      p.root.position.lerpVectors(from,to,Math.min(1,p.fraction));
      p.root.position.y=.08;
      p.root.rotation.y=Math.atan2(to.x-from.x,to.z-from.z);
      p.model.pose.talking=false;p.model.update(dt);
    }
  }
  return {update,count:people.length,dispose(){group.removeFromParent();for(const p of people)p.model.dispose()}};
}
