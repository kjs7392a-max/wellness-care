import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_DIR, MODEL_IDS, modelOf, ROOM_3D } from "./space-3d";
import { AVATARS } from "./space-avatars";
import { SPACE_ROOMS } from "./space";

const pub = (f: string) => join(__dirname, "../../../public", MODEL_DIR, f);

describe("마음 쉼터 3D(2026-11-30)", () => {
  it("방 4개 모두 카메라·빛 값이 있다", () => {
    for (const r of SPACE_ROOMS) expect(ROOM_3D[r.id], r.id).toBeTruthy();
  });
  it("고를 수 있는 캐릭터 6명 모두 모델·동작 파일이 있고, 한 사람 모델은 2MB 이하(폰 내려받기 — 사용자 확정 「압축 + 필요한 사람만」)", () => {
    for (const a of AVATARS) {
      const id = modelOf(a.id);
      expect(MODEL_IDS).toContain(id);
      expect(existsSync(pub(`${id}.glb`)), id).toBe(true);
      expect(existsSync(pub(`${id}.anim.json`)), id).toBe(true);
      expect(statSync(pub(`${id}.glb`)).size).toBeLessThan(2_000_000);
    }
  });
  it("예전 캐릭터(이슬·별)는 비슷한 사람 모델로", () => {
    expect(modelOf("iseul")).toBe("haneul");
    expect(modelOf("byeol")).toBe("bada");
  });
});
