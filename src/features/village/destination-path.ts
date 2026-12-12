import {OUTDOOR_EDGES,NODES,pathBetween,projectSegment,distance,placeOf,roomAt,type Point,type RoomId} from './navigation';
import {freeFloor,freePath} from './free-navigation';
/** Return to the nearest path (or the room's door), then follow the rendered path network. */
export function destinationPath(from:Point,id:RoomId):Point[]{
 const target=placeOf(id).door,current=roomAt(from);
 if(current){const exit=placeOf(current).door,inside=freePath(from,exit);if(!inside.length)return [];return [...inside,...pathBetween(exit,target)]}
 const candidates=OUTDOOR_EDGES.map(([a,b])=>projectSegment(from,NODES[a],NODES[b])).filter(freeFloor).sort((a,b)=>distance(from,a)-distance(from,b));
 for(const anchor of candidates){const approach=freePath(from,anchor);if(!approach.length)continue;return [...approach,...pathBetween(anchor,target)]}
 return [];
}
