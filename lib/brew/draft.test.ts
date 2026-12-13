import { describe, it, expect, beforeEach } from "vitest";
import { loadDraft, saveDraft, clearDraft } from "./draft";
import { EMPTY_RATING } from "@/components/brew/RatingFields";

const recipe = { dose: 15, ratio: 16, water: 240, bypass: 0, temp: 94, grind: 20, water_type: "filtered" } as never;

describe("brew flow draft", () => {
  beforeEach(() => sessionStorage.clear());

  it("round-trips an in-progress rating", () => {
    const rating = { ...EMPTY_RATING, stars: 4, note: "jammy" };
    saveDraft("rate", { coffeeId: "c1", brewerId: "b1", recipe, rateBrewId: "br1", rating });
    expect(loadDraft()).toEqual({ step: "rate", coffeeId: "c1", brewerId: "b1", recipe, rateBrewId: "br1", rating });
  });

  it("drops rating fields for pre-log steps", () => {
    saveDraft("how", { coffeeId: "c1", brewerId: null, recipe: null, rateBrewId: "br1", rating: EMPTY_RATING });
    expect(loadDraft()).toEqual({ step: "how", coffeeId: "c1", brewerId: null, recipe: null });
  });

  it("clears on transient steps", () => {
    saveDraft("how", { coffeeId: "c1", brewerId: null, recipe: null });
    saveDraft("logged", { coffeeId: "c1", brewerId: null, recipe: null });
    expect(loadDraft()).toBeNull();
  });

  it("rejects a rate draft without a brew and garbage", () => {
    sessionStorage.setItem("brewflow:draft:v2", JSON.stringify({ step: "rate", coffeeId: "c1" }));
    expect(loadDraft()).toBeNull();
    sessionStorage.setItem("brewflow:draft:v2", "{not json");
    expect(loadDraft()).toBeNull();
  });

  it("clearDraft removes it", () => {
    saveDraft("what", { coffeeId: "c1", brewerId: null, recipe: null });
    clearDraft();
    expect(loadDraft()).toBeNull();
  });
});
