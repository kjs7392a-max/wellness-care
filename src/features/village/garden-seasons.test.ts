import {describe,it,expect} from "vitest";
import {koreanSeason,SEASON_KO} from "./garden-seasons";

describe("마음정원 한국 계절 자동 전환",()=>{
 it("uses Asia/Seoul time at the month boundary",()=>{
   expect(koreanSeason(new Date("2027-02-28T14:59:59Z"))).toBe("winter");
   expect(koreanSeason(new Date("2027-02-28T15:00:00Z"))).toBe("spring");
 });
 it("classifies each of the four seasons",()=>{
   expect(koreanSeason(new Date("2027-04-15T00:00:00Z"))).toBe("spring");
   expect(koreanSeason(new Date("2027-07-15T00:00:00Z"))).toBe("summer");
   expect(koreanSeason(new Date("2027-10-15T00:00:00Z"))).toBe("autumn");
   expect(koreanSeason(new Date("2026-12-28T13:00:00Z"))).toBe("winter");
 });
 it("provides Korean labels",()=>{
   expect(SEASON_KO.winter).toBe("겨울");
 });
});
