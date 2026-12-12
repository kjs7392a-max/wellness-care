export type RoomId='temple'|'church'|'cathedral'|'meditation';
export interface Point{x:number;z:number}
export interface Place{id:RoomId;name:string;hint:string;position:Point;yaw:number;door:Point;labelHeight:number}
const specs:[RoomId,string,string,number,number,number,number,number][]=[
 ['temple','불당','잠시 마음을 모으는 곳',-26,-19,.60,8,9],
 ['church','교회','고요히 기도하는 곳',-9,-36,.15,7,10],
 ['cathedral','성당','음악과 함께 머무는 곳',15,-36,-.32,7,12],
 ['meditation','명상룸','호흡에 집중하는 곳',30,-15,-.80,7,5],
];
export const PLACES:readonly Place[]=specs.map(([id,name,hint,x,z,yaw,d,labelHeight])=>({id,name,hint,position:{x,z},yaw,door:{x:x+Math.sin(yaw)*d,z:z+Math.cos(yaw)*d},labelHeight}));
export const START:Point={x:0,z:34};
export const NODES:Record<string,Point>={start:START,entry:{x:0,z:18},plaza:{x:0,z:4},'temple-turn':{x:-12,z:-4},'church-turn':{x:-4,z:-13},'cathedral-turn':{x:6,z:-13},'meditation-turn':{x:14,z:-3},...Object.fromEntries(PLACES.map(p=>[p.id,p.door]))};
export const OUTDOOR_EDGES:readonly [string,string][]=[['start','entry'],['entry','plaza'],...PLACES.flatMap(p=>[['plaza',p.id+'-turn'],[p.id+'-turn',p.id]] as [string,string][])];
/** Model-local coordinates share the Blender export origin; +z is the entrance. */
export function toWorld(id:RoomId,p:Point):Point{const r=placeOf(id),c=Math.cos(r.yaw),s=Math.sin(r.yaw);return {x:r.position.x+p.x*c+p.z*s,z:r.position.z-p.x*s+p.z*c}}
export function toLocal(id:RoomId,p:Point):Point{const r=placeOf(id),x=p.x-r.position.x,z=p.z-r.position.z,c=Math.cos(r.yaw),s=Math.sin(r.yaw);return {x:x*c-z*s,z:x*s+z*c}}
export interface Seat{id:string;room:RoomId;number:number;local:Point;point:Point;approach:Point;floor:boolean;hipHeight:number;yaw:number}
export const SEATS:readonly Seat[]=PLACES.flatMap(r=>{
 const positions:Point[]=r.id==='temple'?[{x:-1.15,z:2},{x:1.15,z:2}]:r.id==='meditation'?[-1.18,-.60,0,.60,1.18].map(a=>({x:Math.sin(a)*2.7,z:-.3-Math.cos(a)*2.7})):[2.2,.6,-1].flatMap(z=>[-2.2,2.2].map(x=>({x,z})));
 return positions.map((local,i)=>({id:r.id+'-seat-'+(i+1),room:r.id,number:i+1,local,point:toWorld(r.id,local),approach:toWorld(r.id,{x:local.x,z:local.z+.8}),floor:r.id==='temple'||r.id==='meditation',hipHeight:r.id==='temple'?1.65:r.id==='meditation'?1.10:1.40,yaw:r.yaw+(r.id==='meditation'?Math.atan2(-local.x,-.3-local.z):Math.PI)}));
});
export const seatOf=(id:string)=>SEATS.find(s=>s.id===id);
export const interiorEntry=(id:RoomId)=>toWorld(id,{x:0,z:3});
const interiorEdges:[string,string][]=[];
for(const r of PLACES){
 const threshold=r.id+'-threshold',foyer=r.id+'-foyer';NODES[threshold]=toWorld(r.id,{x:0,z:r.id==='meditation'?5.4:4.6});NODES[foyer]=interiorEntry(r.id);interiorEdges.push([r.id,threshold],[threshold,foyer]);
 const seats=SEATS.filter(s=>s.room===r.id);
 if(r.id==='meditation'){
  // Side aisles keep walking feet clear of the singing-bowl tray at the center.
  for(const side of [-1,1]){const name=r.id+'-aisle-'+side;NODES[name]=toWorld(r.id,{x:side*3.6,z:.8});interiorEdges.push([foyer,name]);}
  for(const seat of seats){const approach=seat.id+'-approach';NODES[approach]=seat.approach;NODES[seat.id]=seat.point;interiorEdges.push([r.id+'-aisle-'+(seat.local.x<0?-1:1),approach],[approach,seat.id]);}
 }else{
  let previous=foyer;for(const z of [...new Set(seats.map(s=>s.local.z+.8))].sort((a,b)=>b-a)){const aisle=r.id+'-aisle-'+z;NODES[aisle]=toWorld(r.id,{x:0,z});interiorEdges.push([previous,aisle]);previous=aisle;for(const seat of seats.filter(s=>s.local.z+.8===z)){const approach=seat.id+'-approach';NODES[approach]=seat.approach;NODES[seat.id]=seat.point;interiorEdges.push([aisle,approach],[approach,seat.id]);}}
 }
}
export const EDGES:readonly [string,string][]=[...OUTDOOR_EDGES,...interiorEdges];
export function roomAt(p:Point):RoomId|null{for(const r of PLACES){const q=toLocal(r.id,p);if(r.id==='meditation'?Math.hypot(q.x,q.z+.3)<5.1:Math.abs(q.x)<(r.id==='temple'?5.6:3.6)&&q.z<3.65&&q.z> -3.2)return r.id}return null}
export function floorHeight(p:Point){for(const r of PLACES){const q=toLocal(r.id,p),top=r.id==='temple'?1.37:r.id==='meditation'?.61:.66;if(Math.abs(q.x)<(r.id==='temple'?6:5.5)&&q.z<7&&q.z> -4.6)return top*Math.max(0,Math.min(1,(7-q.z)/(r.id==='temple'?4.3:2.4)))}return 0}
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const isRoom=(id:unknown):id is RoomId=>typeof id==='string'&&PLACES.some(p=>p.id===id);
export function placeOf(id:RoomId){return PLACES.find(p=>p.id===id)!}
export function projectSegment(p:Point,a:Point,b:Point){const dx=b.x-a.x,dz=b.z-a.z,length=dx*dx+dz*dz,t=length?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/length)):0;return {x:a.x+dx*t,z:a.z+dz*t}}
export function closestEdge(p:Point){let best={a:EDGES[0][0],b:EDGES[0][1],point:{...START},distance:Infinity};for(const [a,b]of EDGES){const point=projectSegment(p,NODES[a],NODES[b]),d=distance(p,point);if(d<best.distance)best={a,b,point,distance:d}}return best}
export function walkable(p:Point){return Number.isFinite(p.x)&&Number.isFinite(p.z)&&(distance(p,NODES.plaza)<7||closestEdge(p).distance<(roomAt(p)?(roomAt(p)==='meditation'?.55:.38):2.1)||PLACES.some(r=>distance(r.door,p)<2.3))}
/** Add temporary vertices on the current and destination edges; Dijkstra prevents shortcuts through buildings. */
export function pathBetween(from:Point,target:Point):Point[]{
 if(![from.x,from.z,target.x,target.z].every(Number.isFinite))return [];
 const start=closestEdge(from),end=closestEdge(target),nodes={...NODES,_from:start.point,_to:end.point},links:[string,string][]=[...EDGES,['_from',start.a],['_from',start.b],['_to',end.a],['_to',end.b]];
 if(start.a===end.a&&start.b===end.b)links.push(['_from','_to']);
 const cost:Record<string,number>={_from:0},previous:Record<string,string>={},remaining=new Set(Object.keys(nodes));
 while(remaining.size){let current:string|undefined,lowest=Infinity;for(const key of remaining)if((cost[key]??Infinity)<lowest){current=key;lowest=cost[key]}if(!current)break;remaining.delete(current);if(current==='_to')break;for(const [a,b]of links){const next=a===current?b:b===current?a:null;if(!next||!remaining.has(next))continue;const value=lowest+distance(nodes[current as keyof typeof nodes],nodes[next as keyof typeof nodes]);if(value<(cost[next]??Infinity)){cost[next]=value;previous[next]=current}}}
 if(cost._to===undefined)return [];const route:Point[]=[];let key='_to';while(key!=='_from'){route.unshift(nodes[key as keyof typeof nodes]);key=previous[key];if(!key)return []}route.unshift(start.point);if(distance(from,start.point)>.03)route.unshift({...from});
 return route.filter((p,i)=>i===0||distance(p,route[i-1])>.03);
}
export function moveToward(from:Point,to:Point,seconds:number,speed=3.3){const d=distance(from,to),step=Math.max(0,Math.min(.08,Number.isFinite(seconds)?seconds:0))*speed;if(d<=step||d<.001)return {point:{...to},done:true};return {point:{x:from.x+(to.x-from.x)/d*step,z:from.z+(to.z-from.z)/d*step},done:false}}
export function nearbyRoom(p:Point):RoomId|null{return PLACES.find(r=>distance(r.door,p)<=1.7)?.id??null}
export function avatarModel(id:string){const legacy:Record<string,string>={iseul:'haneul',byeol:'bada'};const key=legacy[id]??id;return ['haneul','bada','saebyeok','sol','noeul','baram'].includes(key)?key:'haneul'}
