import * as T from "three";
import type {Chibi} from "../wellness/walk/walk-chibi";

/**
 * Optional outerwear attached to existing Chibi joints. Never replaces the
 * face/body, so walking, sitting and original short temple bows still work.
 * The original non-V2 app avatar is deliberately not modified.
 */
export function wearGardenWinterClothes(chibi:Chibi,index=0):()=>void{
 const body=chibi.root.children[0] as T.Group|undefined;
 if(!body)return ()=>{};
 const palette=["#567c83","#bd6e55","#63826d","#977ca0","#bd9c65","#53758c","#9b646d","#7c8f6d"];
 const color=palette[index%palette.length];
 const dark=new T.Color(color).multiplyScalar(.72);
 const wool=new T.MeshStandardMaterial({color,roughness:1});
 const lining=new T.MeshStandardMaterial({color:"#f5eee4",roughness:1});
 const boots=new T.MeshStandardMaterial({color:"#574c46",roughness:.94});
 const contrast=new T.MeshStandardMaterial({color:dark,roughness:1});
 const geom:T.BufferGeometry[]=[];
 const mats:T.Material[]=[wool,lining,boots,contrast];
 const pieces:T.Object3D[]=[];
 const item=(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material,x:number,y:number,z:number)=>{
   geom.push(geometry);const obj=new T.Mesh(geometry,material);
   obj.position.set(x,y,z);obj.castShadow=true;obj.receiveShadow=true;
   parent.add(obj);pieces.push(obj);return obj;
 };
 // Padded jacket; geometry follows the animated torso rather than standing
 // in place when the character walks, sits or bows.
 const jacket=item(body,new T.CapsuleGeometry(.180,.155,5,12),wool,0,.455,0);
 jacket.scale.z=.85;
 // Fleece collar and a distinct scarf at the neck.
 const collar=item(body,new T.TorusGeometry(.128,.044,7,22),lining,0,.674,0);
 collar.rotation.x=Math.PI/2;
 const scarf=item(body,new T.BoxGeometry(.078,.19,.045),contrast,.062,.555,.174);
 scarf.rotation.z=.15;
 // Two rows of buttons/zipper on the coat front.
 for(let i=0;i<3;i++)item(body,new T.SphereGeometry(.018,8,5),lining,0,.35+i*.10,.169);
 // Puffy sleeves follow the existing joint hierarchy so arms still swing.
 for(const side of [-1,1]){
   const arm=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.x-side*.175)<.012&&Math.abs(n.position.y-.6)<.015);
   if(arm){
     item(arm,new T.CapsuleGeometry(.069,.145,5,10),wool,0,-.09,0);
     item(arm,new T.CylinderGeometry(.077,.077,.055,10),contrast,0,-.186,0);
   }
 }
 const head=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.y-.68)<.015&&Math.abs(n.position.x)<.02);
 if(head){
   const hat=item(head,new T.SphereGeometry(.278,20,12,0,Math.PI*2,0,Math.PI*.54),wool,0,.40,0);
   hat.scale.set(1.02,.72,1.03);
   const brim=item(head,new T.TorusGeometry(.256,.035,8,28),contrast,0,.397,0);
   brim.rotation.x=Math.PI/2;
   item(head,new T.SphereGeometry(.067,9,6),lining,0,.585,0);
 }
 // Snow shoes sit on each moving knee, not stationary world coordinates.
 for(const side of [-1,1]){
   const hip=body.children.find(n=>n instanceof T.Group&&Math.abs(n.position.x-side*.075)<.012&&Math.abs(n.position.y-.3)<.015);
   const knee=hip?.children.find(n=>n instanceof T.Group&&Math.abs(n.position.y+.15)<.015);
   if(knee){
     const boot=item(knee,new T.CapsuleGeometry(.073,.073,4,9),boots,0,-.08,.012);
     boot.scale.z=1.17;
   }
 }
 return ()=>{
   for(const obj of pieces)obj.removeFromParent();
   geom.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
 };
}
