import * as T from 'three';
export function buildLandscape(scene:T.Scene,curves:readonly T.CatmullRomCurve3[]){
 let seed=714;const r=()=>{seed=seed*16807%2147483647;return (seed-1)/2147483646};
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
 const texture=(paint:(c:CanvasRenderingContext2D,n:number)=>void,repeat=1)=>{const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d')!;paint(g,512);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;textures.add(t);return t};
 const grain=(g:CanvasRenderingContext2D,n:number,count:number,light:string,dark:string)=>{for(let i=0;i<count;i++){g.globalAlpha=.08+r()*.2;g.fillStyle=r()>.5?light:dark;const x=r()*n,y=r()*n,s=.4+r()*2;g.fillRect(x,y,s,s)}g.globalAlpha=1};
 const dirt=texture((g,n)=>{g.fillStyle='#a69774';g.fillRect(0,0,n,n);for(let i=0;i<550;i++){const x=r()*n,y=r()*n;g.fillStyle=['#b9ad91','#c4b89d','#8d886f','#d0c4a7'][i%4];g.beginPath();g.ellipse(x,y,1+r()*7,1+r()*4,r()*6,0,Math.PI*2);g.fill()}grain(g,n,20000,'#fff8d6','#453e2b')});
 const grass=texture((g,n)=>{g.fillStyle='#53613a';g.fillRect(0,0,n,n);for(let i=0;i<650;i++){g.globalAlpha=.1;g.fillStyle=['#7c854f','#8c8250','#304b32'][i%3];g.beginPath();g.ellipse(r()*n,r()*n,5+r()*25,5+r()*20,0,0,Math.PI*2);g.fill()}g.globalAlpha=1;grain(g,n,35000,'#c5b97b','#23392a')},55);
 const stone=texture((g,n)=>{g.fillStyle='#66685a';g.fillRect(0,0,n,n);for(let y=-30,row=0;y<n;y+=64,row++)for(let x=-90;x<n;x+=110){const xx=x+(row%2?55:0),h=51+r()*11;g.fillStyle=['#a09e87','#b0aa92','#969782','#bab09a','#898e7c'][Math.floor(r()*5)];g.beginPath();g.roundRect(xx+3,y+3,100+r()*8,h,5);g.fill();g.strokeStyle='#d1c7b073';g.lineWidth=1;g.stroke()}grain(g,n,25000,'#f6edcf','#353c31')});
 stone.repeat.set(2,2);
 const tiles=texture((g,n)=>{g.fillStyle='#754e39';g.fillRect(0,0,n,n);for(let y=0;y<n;y+=64)for(let x=0;x<n;x+=32){const grad=g.createLinearGradient(x,y,x+32,y);grad.addColorStop(0,'#704e3b');grad.addColorStop(.5,'#b77f55');grad.addColorStop(1,'#8e5e42');g.fillStyle=grad;g.fillRect(x+1,y+1,30,61);g.strokeStyle='#c7976470';g.strokeRect(x+2,y+2,27,59)}grain(g,n,12000,'#e4bd8a','#413b2c')});
 const wood=texture((g,n)=>{g.fillStyle='#65503a';g.fillRect(0,0,n,n);for(let i=0;i<450;i++){g.globalAlpha=.08+r()*.15;g.strokeStyle=i%2?'#d1b48a':'#1b271f';g.beginPath();const x=r()*n;g.moveTo(x,0);g.bezierCurveTo(x+5,160,x-8,350,x+3,512);g.stroke()}g.globalAlpha=1;for(let x=0;x<n;x+=64){g.fillStyle='#263225';g.fillRect(x,0,2,n)}});
 const m=(color:string,map?:T.Texture,bump=.04)=>{const o=new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:bump,roughness:.98});materials.add(o);return o};
 const stoneMat=m('#f0e4c9',stone,.1),roofMat=m('#f5ddba',tiles,.04),woodMat=m('#d5bd91',wood,.06),plaster=m('#dfd1ad'),trim=m('#b8ac8c'),dark=m('#303b35'),shutter=m('#516a61'),pathMat=m('#eee2c8',dirt,.065),grassMat=m('#d0cda0',grass,.025);
 const add=(geo:T.BufferGeometry,material:T.Material,parent:T.Object3D=scene,shadow=true)=>{geometries.add(geo);const o=new T.Mesh(geo,material);o.castShadow=shadow;o.receiveShadow=true;parent.add(o);return o};
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material,parent:T.Object3D=scene)=>{const o=add(new T.BoxGeometry(w,h,d),material,parent);o.position.set(x,y,z);return o};
 const samples=curves.flatMap(c=>c.getSpacedPoints(160));
 const distanceToPath=(x:number,z:number)=>{let best=Infinity;for(const p of samples)best=Math.min(best,(p.x-x)**2+(p.z-z)**2);return Math.sqrt(best)};
 const height=(x:number,z:number)=>T.MathUtils.smoothstep(distanceToPath(x,z),5,28)*(1.6+Math.sin(x*.08)*Math.cos(z*.04)*1.3);
 const terrain=new T.PlaneGeometry(520,520,100,100);terrain.rotateX(-Math.PI/2);terrain.translate(0,-.06,-90);const pos=terrain.getAttribute('position');for(let i=0;i<pos.count;i++)pos.setY(i,height(pos.getX(i),pos.getZ(i))-.07);terrain.computeVertexNormals();add(terrain,grassMat,scene,false);
 for(const curve of curves){const vs:number[]=[],uv:number[]=[],ix:number[]=[];for(let i=0;i<=300;i++){const p=curve.getPointAt(i/300),t=curve.getTangentAt(i/300);const w=2.05+Math.sin(i*.37)*.075;vs.push(p.x-t.z*w,.02,p.z+t.x*w,p.x+t.z*w,.02,p.z-t.x*w);uv.push(0,i/12,1,i/12);if(i<300){const j=i*2;ix.push(j,j+2,j+1,j+1,j+2,j+3)}}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vs,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();add(geo,pathMat,scene,false)}
 // Dry-stone walls make the opening approach read as a built place rather than an empty plane.
 const blockGeo=new T.BoxGeometry(1,.36,.65);geometries.add(blockGeo);const wall=new T.InstancedMesh(blockGeo,stoneMat,300);wall.castShadow=true;wall.receiveShadow=true;scene.add(wall);const dummy=new T.Object3D();let wi=0;
 for(const side of [-1,1])for(let z=14;z>-36;z-=1.05){const x=(z<-7?(z+7)*.13:0)+side*4.4;for(let row=0;row<3;row++){dummy.position.set(x+side*(r()-.5)*.15,row*.32+.16,z+(row%2)*.48);dummy.rotation.set((r()-.5)*.04,(r()-.5)*.14,(r()-.5)*.03);dummy.scale.set(.9+r()*.12,.9+r()*.2,1);dummy.updateMatrix();if(wi<300)wall.setMatrixAt(wi++,dummy.matrix)}}wall.count=wi;
 const house=(x:number,z:number,scale=1)=>{const g=new T.Group();scene.add(g);g.position.set(x,0,z);g.rotation.y=x<0?.12:-.16;g.scale.setScalar(scale);
  box(0,1.65,0,6.8,3.3,5.4,stoneMat,g);box(0,3.02,0,6.9,.16,5.5,trim,g);
  const sh=new T.Shape();sh.moveTo(-3.9,0);sh.lineTo(0,2);sh.lineTo(3.9,0);sh.closePath();const roof=add(new T.ExtrudeGeometry(sh,{depth:6.1,bevelEnabled:false}),roofMat,g);roof.position.set(0,3.25,-3.05);
  for(const x of [-3.85,3.85])box(x,3.26,0,.17,.18,6.25,woodMat,g);
  box(0,1.1,2.73,1.22,2.2,.12,woodMat,g);box(0,2.28,2.76,1.55,.22,.25,trim,g);box(-.76,1.1,2.76,.2,2.2,.25,trim,g);box(.76,1.1,2.76,.2,2.2,.25,trim,g);box(.4,1.05,2.83,.07,.07,.06,roofMat,g);box(0,.08,3.1,1.8,.16,1.1,stoneMat,g);
  for(const wx of [-2.25,2.25]){box(wx,1.95,2.73,.9,1.15,.09,dark,g);box(wx,1.95,2.83,.05,1.15,.06,trim,g);box(wx,1.95,2.83,.9,.05,.06,trim,g);box(wx,1.29,2.85,1.2,.15,.3,trim,g);for(const side of [-1,1])box(wx+side*.65,1.95,2.83,.35,1.25,.12,shutter,g);box(wx,1.08,2.93,1,.25,.35,woodMat,g)}
  box(2,4.4,-.7,.7,1.8,.8,stoneMat,g);box(2,5.34,-.7,.9,.13,1,trim,g);
  for(let i=0;i<6;i++){const pot=add(new T.CylinderGeometry(.2,.13,.36,10),roofMat,g);pot.position.set(-2.7+i*.95,.2,3.35);const leaves=add(new T.SphereGeometry(.28,8,6),shutter,g);leaves.position.set(-2.7+i*.95,.6,3.35)}
 };
 house(-8.8,3,1.1);house(8.9,-9,.9);house(25,-54);house(25,-68,.9);house(14,-145);house(-13,-154,1.1);
 const chapel=new T.Group();chapel.position.set(0,0,-169);scene.add(chapel);box(0,3.2,0,8,6.4,9,stoneMat,chapel);
 const roofShape=new T.Shape();roofShape.moveTo(-4.6,0);roofShape.lineTo(0,2.6);roofShape.lineTo(4.6,0);roofShape.closePath();const roof=add(new T.ExtrudeGeometry(roofShape,{depth:10,bevelEnabled:false}),roofMat,chapel);roof.position.set(0,6.4,-5);
 const arch=new T.Shape();arch.moveTo(-.9,0);arch.lineTo(-.9,2.5);arch.absarc(0,2.5,.9,Math.PI,0,true);arch.lineTo(.9,0);arch.closePath();const door=add(new T.ExtrudeGeometry(arch,{depth:.12,bevelEnabled:false}),woodMat,chapel);door.position.set(0,0,4.56);
 for(const x of [-1.13,1.13])box(x,1.4,4.64,.3,2.8,.35,trim,chapel);const archRing=add(new T.TorusGeometry(1.07,.16,6,24,Math.PI),trim,chapel);archRing.position.set(0,2.5,4.7);
 for(let i=0;i<3;i++)box(0,.12+i*.17,5.15-i*.23,3,.2,1.2,stoneMat,chapel);
 box(-3.7,5.1,2.4,2.3,10.2,2.7,stoneMat,chapel);box(-3.7,8.7,3.79,1.15,1.7,.13,dark,chapel);box(-3.7,10.3,2.4,2.7,.25,3.1,trim,chapel);box(-3.7,11.12,2.4,.15,1.45,.15,woodMat,chapel);box(-3.7,11.4,2.4,.8,.15,.15,woodMat,chapel);
 const glass=add(new T.CircleGeometry(.7,24),shutter,chapel);glass.position.set(0,4.8,4.57);const ring=add(new T.TorusGeometry(.76,.12,6,24),trim,chapel);ring.position.set(0,4.8,4.62);
 // Layered foliage: shared instanced geometry keeps the much denser vegetation affordable.
 const trunkGeo=new T.CylinderGeometry(.18,.36,5,8),crownGeo=new T.SphereGeometry(1,9,7);geometries.add(trunkGeo);geometries.add(crownGeo);
 const trunks=new T.InstancedMesh(trunkGeo,woodMat,125),crowns=new T.InstancedMesh(crownGeo,m('#ffffff'),125*7);trunks.castShadow=true;crowns.castShadow=true;crowns.receiveShadow=true;scene.add(trunks,crowns);let ti=0,ci=0;
 const leafTexture=texture((g,n)=>{g.clearRect(0,0,n,n);for(let i=0;i<55;i++){g.save();g.translate(r()*n,r()*n);g.rotate(r()*7);g.fillStyle=['#758345','#8b9250','#536c3b','#a1a368'][i%4];g.beginPath();g.ellipse(0,0,5+r()*15,3+r()*8,0,0,Math.PI*2);g.fill();g.restore()}});
 const leafMat=new T.MeshStandardMaterial({map:leafTexture,transparent:false,alphaTest:.42,side:T.DoubleSide,roughness:1});materials.add(leafMat);const leafGeo=new T.PlaneGeometry(3,3);geometries.add(leafGeo);const leafPlanes=new T.InstancedMesh(leafGeo,leafMat,125*12);scene.add(leafPlanes);let li=0;
 const treePositions:[number,number][]=[];for(let i=0;i<125;i++){const x=(r()-.5)*130,z=23-r()*215;if(distanceToPath(x,z)<6.7)continue;if((Math.abs(x+9)<5&&Math.abs(z-3)<7)||(Math.abs(x-9)<5&&Math.abs(z+9)<7))continue;treePositions.push([x,z])}
 for(const [x,z] of treePositions){const y=height(x,z),h=.8+r()*.5;dummy.position.set(x,y+2.4*h,z);dummy.rotation.set(0,r()*7,(r()-.5)*.08);dummy.scale.set(h,h,h);dummy.updateMatrix();trunks.setMatrixAt(ti++,dummy.matrix);
  for(let j=0;j<7;j++){dummy.position.set(x+(r()-.5)*4*h,y+(4.4+r()*2)*h,z+(r()-.5)*4*h);dummy.scale.set((1.35+r()*.7)*h,(1.1+r()*.7)*h,(1.3+r()*.6)*h);dummy.rotation.set(r(),r()*7,r());dummy.updateMatrix();crowns.setMatrixAt(ci++,dummy.matrix);crowns.setColorAt(ci-1,new T.Color().setHSL(.19+r()*.08,.2+r()*.15,.22+r()*.13))}
  for(let j=0;j<12;j++){dummy.position.set(x+(r()-.5)*6*h,y+(3.9+r()*3)*h,z+(r()-.5)*6*h);dummy.scale.setScalar(.8+r()*.5);dummy.rotation.set(r()*3,r()*6,r()*3);dummy.updateMatrix();leafPlanes.setMatrixAt(li++,dummy.matrix)}
 }trunks.count=ti;crowns.count=ci;leafPlanes.count=li;
 // Blades and meadow flowers replace scattered geometric balls on the ground.
 const bladeGeo=new T.ConeGeometry(.055,.55,3);geometries.add(bladeGeo);const blades=new T.InstancedMesh(bladeGeo,m('#82854e'),2200);scene.add(blades);let bi=0;
 for(let i=0;i<2200;i++){const x=(r()-.5)*85,z=18-r()*190,d=distanceToPath(x,z);if(d<2.5)continue;dummy.position.set(x,height(x,z)+.16,z);dummy.scale.set(.6+r(),.5+r(),.6+r());dummy.rotation.set((r()-.5)*.3,r()*7,(r()-.5)*.3);dummy.updateMatrix();blades.setMatrixAt(bi++,dummy.matrix)}blades.count=bi;
 const rockGeo=new T.DodecahedronGeometry(1,1);geometries.add(rockGeo);const rocks=new T.InstancedMesh(rockGeo,stoneMat,160);rocks.castShadow=true;scene.add(rocks);for(let i=0;i<160;i++){const c=curves[i%curves.length],p=c.getPointAt(r()),t=c.getTangentAt(r()),side=i%2?1:-1;dummy.position.set(p.x-t.z*side*(2.7+r()*1.5),.1,p.z+t.x*side*(2.7+r()*1.5));dummy.scale.set(.18+r()*.45,.1+r()*.15,.17+r()*.35);dummy.rotation.set(r(),r()*7,r());dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix)}
 for(let i=0;i<11;i++){const hill=add(new T.SphereGeometry(1,32,18),m(i%2?'#70816a':'#87917a'),scene,false);hill.position.set((i-5)*45,-15,-225-r()*35);hill.scale.set(40+r()*35,25+r()*23,40)}
 // Wooden resting bench and traditional yellow route markers.
 for(const x of [-12,-10.8])box(x,.43,-89,.15,.85,.22,woodMat);for(let i=0;i<3;i++)box(-11.4,.83,-88.7-i*.24,2.1,.13,.2,woodMat);box(-11.4,1.25,-89.4,2.1,.6,.14,woodMat);
 for(const [x,z] of [[-3,0],[-9,-32],[-11,-82],[4,-145]]){box(x,.85,z,.3,1.7,.3,stoneMat);box(x,1.35,z+.17,.65,.5,.08,shutter);const arrow=add(new T.ConeGeometry(.13,.5,3),m('#e9be58'));arrow.rotation.z=-Math.PI/2;arrow.position.set(x,1.35,z+.23)}
 return {dispose(){scene.remove(wall,trunks,crowns,leafPlanes,blades,rocks);for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose()}};
}
