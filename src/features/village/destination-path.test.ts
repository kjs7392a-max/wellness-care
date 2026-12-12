import {describe,it,expect} from 'vitest';
import {destinationPath} from './destination-path';
import {PLACES,START,NODES,OUTDOOR_EDGES,projectSegment,distance,interiorEntry} from './navigation';
const onRoad=(p:{x:number;z:number})=>OUTDOOR_EDGES.some(([a,b])=>distance(p,projectSegment(p,NODES[a],NODES[b]))<.001);
describe('목적지 자동 이동은 실제 길을 따른다',()=>{
 it('입구와 모든 건물 사이에서 잔디로 지름길을 만들지 않는다',()=>{for(const from of [START,...PLACES.map(p=>p.door)])for(const r of PLACES){const route=destinationPath(from,r.id);expect(route.length).toBeGreaterThan(0);expect(route.at(-1)).toEqual(r.door);let previous=from;for(const p of route){for(let i=0;i<=30;i++)expect(onRoad({x:previous.x+(p.x-previous.x)*i/30,z:previous.z+(p.z-previous.z)*i/30})).toBe(true);previous=p}}});
 it('명상룸으로 갈 때 정원 광장과 명상룸 갈림길을 차례로 지난다',()=>{const route=destinationPath(START,'meditation');const plaza=route.findIndex(p=>distance(p,NODES.plaza)<.001),turn=route.findIndex(p=>distance(p,NODES['meditation-turn'])<.001);expect(plaza).toBeGreaterThan(-1);expect(turn).toBeGreaterThan(plaza)});
 it('실내에서 다른 건물로 가면 현재 건물 문을 지나 마을 길에 합류한다',()=>{for(const from of PLACES){const route=destinationPath(interiorEntry(from.id),'meditation'),door=route.findIndex(p=>distance(p,from.door)<.001);expect(door).toBeGreaterThanOrEqual(0);expect(route.slice(door).every(onRoad)).toBe(true)}});
 it('잔디에서 시작해도 길에 복귀한 다음에는 계속 길을 따른다',()=>{const route=destinationPath({x:8,z:15},'meditation');const first=route.findIndex(onRoad);expect(first).toBeGreaterThanOrEqual(0);expect(route.slice(first).every(onRoad)).toBe(true)});
});
