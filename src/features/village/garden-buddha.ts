/**
 * Mind Garden V2 Buddha sculpture (independently modeled, not a third-party copied mesh).
 * A seated Shakyamuni silhouette with identifiable face, ushnisha curls,
 * robe, meditation mudra, lotus pedestal and halo.
 * Local model units; parent building will receive the V2 world transform.
 */
import * as T from "three";

export function createGardenBuddha(parent:T.Object3D, floor:number, z:number) {
 const statue=new T.Group();statue.position.set(0,floor,z);parent.add(statue);
 const gold=new T.MeshStandardMaterial({color:0xc4a152,metalness:.66,roughness:.29});
 const bright=new T.MeshStandardMaterial({color:0xe1c47c,metalness:.52,roughness:.30});
 const robe=new T.MeshStandardMaterial({color:0xb58e4c,metalness:.33,roughness:.54});
 const dark=new T.MeshStandardMaterial({color:0x79623d,metalness:.48,roughness:.4});
 const lotus=new T.MeshStandardMaterial({color:0xd9b875,metalness:.48,roughness:.36,side:T.DoubleSide});
 const shadow=new T.MeshStandardMaterial({color:0x494039,roughness:.8});
 const make=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z0:number,holder:T.Object3D=statue)=>{
   const a=new T.Mesh(g,m);a.position.set(x,y,z0);a.castShadow=true;a.receiveShadow=true;holder.add(a);return a;
 };
 const ell=(x:number,y:number,z0:number,sx:number,sy:number,sz:number,m:T.Material=gold)=>{
   const a=make(new T.SphereGeometry(1,20,14),m,x,y,z0);a.scale.set(sx,sy,sz);return a;
 };
 const cylinder=(top:number,bottom:number,h:number,m:T.Material,x:number,y:number,z0:number,n=24)=>{
   return make(new T.CylinderGeometry(top,bottom,h,n),m,x,y,z0);
 };
 cylinder(1.6,1.72,.25,dark,0,.15,0);
 cylinder(1.42,1.54,.22,gold,0,.38,0);
 for(let i=0;i<16;i++){
   const a=i*Math.PI/8;
   const petal=ell(Math.sin(a)*1.34,.50,Math.cos(a)*1.0,.36,.15,.65,lotus);
   petal.rotation.y=a;
   petal.rotation.x=.19;
 }
 cylinder(1.07,1.18,.17,bright,0,.61,0);
 const knee=ell(0,.86,.14,1.24,.37,.75,robe);
 const torso=ell(0,1.44,-.06,.64,.78,.48,gold);torso.rotation.z=.06;
 // Robe flows over the left shoulder and down toward the crossed knees.
 const shoulder=ell(.38,1.55,.24,.34,.59,.18,robe);shoulder.rotation.z=-.24;
 const sash=ell(.17,1.22,.46,.13,.47,.08,bright);sash.rotation.z=-.19;
 for(let i=0;i<5;i++){
   const a=-.4+i*.18;
   const line=make(new T.TorusGeometry(.40+i*.044,.012,5,32,Math.PI*.82),dark,.02,1.37-i*.1,.49);
   line.rotation.z=a;line.rotation.y=.25;
 }
 // Shoulder joints and forearms flow into the two visible open palms.
 for(const side of [-1,1]){
   const upper=ell(side*.56,1.25,.24,.21,.46,.20,gold);upper.rotation.z=side*.34;
   const fore=ell(side*.42,.93,.49,.42,.14,.17,gold);fore.rotation.z=-side*.20;
   const hand=ell(side*.20,.91,.67,.29,.065,.18,bright);hand.rotation.z=side*.10;
   for(let finger=0;finger<4;finger++){
     const x=side*(.08+finger*.085);
     ell(x,.91,.83,.039,.030,.13,bright);
   }
   // Ears and eyebrows keep the bust readable from normal camera distance.
   ell(side*.415,2.28,.01,.105,.22,.11,gold);
   ell(side*.155,2.35,.38,.15,.034,.035,dark);
   ell(side*.155,2.25,.393,.045,.025,.022,shadow);
 }
 // Neck, elongated face, eyes, nose and calm smile.
 cylinder(.20,.23,.24,gold,0,2.02,.02,16);
 ell(0,2.37,.02,.40,.54,.35,bright);
 ell(0,2.27,.369,.067,.13,.080,gold);
 const smile=make(new T.TorusGeometry(.105,.012,5,24,Math.PI),dark,0,2.12,.357);
 smile.rotation.z=Math.PI;
 // Ushnisha and tiny hair curls arranged across the skull.
 ell(0,2.82,-.04,.38,.25,.34,dark);
 ell(0,3.03,-.09,.20,.17,.19,dark);
 for(let row=0;row<5;row++){
   const theta=(row+.6)*Math.PI/10;
   for(let col=0;col<Math.max(6,Math.floor(18*Math.sin(theta)));col++){
     const count=Math.max(6,Math.floor(18*Math.sin(theta)));
     const a=col*2*Math.PI/count+(row%2)*.18;
     const x=Math.sin(theta)*Math.sin(a)*.38;
     const z0=-.04+Math.sin(theta)*Math.cos(a)*.34;
     const y=2.68+Math.cos(theta)*.27;
     ell(x,y,z0,.07,.065,.065,dark);
   }
 }
 // A clear golden halo behind the statue. The default torus faces +Z.
 const halo=make(new T.TorusGeometry(1.26,.082,10,72),bright,0,2.19,-.73);
 const inner=make(new T.TorusGeometry(1.08,.028,7,64),gold,0,2.19,-.72);
 for(let i=0;i<24;i++){
   const a=i*Math.PI/12;
   const dot=ell(Math.sin(a)*1.45,2.19+Math.cos(a)*1.45,-.77,.045,.065,.045,bright);
   dot.rotation.z=-a;
 }
 // Directional focus at the statue, without bloom or extra renderer passes.
 const key=new T.SpotLight(0xffe5b0,22,11,Math.PI/4,.45,1.5);
 key.position.set(2.7,4.7,3.4);key.target=statue;parent.add(key);parent.add(key.target);
 return {statue,halo,inner};
}
