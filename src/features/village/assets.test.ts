import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe,it,expect} from 'vitest';
import {PLACES} from './navigation';
describe('마음마을 모델 연결',()=>{
 it('네 승인 건물과 정원 자산은 내장 텍스처의 압축 GLB이며 외부 파일을 요청하지 않는다',()=>{
  let bytes=0;for(const name of [...PLACES.map(p=>p.id),'maple-gold','maple-red','garden-lamp','garden-gate']){const b=readFileSync(join(process.cwd(),'public/wellness/village',name+'.glb'));bytes+=b.length;expect(b.toString('ascii',0,4)).toBe('glTF');expect(b.readUInt32LE(4)).toBe(2);expect(b.readUInt32LE(8)).toBe(b.length);const n=b.readUInt32LE(12),json=JSON.parse(b.toString('utf8',20,20+n));expect(json.meshes.length).toBeGreaterThan(0);expect(json.extensionsRequired).toContain('EXT_meshopt_compression');for(const i of json.images??[]){expect(i.uri).toBeUndefined();expect(i.bufferView).toBeTypeOf('number')}expect(b.length).toBeLessThan(5_000_000)}expect(bytes).toBeLessThan(12_000_000);
 });
 it('마을은 같은 3D 장면에서 입장하고 기존 영상 화면을 열지 않는다',()=>{
  const sheet=readFileSync(join(__dirname,'../wellness/SpaceSheet.tsx'),'utf8'),village=readFileSync(join(__dirname,'Village.tsx'),'utf8');const branch=sheet.split('if (mapFirst && !listMode) return (')[1].split('if (roomId) return')[0];expect(branch).toMatch(/active=\{!changing( && !walking)?\}/); // 2026-12-12 마음 산책 중엔 마을을 멈춰 둔다expect(branch).not.toContain('<RoomView');expect(branch).not.toContain('onEnter=');expect(village).toContain('stage.current.enter(id)');
 });
});
