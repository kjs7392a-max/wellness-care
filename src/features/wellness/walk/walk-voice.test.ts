import { describe, expect, it } from "vitest";
import { pickCounselorVoice } from "./walk-voice";

const v = (name: string, lang = "ko-KR") => ({ name, lang, localService: true });
/** 2026-12-12 사용자 맥 크롬에서 잰 한국어 목소리 그대로 */
const MAC = ["유나", "Eddy (한국어(대한민국))", "Flo (한국어(대한민국))", "Grandma (한국어(대한민국))", "Grandpa (한국어(대한민국))", "Reed (한국어(대한민국))", "Rocko (한국어(대한민국))", "Sandy (한국어(대한민국))", "Shelley (한국어(대한민국))", "Google 한국의"].map((n) => v(n)).concat(v("Samantha", "en-US"));
const EDGE = ["Microsoft Heami - Korean (Korean)", "Microsoft InJoon Online (Natural) - Korean (Korea)", "Microsoft SunHi Online (Natural) - Korean (Korea)", "Microsoft HyunsuMultilingual Online (Natural) - Korean (Korea)"].map((n) => v(n));
const ANDROID = [v("한국어 대한민국"), v("English United States", "en-US")];

describe("상담사 목소리 — 남성 상담사는 남성 목소리", () => {
  it("맥·아이폰: 40대 남성은 Reed, 30대 남성은 Eddy, 여성은 남성 목소리를 빼고 고른다", () => {
    expect(pickCounselorVoice(MAC, { gender: "m", age: 40 })).toMatchObject({ voice: { name: expect.stringMatching(/^Reed/) }, male: true, pitch: 1 });
    expect(pickCounselorVoice(MAC, { gender: "m", age: 30 }).voice?.name).toMatch(/^Eddy/);
    expect(pickCounselorVoice(MAC, { gender: "m", age: 50 })).toMatchObject({ voice: { name: expect.stringMatching(/^Reed/) }, pitch: 0.93 });
    const f = pickCounselorVoice(MAC, { gender: "f", age: 30 });
    expect(f.voice?.name).not.toMatch(/reed|eddy|rocko|grandpa/i);
  });
  it("윈도 엣지: 남성은 InJoon(Natural), 여성은 SunHi(Natural)", () => {
    expect(pickCounselorVoice(EDGE, { gender: "m", age: 40 }).voice?.name).toMatch(/InJoon/);
    expect(pickCounselorVoice(EDGE, { gender: "f", age: 20 }).voice?.name).toMatch(/SunHi/);
  });
  it("남성 목소리가 없는 기기(안드로이드 대부분): 같은 목소리를 낮게 읽고 male:false 로 알린다", () => {
    const p = pickCounselorVoice(ANDROID, { gender: "m", age: 40 });
    expect(p.voice?.name).toBe("한국어 대한민국");
    expect(p.male).toBe(false);
    expect(p.pitch).toBeLessThan(0.85);
  });
  it("한국어 목소리가 아예 없으면 voice:null(말풍선만)", () => {
    expect(pickCounselorVoice([v("Samantha", "en-US")], { gender: "m", age: 40 }).voice).toBeNull();
  });
});
