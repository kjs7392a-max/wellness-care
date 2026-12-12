import {describe,it,expect} from 'vitest';
import {nextDistance,nextStop,readReward,PATHS,type Stop} from './journey';
describe('순례길 첫 체험',()=>{
 it('탭 복귀나 긴 프레임으로 목적지까지 뛰지 않는다',()=>{expect(nextDistance(0,100,180)).toBeCloseTo(.44);expect(nextDistance(179.9,.1,180)).toBe(180);expect(nextDistance(4,-1,180)).toBe(4);expect(nextDistance(NaN,.1,180)).toBe(0)});
 it('체크포인트는 순서대로 한 번씩만 열리고 완주 전에 완주 보상을 열지 않는다',()=>{const seen=new Set<Stop>();expect(nextStop(.1,seen)).toBe(null);expect(nextStop(.3,seen)).toBe('fork');seen.add('fork');expect(nextStop(.3,seen)).toBe(null);expect(nextStop(.7,seen)).toBe('rest');seen.add('rest');expect(nextStop(.999,seen)).toBe(null);expect(nextStop(1,seen)).toBe('finish');seen.add('finish');expect(nextStop(1,seen)).toBe(null)});
 it('두 길은 출발과 도착이 같고 가운데에서 갈라진다',()=>{expect(PATHS.forest.slice(0,4)).toEqual(PATHS.village.slice(0,4));expect(PATHS.forest.slice(6)).toEqual(PATHS.village.slice(6));expect(PATHS.forest[4]).not.toEqual(PATHS.village[4])});
 it('깨진 저장 데이터는 무시하고 획득 전에 착용할 수 없다',()=>{expect(readReward('broken')).toEqual({scarf:false,equipped:false});expect(readReward('{"scarf":false,"equipped":true}').equipped).toBe(false);expect(readReward('{"scarf":true,"equipped":true}')).toEqual({scarf:true,equipped:true});expect(readReward('{"scarf":"true"}').scarf).toBe(false)});
});
