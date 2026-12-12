export interface Orbit{yaw:number;tilt:number;zoom:number}
export function dragOrbit(o:Orbit,dx:number,dy:number):Orbit{return {...o,yaw:o.yaw-dx*.005,tilt:Math.max(-.35,Math.min(1.18,o.tilt+dy*.005))}}
export function orbitOffset(o:Orbit,inside:boolean,seated:boolean){const radius=inside?(seated?3.6:3.2)*o.zoom/7.3:o.zoom;return {x:-Math.sin(o.yaw)*Math.cos(o.tilt)*radius,y:Math.sin(o.tilt)*radius,z:Math.cos(o.yaw)*Math.cos(o.tilt)*radius}}
