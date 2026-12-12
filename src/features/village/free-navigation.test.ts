import {describe,it,expect} from 'vitest';
import {freeFloor,freePath,cursorSeat,cursorPath} from './free-navigation';
import {PLACES,SEATS,START,toWorld,distance,interiorEntry} from './navigation';
function clearRoute(from:{x:number;z:number},route:{x:number;z:number}[]){let last=from;for(const p of route){for(let i=1;i<=30;i++)expect(freeFloor({x:last.x+(p.x-last.x)*i/30,z:last.z+(p.z-last.z)*i/30})).toBe(true);last=p}}
describe('커서로 직접 정하는 자리',()=>{
 it('정원과 각 실내의 임의 위치를 번호 없이 정확히 선택한다',()=>{for(const p of [{x:4.13,z:12.27},...PLACES.map(r=>toWorld(r.id,{x:0,z:3}))]){const seat=cursorSeat(p);expect(seat).not.toBeNull();expect(seat!.number).toBe(0);expect(seat!.point).toEqual(p);const route=cursorPath(START,seat!);expect(route.length).toBeGreaterThan(0);expect(distance(route.at(-1)!,p)).toBeLessThan(.000001);clearRoute(START,route)}});
 it('벽, 연못, 제단과 의자를 가로질러 걷지 않고 입구와 통로를 거친다',()=>{expect(freeFloor({x:-12,z:14})).toBe(false);expect(freeFloor(toWorld('church',{x:4.2,z:0}))).toBe(false);expect(freeFloor(toWorld('temple',{x:0,z:-1}))).toBe(false);for(const r of PLACES){const target=interiorEntry(r.id),route=freePath(START,target);expect(route.length).toBeGreaterThan(0);clearRoute(START,route)}});
 it('실제 의자/방석을 누르면 그 자리에 맞추고 의자는 통로 쪽에서 접근한다',()=>{for(const s of SEATS){expect(cursorSeat(s.point)?.id).toBe(s.id);const route=cursorPath(interiorEntry(s.room),s);expect(route.length).toBeGreaterThan(0);expect(route.at(-1)).toEqual(s.point);if(!s.floor){expect(route.at(-2)).toEqual(s.approach);const out=freePath(s.point,PLACES.find(r=>r.id===s.room)!.door);expect(out[0]).toEqual(s.approach);expect(out.length).toBeGreaterThan(1)}}});
 it('선택한 빈 바닥 자리에서 다른 곳으로 가도 장애물을 피해 정확히 도착한다',()=>{const a=toWorld('meditation',{x:2.5,z:.5}),b=toWorld('meditation',{x:-2.5,z:.5});const route=freePath(a,b);expect(route.length).toBeGreaterThan(1);clearRoute(a,route);expect(route.at(-1)).toEqual(b)});
 it('불가능한 좌표와 외부 영역은 원이나 경로를 만들지 않는다',()=>{for(const p of [{x:NaN,z:0},{x:Infinity,z:1},{x:500,z:500},{x:-12,z:14}]){expect(cursorSeat(p)).toBeNull();expect(freePath(START,p)).toEqual([])}});
});
