import { describe, expect, it } from "vitest";
import { completeMindCard, emptyMindCard, MIND_IMAGES, type MindCardAnswer } from "./mind-card";
import { mindNarrative, mindReading, mindReadingTitle } from "./mind-reflection";
const done=(images:(number|null)[]=[0,1,1]):MindCardAnswer=>completeMindCard({...emptyMindCard(),images},new Date("2026-12-07T05:00:00Z"));
describe("선택에서 마음의 욕구와 실제 디렉팅으로",()=>{
 it("미완료·잘못된 답에는 결과를 제공하지 않는다",()=>{
  expect(mindNarrative(emptyMindCard())).toBe("");expect(mindReading(emptyMindCard())).toBeNull();expect(mindNarrative({...done(),images:[null]})).toBe("");expect(mindReadingTitle(emptyMindCard())).toBe("나의 마음 디렉팅");
 });
 it("관계와 고요함은 연결과 개인 공간의 욕구로 읽고 그에 맞는 행동을 제안한다",()=>{
  const result=mindReading(done())!;expect(result.interpretation).toContain("가까워지고 싶으면서도 나만의 공간은 지키고 싶은 마음");expect(result.interpretation).toContain("함께 있을 수 있어요");expect(result.directing).toContain("오늘은 짧게 안부만 나누고 싶어");expect(result.directing).toContain("혼자 머무는 시간");expect(mindReadingTitle(done())).toBe("함께 있되, 나의 속도로");
 });
 it("모든 64개 조합에서 세 답이 반영된 해석과 실천을 각각 제공한다",()=>{
  const texts=new Set<string>(),actions=new Set<string>();for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++){
   const answer=done([a,b,c]),text=mindNarrative(answer),result=mindReading(answer)!;expect(result.interpretation.length).toBeGreaterThan(150);expect(result.directing.length).toBeGreaterThan(110);expect(text).not.toMatch(/undefined|NaN|기분이 가라앉|스트레스가 많|호르몬|진단|우울증|[0-9]+점|당신은.*유형|반드시.*효과/);
   for(const [index,choice] of [a,b,c].entries())expect(result.interpretation).toContain(MIND_IMAGES[index].choices[choice]);texts.add(text);actions.add(result.directing);
  }expect(texts.size).toBe(64);expect(actions.size).toBe(64);
 });
 it("두 번째 답을 바꾸면 해석뿐 아니라 실천 방식도 달라진다",()=>{
  const before=mindReading(done([0,0,1]))!,after=mindReading(done([0,3,1]))!;expect(before.interpretation).toContain("질서와 균형");expect(after.interpretation).toContain("생동하는 움직임");expect(after.interpretation).not.toContain("질서와 균형");expect(before.directing).not.toBe(after.directing);
 });
 it("활동 에너지 선택과 고요함을 동시에 골라도 모순 없이 해석한다",()=>{
  const result=mindReading(done([3,2,1]))!;expect(result.interpretation).toContain("나아가고 싶은 마음과 잠시 안으로 돌아오고 싶은 마음");expect(result.directing).toContain("다음 한 단계까지만");
 });
});
