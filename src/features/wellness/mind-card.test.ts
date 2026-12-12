import { describe, expect, it } from "vitest";
import { completeMindCard, drawMindImageOrder, emptyMindCard, imagesComplete, MIND_IMAGES, MIND_TEST_IMAGE_COUNT, pictureDirecting, type MindCardAnswer } from "./mind-card";
const now=new Date("2026-12-07T05:00:00Z");
const answer=(changes:Partial<MindCardAnswer>={}):MindCardAnswer=>({...emptyMindCard(),images:[0,1,2],...changes});
describe("세 그림만으로 완료되는 마음카드",()=>{
 it("원본 세 그림과 4개 선택지를 유지하며 추가 상태 항목을 수집하지 않는다",()=>{
  expect(MIND_IMAGES.map(i=>i.title)).toEqual(["마음의 잔상","마음의 분위기","직관의 선택"]);expect(MIND_TEST_IMAGE_COUNT).toBe(3);
  expect(MIND_IMAGES.every(i=>i.choices.length===4)).toBe(true);expect(drawMindImageOrder()).toEqual([0,1,2]);
  expect(Object.keys(emptyMindCard()).sort()).toEqual(["version","images","imageOrder","completedAt"].sort());
 });
 it("기분·스트레스·남은 힘 없이 세 답만으로 완료한다",()=>{
  const a=answer(),done=completeMindCard(a,now);expect(done.completedAt).toBe(now.toISOString());expect(a.completedAt).toBeNull();expect(done.images).toEqual(a.images);
 });
 it("하나라도 고르지 않았으면 완료할 수 없다",()=>{
  for(let i=0;i<3;i++){const images=[0,0,0];images[i]=null as unknown as number;const a=answer({images});expect(imagesComplete(a)).toBe(false);expect(completeMindCard(a,now).completedAt).toBeNull()}
 });
 it("잘못된 순서·응답 범위를 거부한다",()=>{
  for(const imageOrder of [[0,0,1],[0,1],[0,1,3],[0,1,-1],[0,1,0.5]])expect(imagesComplete(answer({imageOrder}))).toBe(false);
  for(const images of [[0,0],[0,0,0,0],[-1,0,0],[4,0,0],[NaN,0,0],[0,Infinity,0],[0,0.5,0]])expect(imagesComplete(answer({images}))).toBe(false);
 });
 it("이전 그림에서 선택을 바꾸면 그 응답만 바뀌고 새 테스트는 초기화된다",()=>{
  const a=answer({imageOrder:[2,0,1]});const changed={...a,images:[3,1,2]};expect(completeMindCard(changed,now).imageOrder).toEqual([2,0,1]);expect(a.images).toEqual([0,1,2]);expect(emptyMindCard().images).toEqual([null,null,null]);
 });
});
describe("선택 직후 이미지 감상",()=>{
 it("모든 12개 선택에 사진과 연결된 서로 다른 문구를 제공한다",()=>{
  const texts=new Set<string>();for(let image=0;image<3;image++)for(let choice=0;choice<4;choice++){
   const text=pictureDirecting(image,choice);expect(text.length).toBeGreaterThan(70);expect(text).toBe(pictureDirecting(image,choice));expect(text).not.toMatch(/호르몬|코르티솔|옥시토신|우울증|전문의|무의식|당신은.*성향/);texts.add(text);
  }expect(texts.size).toBe(12);
 });
 it("미선택·범위 밖·비정수로는 풀이를 만들지 않는다",()=>{
  for(const [image,choice] of [[0,null],[0,-1],[0,4],[3,0],[-1,0],[0.5,0],[0,0.5],[NaN,0]] as const)expect(pictureDirecting(image,choice)).toBe("");
 });
});
