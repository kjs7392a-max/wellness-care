/**
 * 마음정원 V2 재질 패스 - 실제 3D 표면에 적용하는 절차적 PBR 질감.
 * 외부 JPG를 평면에 붙이지 않고 3D 표면의 UV에 목재 결, 타일, 거친 돌,
 * 금속/유약 재질을 반복 배치한다. Native GLB 고해상도 자산 도입 전의 품질 패스.
 */
import * as T from "three";

export type Surface="wood"|"stone"|"marble"|"roof"|"plaster"|"gold"|"floor"|"tile"|"paint";
const clamp=(n:number)=>Math.max(0,Math.min(255,n));
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

export function makeSurfaceMaterial(color:number,surface:Surface,roughness?:number):T.MeshStandardMaterial{
  const metalness=surface==="gold"?.72:surface==="roof"?.14:0;
  const rough=roughness??(surface==="gold"?.30:surface==="marble"?.38:surface==="tile"?.50:surface==="wood"?.72:surface==="stone"?.88:.83);
  const material=new T.MeshStandardMaterial({color,roughness:rough,metalness,side:T.DoubleSide});
  // Unit tests can instantiate models without a browser canvas.
  if(typeof document==="undefined")return material;
  const size=256,canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const context=canvas.getContext("2d");
  if(!context)return material;
  const rng=seeded((color*1664525)^(surface.length*479001599));
  const image=context.createImageData(size,size),data=image.data;
  const variation=surface==="wood"?47:surface==="stone"?43:surface==="roof"?31:surface==="plaster"?19:surface==="gold"?12:28;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    let base=215;
    if(surface==="wood"){
      const knots=Math.sin(x*.095+Math.sin(y*.022)*3.3)+Math.sin(x*.30+Math.sin(y*.016)*2.3)*.45;
      base=211+knots*14+Math.sin(x*.91)*5;
    }else if(surface==="stone"||surface==="marble"){
      const grain=Math.sin(x*.035+Math.sin(y*.048)*5)+Math.sin(y*.028+x*.052)*.65;
      const vein=Math.abs(Math.sin(y*.081+x*.035+Math.sin(x*.017)*4.0));
      base=205+grain*7-(surface==="marble"&&vein>.94?28:0);
    }else if(surface==="roof"){
      const row=Math.floor(y/28),xpos=(x+(row%2)*27)%54;
      const joint=Math.min(xpos,54-xpos)<2||y%28<2;
      base=joint?135:206+Math.sin(x*.14+y*.06)*10;
    }else if(surface==="floor"||surface==="tile"){
      const joint=(x%48<2||y%48<2);
      const tileIndex=(Math.floor(x/48)+Math.floor(y/48))%2;
      base=joint?125:tileIndex?211:229;
    }else if(surface==="plaster"){
      base=221+Math.sin(x*.32+y*.25)*3;
    }else if(surface==="paint"){
      const paintEdge=(Math.sin(x*.16)*Math.cos(y*.13));
      base=220+paintEdge*12;
    }else if(surface==="gold"){
      base=227+Math.sin(x*.038+y*.08)*7;
    }
    const v=clamp(base+(rng()-.5)*variation);
    data[i]=clamp(v+2);data[i+1]=v;data[i+2]=clamp(v-4);data[i+3]=255;
  }
  context.putImageData(image,0,0);
  if(surface==="wood"){
    context.strokeStyle="rgba(44,26,17,.13)";context.lineWidth=1;
    for(let i=0;i<22;i++){
      const x=rng()*256;
      context.beginPath();context.moveTo(x,0);
      context.bezierCurveTo(x+6,rng()*90,x-7,160,x+4,256);context.stroke();
    }
  }
  if(surface==="stone"||surface==="marble"){
    context.strokeStyle="rgba(66,60,53,.13)";context.lineWidth=.8;
    for(let i=0;i<8;i++){
      let x=rng()*256,y=rng()*256;
      context.beginPath();context.moveTo(x,y);
      for(let j=0;j<8;j++){x+=6+rng()*15;y+=(rng()-.5)*18;context.lineTo(x,y)}
      context.stroke();
    }
  }
  if(surface==="gold"){
    context.strokeStyle="rgba(255,240,172,.15)";
    for(let i=0;i<32;i++){const y=rng()*256;context.beginPath();context.moveTo(0,y);context.lineTo(256,y+(rng()-.5)*2);context.stroke();}
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(surface==="wood"?3:surface==="floor"?4:surface==="roof"?6:2,surface==="wood"?2:surface==="roof"?6:2);
  map.anisotropy=8;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  material.map=map;
  // Tangent-space normal map, generated from the height field. Unlike a
  // color-only texture it gives stone joints, timber grain and roof tiles
  // actual micro-lighting from different viewing angles.
  const normalCanvas=document.createElement("canvas");
  normalCanvas.width=normalCanvas.height=size;
  const nctx=normalCanvas.getContext("2d");
  if(nctx){
    const normal=nctx.createImageData(size,size);
    const nd=normal.data;
    const sample=(x:number,y:number)=>data[((y+size)%size*size+(x+size)%size)*4+1]/255;
    const strength=surface==="stone"?.8:surface==="roof"?1.0:surface==="wood"?.55:surface==="gold"?.16:.5;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=(sample(x+1,y)-sample(x-1,y))*strength;
      const dy=(sample(x,y+1)-sample(x,y-1))*strength;
      const inv=1/Math.hypot(dx,dy,1),i=(y*size+x)*4;
      nd[i]=clamp(128-dx*inv*127);
      nd[i+1]=clamp(128-dy*inv*127);
      nd[i+2]=clamp(128+inv*127);
      nd[i+3]=255;
    }
    nctx.putImageData(normal,0,0);
    const normalTexture=new T.CanvasTexture(normalCanvas);
    normalTexture.wrapS=normalTexture.wrapT=T.RepeatWrapping;
    normalTexture.repeat.copy(map.repeat);
    normalTexture.anisotropy=8;
    material.normalMap=normalTexture;
    material.normalScale.set(.75,.75);
  }
  material.needsUpdate=true;
  return material;
}
