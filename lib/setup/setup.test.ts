import { describe, expect, it } from "vitest";
import { SEED_COFFEES, SEED_CONFIG } from "@/lib/domain/seed";
import { roasterKey } from "@/lib/domain";
import { addWater, blankBrewer, finishBrewer, removeBrewer, removeWater, restoreBrewer, restoreWater } from "./kit";
import { moveReadyFrom, roasterGroups } from "./roasters";

describe("kit edits", () => {
  it("removes a brewer and puts it back in place, keeping later edits", () => {
    const config = { ...SEED_CONFIG, brewers: ["a", "b", "c"].map((id) => ({ ...blankBrewer(), id })) };
    const next = removeBrewer(config, 1)!;
    const restored = restoreBrewer({ ...next, rest_days: 9 }, config.brewers[1], 1);
    expect(restored.brewers.map((b) => b.id)).toEqual(["a", "b", "c"]);
    expect(restored.rest_days).toBe(9);
    expect(restoreBrewer(restored, config.brewers[1], 1)).toBe(restored);
  });
  it("keeps the last brewer", () => {
    expect(removeBrewer({ ...SEED_CONFIG, brewers: [blankBrewer()] }, 0)).toBeNull();
  });
  it("hands the default water on, and back", () => {
    const config = { ...SEED_CONFIG, waters: ["tap", "filtered"], default_water: "tap" };
    const next = removeWater(config, "tap");
    expect(next.default_water).toBe("filtered");
    expect(restoreWater(next, "tap", 0, true)).toEqual(config);
  });
  it("ignores blank and repeated waters", () => {
    const config = { ...SEED_CONFIG, waters: ["tap"] };
    expect(addWater(config, " tap ")).toBeNull();
    expect(addWater(config, "  ")).toBeNull();
    expect(addWater(config, " soft ")!.waters).toEqual(["tap", "soft"]);
  });
  it("fills in a new brewer", () => {
    expect(finishBrewer(blankBrewer(), "x")).toMatchObject({ name: "New brewer", short: "New br", ratio: 16 });
  });
});

describe("roaster windows", () => {
  it("keeps the window length, capped at a year", () => {
    expect(moveReadyFrom({ rest_days: 28, peak_days: 56 }, 14)).toEqual({ rest_days: 14, peak_days: 42 });
    expect(moveReadyFrom({ rest_days: 28, peak_days: 56 }, 360).peak_days).toBe(365);
  });
  it("splits shelf, past and hidden, and never loses a window or a hide", () => {
    const [a, b] = [SEED_COFFEES[0], { ...SEED_COFFEES[1], roaster: "Gone Co", archived: true }];
    const windows = { ghost: { name: "Ghost", rest_days: 5, peak_days: 20 } };
    const g = roasterGroups([a, b], windows, [roasterKey(a.roaster), "lost"]);
    expect(g.shelf.map((r) => r.name)).toEqual(["Ghost"]);
    expect(g.past.map((r) => r.name)).toEqual(["Gone Co"]);
    expect(g.hidden.map((r) => r.key).sort()).toEqual([roasterKey(a.roaster), "lost"].sort());
  });
});
