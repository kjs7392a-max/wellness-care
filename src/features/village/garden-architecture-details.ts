/**
 * Mind Garden V2 - architectural detail pass.
 * Adds independently recognizable interior craftsmanship to all four buildings.
 * Coordinates use the original building local space, prior to V2 world scaling.
 * Door, seat, path, user-profile and ritual logic are deliberately unchanged.
 */
import * as T from "three";
import type { RoomId } from "./navigation";

export function addFourSpaceDetails(id: RoomId, root: T.Group, roof: T.Group, front: T.Group, floor: number, width: number, depth: number, height: number) {
  const meshes: T.Mesh[] = [];
  const mats: T.Material[] = [];
  const soft=(c:number,roughness=.81)=>{const m=new T.MeshStandardMaterial({color:c,roughness,side:T.DoubleSide});mats.push(m);return m};
  const clear=(color:number,opacity=.64)=>{const m=new T.MeshPhysicalMaterial({color,transparent:true,opacity,depthWrite:false,roughness:.22,side:T.DoubleSide});mats.push(m);return m};
  const oak=soft(0x866b4b),lightOak=soft(0xb69b72),dark=soft(0x584735),bronze=soft(0xb6985a,.42),
    cream=soft(0xf1e7d1),stone=soft(0xd0c6b7),warmStone=soft(0xa9a69e),terra=soft(0xb67d67),
    leaf=soft(0x64846a),brass=soft(0xd6b77b,.35),ivory=soft(0xf6eee0),tile=soft(0x8f9c99),
    blue=clear(0x4c83aa,.74),red=clear(0xb95369,.68),amber=clear(0xe3af64,.72);
  const b=(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);
    o.castShadow=true;o.receiveShadow=true;parent.add(o);meshes.push(o);return o;
  };
  const c=(top:number,bottom:number,h:number,m:T.Material,x:number,y:number,z:number,n=12,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.CylinderGeometry(top,bottom,h,n),m);o.position.set(x,y,z);
    o.castShadow=true;o.receiveShadow=true;parent.add(o);meshes.push(o);return o;
  };
  const ball=(r:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.SphereGeometry(r,14,10),m);o.position.set(x,y,z);o.castShadow=true;parent.add(o);meshes.push(o);return o;
  };
  const tor=(radius:number,tube:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=root)=>{
    const o=new T.Mesh(new T.TorusGeometry(radius,tube,8,32),m);o.position.set(x,y,z);parent.add(o);meshes.push(o);return o;
  };
  const beam=(from:[number,number,number],to:[number,number,number],radius:number,m:T.Material,parent:T.Object3D=root)=>{
    const a=new T.Vector3(...from),end=new T.Vector3(...to),diff=end.clone().sub(a);
    const obj=c(radius,radius,diff.length(),m,(a.x+end.x)/2,(a.y+end.y)/2,(a.z+end.z)/2,8,parent);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize());
    return obj;
  };
  const flame=(x:number,y:number,z:number,parent:T.Object3D=root)=>{
    c(.105,.12,.32,ivory,x,y,z);ball(.075,amber,x,y+.21,z);
  };
  const floorStripe=(x:number,z:number,wide:number,distance:number,material:T.Material)=>{
    b(wide,.02,distance,material,x,floor+.018,z);
  };
  // Common floor: many narrow boards with staggered joins add recognizable scale.
  if(id==='church'||id==='temple'){
    for(let i=0;i<15;i++){
      const x=-width/2+.55+(i+.5)*(width-1.1)/15;
      b((width-1)/15-.025,.019,depth-.5,i%3===0?lightOak:oak,x,floor+.014,0);
      for(const z of [-depth/4,depth/4])b((width-1)/15-.035,.008,.025,dark,x,floor+.029,z+(i%3)*.18);
    }
  }else if(id==='cathedral'){
    const countX=11,countZ=16;
    for(let i=0;i<countX;i++)for(let j=0;j<countZ;j++){
      const x=-width/2+(i+.5)*width/countX,z=-depth/2+(j+.5)*depth/countZ;
      b(width/countX-.035,.02,depth/countZ-.035,(i+j)%2?ivory:warmStone,x,floor+.016,z);
    }
  }else{
    for(let ring=1;ring<=5;ring++){
      const mat=ring%2?lightOak:tile;
      const o=tor(ring*.97,.055,mat,0,floor+.025,-.35);o.rotation.x=-Math.PI/2;
    }
  }

  // Scale cues on facade (reveals real architectural layers rather than printed textures).
  if(id!=='meditation'){
    for(const x of [-width/2+.35,width/2-.35]){
      for(const z of [-depth/2+1,-depth/4,0,depth/4,depth/2-1]){
        b(.14,height-.5,.18,id==='temple'?terra:stone,x,floor+height/2,z);
        b(.29,.14,.29,lightOak,x,floor+.32,z);
        b(.27,.16,.26,cream,x,floor+height-.45,z);
      }
    }
  }

  if(id==='church'){
    // Country church: wood-panel nave, central carpet and a visually convincing pulpit.
    floorStripe(0,0,1.45,depth-2.9,terra);
    for(const x of [-width/2+.48,width/2-.48]){
      for(let j=0;j<8;j++)b(.05,1.45,.085,j%2?oak:lightOak,x,floor+1.05,-depth/2+.8+j*1.7);
    }
    for(const x of [-3.0,3.0]){
      c(.32,.4,2.35,lightOak,x,floor+1.18,-depth/2+1.8);
      c(.38,.38,.18,bronze,x,floor+2.44,-depth/2+1.8);
      flame(x,floor+2.6,-depth/2+1.8);
    }
    // Altar woodwork, hymnbook shelves, understated organ pipes.
    for(let i=0;i<9;i++){
      const x=-2.15+i*.54;
      c(.10,.10,1.45+(i%5)*.23,bronze,x,floor+2.8+(i%5)*.11,-depth/2+.39,10);
    }
    for(const side of [-1,1]){
      b(.55,2.4,.37,oak,side*4.6,floor+1.2,-depth/2+2.4);
      b(.64,.14,.5,lightOak,side*4.6,floor+2.46,-depth/2+2.4);
    }
    // Warm round pendant fixtures above the nave.
    for(const z of [-3.3,0,3.3]){
      c(.025,.025,1.0,dark,0,floor+height-1,z);
      ball(.32,ivory,0,floor+height-1.45,z);
      tor(.39,.035,bronze,0,floor+height-1.45,z).rotation.x=Math.PI/2;
    }
    // Exterior porch railing - outside collision/seat area.
    for(const side of [-1,1])for(const z of [depth/2+.65,depth/2+1.5]){
      b(.15,.95,.15,oak,side*3.7,floor+.48,z,front);
      b(.12,.09,1.6,lightOak,side*3.7,floor+.92,depth/2+1.1,front);
    }
  }else if(id==='cathedral'){
    // Gothic cathedral: repeated pointed-arch ribs and colored window tracery.
    for(const z of [-5.15,-2.05,1.05,4.15]){
      for(const side of [-1,1]){
        const x=side*(width/2-.75);
        c(.26,.32,4.6,stone,x,floor+2.3,z);
        const tip:[number,number,number]=[0,floor+height-1.5,z];
        beam([x,floor+4.5,z],tip,.12,ivory);
      }
    }
    for(const side of [-1,1])for(const z of [-4.0,0,4.0]){
      const x=side*(width/2-.11);
      // Taller windows with visible mullions and colored panes, slightly in front of walls.
      for(let k=0;k<3;k++){
        const glass=k===0?red:k===1?blue:amber;
        b(.035,2.25,.38,glass,x,floor+4.45,z+(k-1)*.43);
      }
      for(const dz of [-.68,0,.68])b(.085,2.55,.08,ivory,x+side*.07,floor+4.45,z+dz);
      b(.10,.14,1.6,ivory,x+side*.06,floor+3.16,z);
      b(.10,.14,1.6,ivory,x+side*.06,floor+5.73,z);
    }
    // Sanctuary: altar cloth, candles, wall crucifix and sanctuary rail.
    b(3.1,.08,.95,ivory,0,floor+1.48,-depth/2+1.72);
    for(const x of [-1.15,1.15])flame(x,floor+1.72,-depth/2+1.63);
    b(.18,2.65,.16,bronze,0,floor+5.0,-depth/2+.35);
    b(1.45,.18,.16,bronze,0,floor+5.45,-depth/2+.35);
    for(const x of [-3.6,3.6])for(const z of [-depth/2+3,-depth/2+1]){
      c(.16,.20,1.1,ivory,x,floor+.55,z);
      ball(.13,bronze,x,floor+1.15,z);
    }
    for(const z of [-2.5,2.5]){
      const ring=tor(.87,.065,bronze,0,floor+height-1.6,z);
      ring.rotation.x=Math.PI/2;
      for(let i=0;i<6;i++){
        const a=i*2*Math.PI/6;flame(Math.cos(a)*.77,floor+height-1.5,z+Math.sin(a)*.77);
      }
    }
  }else if(id==='temple'){
    // Buddhist hall: lotus dais, stylized seated Buddha, canopy and colorful painted beams.
    const gold=soft(0xc7ab64,.38),ochre=soft(0xb7874e),jade=soft(0x547a75),scarlet=soft(0xb95d52);
    for(const z of [-4.5,-1.6,1.3,4.2]){
      b(width-.8,.12,.17,z===-1.6?scarlet:jade,0,floor+height-.65,z);
      for(const x of [-4.8,-2.4,0,2.4,4.8]){
        b(.28,.11,.25,ochre,x,floor+height-.49,z);
      }
    }
    for(const side of [-1,1]){
      for(const z of [-3.6,-.2,3.2]){
        const x=side*(width/2-.52);
        c(.20,.24,4.45,scarlet,x,floor+2.22,z);
        b(.7,.13,.65,ochre,x,floor+4.52,z);
      }
    }
    // Altar sculpture uses recognizable head, torso, folded legs and lotus ring.
    const altarZ=-depth/2+1.55;
    c(1.55,1.68,.25,bronze,0,floor+.54,altarZ,16);
    c(1.22,1.42,.29,gold,0,floor+.83,altarZ,16);
    const petals=12;
    for(let i=0;i<petals;i++){
      const a=i*2*Math.PI/petals;
      const petal=ball(.25,ochre,Math.cos(a)*1.16,floor+1.03,altarZ+Math.sin(a)*1.16);
      petal.scale.set(1,.48,.67);
    }
    const torso=ball(.67,gold,0,floor+1.73,altarZ);
    torso.scale.set(1.15,1,.76);
    ball(.43,gold,0,floor+2.39,altarZ);
    const lotusLegs=ball(.83,gold,0,floor+1.35,altarZ+.15);
    lotusLegs.scale.set(1.5,.35,.76);
    for(const side of [-1,1]){
      const arm=ball(.22,gold,side*.48,floor+1.67,altarZ+.28);
      arm.scale.set(.72,1.6,.6);
      flame(side*2.3,floor+1.0,altarZ+.3);
    }
    // Hanging lanterns and prayer banners - keep center aisle clear.
    for(const x of [-4.3,4.3])for(const z of [-3,0,3]){
      c(.025,.025,.42,dark,x,floor+height-.72,z);
      ball(.28,scarlet,x,floor+height-1.05,z).scale.set(1,1.15,1);
      c(.29,.29,.035,gold,x,floor+height-.77,z);
      c(.29,.29,.035,gold,x,floor+height-1.3,z);
    }
    b(1.55,.025,depth-3,ochre,0,floor+.035,0);
  }else{
    // Meditation room: natural wood, translucent screens, plant wall, skylight and water.
    const moss=soft(0x75876d),slate=soft(0x879d95),sand=soft(0xdfcfb2);
    const central=tor(1.6,.12,bronze,0,floor+.038,-.35);central.rotation.x=-Math.PI/2;
    const matDisc=c(1.3,1.3,.055,sand,0,floor+.055,-.35,32);
    matDisc.castShadow=false;
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const x=Math.sin(a)*5.55,z=Math.cos(a)*5.55;
      const screen=b(1.6,3.2,.08,i%2===0?clear(0xf2ead9,.33):lightOak,x,floor+2.05,z);
      screen.rotation.y=a;
      if(i%3===0){
        c(.32,.39,.40,slate,x*.88,floor+.2,z*.88,10);
        const plant=ball(.50,moss,x*.88,floor+.63,z*.88);
        plant.scale.set(.65,1.5,.72);
      }
    }
    // Hanging wooden acoustical slats; no duplicated collision geometry on the floor.
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,x=Math.sin(a)*4.8,z=Math.cos(a)*4.8;
      beam([x,floor+4.75,z],[0,floor+5.55,0],.075,lightOak,roof);
    }
    for(const z of [-2.2,1.7])for(const x of [-3,3]){
      c(.32,.40,.44,slate,x,floor+.22,z,12);
      ball(.22,leaf,x,floor+.54,z).scale.set(1,1.65,1);
    }
    // Low center singing bowl, bowls and pebble grouping.
    c(.34,.40,.16,bronze,0,floor+.20,-.35,20);
    for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7;
      const pebble=ball(.14,warmStone,Math.cos(a)*1.55,floor+.12,-.35+Math.sin(a)*1.55);
      pebble.scale.set(1,.46,.7);
    }
  }
  // Soft task lighting, without introducing huge dynamic shadow maps.
  if(id!=='temple'){
    const p=new T.PointLight(id==='cathedral'?0xffe9d1:0xffe3ac,id==='meditation'?10:14,12,2);
    p.position.set(0,floor+height-1.5,0);root.add(p);
  }
  // Caller disposes via standard scene traversal. Return object count for diagnostics.
  return meshes.length;
}
