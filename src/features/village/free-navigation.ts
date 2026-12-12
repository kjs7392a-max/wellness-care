import {PLACES,toLocal,roomAt,floorHeight,distance,SEATS,type Point,type Seat} from './navigation';
const trees=[[-12,28],[13,30],[-17,15],[19,14],[-38,-8],[-39,-29],[-26,-39],[-21,-49],[-2,-51],[9,-52],[27,-49],[36,-35],[44,-18],[43,5],[-36,8],[34,25]];
/** Floor clearance, including solid walls, pew rows, shrine, pond and tree trunks. */
export function freeFloor(p:Point){
 if(!Number.isFinite(p.x)||!Number.isFinite(p.z)||Math.abs(p.x)>51||p.z>40||p.z< -54)return false;
 if(((p.x+12)/4.6)**2+((p.z-14)/5.5)**2<1||trees.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<.8))return false;
 // Entrance gate pillars; center opening remains passable.
 if(Math.abs(p.z-26)<.65&&Math.abs(p.x)>2.1&&Math.abs(p.x)<3.8)return false;
 for(const r of PLACES){const q=toLocal(r.id,p);
  if(r.id==='meditation'){
   const radius=Math.hypot(q.x,q.z+.3);if(radius>6.45)continue;
   if(Math.abs(q.x)<1.2&&q.z>3.8)return true;
   if(radius>4.65)return false;
   if(Math.hypot(q.x,q.z+.3)<1.05)return false;
   return true;
  }
  const temple=r.id==='temple',outer=temple?6.9:6.35;
  if(Math.abs(q.x)>outer||q.z>7.5||q.z< -5.1)continue;
  if(Math.abs(q.x)<(temple?1.45:.78)&&q.z>=3.3)return true;
  if(Math.abs(q.x)>(temple?5.35:3.65)||q.z>3.3||q.z< -3.05)return false;
  if(temple){if(q.z<.7&&Math.abs(q.x)<2.25)return false;}
  else{if(q.z< -1.7&&Math.abs(q.x)<1.35)return false;for(const z of [2.2,.6,-1])for(const x of [-2.2,2.2])if(Math.abs(q.x-x)<1.33&&Math.abs(q.z-z)<.52)return false;}
  return true;
 }
 return true;
}
function clear(a:Point,b:Point){const n=Math.ceil(distance(a,b)/.12);for(let i=0;i<=n;i++)if(!freeFloor({x:a.x+(b.x-a.x)*i/Math.max(n,1),z:a.z+(b.z-a.z)*i/Math.max(n,1)}))return false;return true}
/** Local A* with no diagonal corner cutting; endpoints remain the exact cursor position. */
export function freePath(from:Point,to:Point):Point[]{
 if(!freeFloor(to))return [];if(!freeFloor(from)){const seat=SEATS.find(s=>!s.floor&&distance(s.point,from)<.55);if(!seat)return [];const rest=freePath(seat.approach,to);return rest.length?[seat.approach,...rest]:[]}if(clear(from,to))return [{...to}];
 const step=.4,minX=-51,minZ=-54,width=256,height=236,key=(x:number,z:number)=>z*width+x,point=(k:number):Point=>({x:minX+(k%width)*step,z:minZ+Math.floor(k/width)*step});
 const nearest=(p:Point)=>{const x=Math.round((p.x-minX)/step),z=Math.round((p.z-minZ)/step);let best=-1,d=Infinity;for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const i=x+a,j=z+b;if(i<0||j<0||i>=width||j>=height)continue;const k=key(i,j),v=point(k),n=distance(v,p);if(n<d&&freeFloor(v)&&clear(p,v)){best=k;d=n}}return best};
 const start=nearest(from),end=nearest(to);if(start<0||end<0)return [];
 const cost=new Map<number,number>([[start,0]]),prev=new Map<number,number>(),heap:{k:number;f:number}[]=[],closed=new Set<number>(),allowed=new Map<number,boolean>();
 const push=(v:{k:number;f:number})=>{heap.push(v);let i=heap.length-1;while(i){const parent=(i-1)>>1;if(heap[parent].f<=v.f)break;heap[i]=heap[parent];i=parent}heap[i]=v};
 const pop=()=>{const first=heap[0],last=heap.pop()!;if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(last.f<=heap[c].f)break;heap[i]=heap[c];i=c}heap[i]=last}return first};
 const valid=(k:number)=>{if(!allowed.has(k))allowed.set(k,freeFloor(point(k)));return allowed.get(k)!};push({k:start,f:distance(from,to)});
 while(heap.length&&closed.size<60000){const {k}=pop();if(closed.has(k))continue;if(k===end){const path:Point[]=[{...to}];let at=end;while(at!==start){path.unshift(point(at));at=prev.get(at)!}path.unshift(point(start));const short:Point[]=[];let a=from;while(path.length){let n=path.length-1;while(n>0&&!clear(a,path[n]))n--;const next=path[n];short.push(next);path.splice(0,n+1);a=next}return short}closed.add(k);const x=k%width,z=Math.floor(k/width);for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nz<0||nx>=width||nz>=height)continue;const next=key(nx,nz);if(closed.has(next)||!valid(next)||(dx&&dz&&(!valid(key(x+dx,z))||!valid(key(x,z+dz)))))continue;const value=cost.get(k)!+step*Math.hypot(dx,dz);if(value<(cost.get(next)??Infinity)){cost.set(next,value);prev.set(next,k);push({k:next,f:value+distance(point(next),to)})}}}
 return [];
}
export function cursorSeat(p:Point):Seat|null{
 const fixed=SEATS.find(s=>distance(s.point,p)<.55);if(fixed)return fixed;
 if(!freeFloor(p))return null;const room=roomAt(p),r=room?PLACES.find(r=>r.id===room)!:null;
 return {id:'cursor',room:room??'meditation',number:0,point:{...p},local:r?toLocal(r.id,p):{...p},approach:{...p},floor:true,hipHeight:floorHeight(p)+.24,yaw:r?r.yaw+Math.PI:Math.PI};
}
export function cursorPath(from:Point,seat:Seat){
 if(seat.number){const approach=freePath(from,seat.approach);return approach.length?[...approach,seat.point]:[]}
 return freePath(from,seat.point);
}
