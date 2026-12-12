import {describe,it,expect} from 'vitest';
import {dragOrbit,orbitOffset} from './camera-orbit';
describe('앉은 상태의 상하좌우 둘러보기',()=>{
 it('실내·실외, 앉기·서기 모든 조합에서 수평·수직 드래그가 실제 카메라 위치를 바꾼다',()=>{for(const inside of [true,false])for(const seated of [true,false]){const base={yaw:0,tilt:.42,zoom:7.3},a=orbitOffset(base,inside,seated),b=orbitOffset(dragOrbit(base,80,0),inside,seated),c=orbitOffset(dragOrbit(base,0,80),inside,seated);expect(b.x).not.toBeCloseTo(a.x);expect(c.y).not.toBeCloseTo(a.y);expect(c.z).not.toBeCloseTo(a.z)}});
 it('앉아 있어도 휠 확대·축소가 적용되고 극점에서 카메라가 뒤집히지 않는다',()=>{expect(orbitOffset({yaw:0,tilt:.42,zoom:4},true,true).z).toBeLessThan(orbitOffset({yaw:0,tilt:.42,zoom:9},true,true).z);expect(dragOrbit({yaw:0,tilt:0,zoom:7},0,100000).tilt).toBe(1.18);expect(dragOrbit({yaw:0,tilt:0,zoom:7},0,-100000).tilt).toBe(-.35)});
});
