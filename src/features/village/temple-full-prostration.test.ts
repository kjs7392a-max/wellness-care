import { describe, expect, it } from "vitest";
import { FULL_PROSTRATION_SECONDS, fullProstrationAt } from "./temple-full-prostration";

describe("temple full prostration", () => {
  it("transitions from standing to prayer, knees, full prostration, palms raised, then returns", () => {
    expect(fullProstrationAt(0).phase).toBe("standing");
    expect(fullProstrationAt(1.7).phase).toBe("prayer");
    expect(fullProstrationAt(3).phase).toBe("kneeling");
    expect(fullProstrationAt(4.5).phase).toBe("prostrating");
    expect(fullProstrationAt(5.6).phase).toBe("palms-up");
    expect(fullProstrationAt(7.9).phase).toBe("rising");
    expect(fullProstrationAt(10).phase).toBe("sitting");
    expect(fullProstrationAt(FULL_PROSTRATION_SECONDS).done).toBe(true);
  });
  it("shows both upturned palms only during prostration", () => {
    expect(fullProstrationAt(1.6).palmsUp).toBe(0);
    expect(fullProstrationAt(5.7).palmsUp).toBeGreaterThan(.95);
    expect(fullProstrationAt(8).palmsUp).toBe(0);
  });
  it("resets all pose weights at the end without leaving the avatar kneeling", () => {
    const end=fullProstrationAt(FULL_PROSTRATION_SECONDS);
    expect(end.kneeling).toBe(0);
    expect(end.prostrate).toBe(0);
    expect(end.standing).toBe(0);
    expect(end.prayer).toBe(0);
  });
});
