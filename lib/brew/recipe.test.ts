import { describe, it, expect, beforeEach } from "vitest";
import { SEED_CONFIG as config } from "@/lib/domain/seed";
import { brewableBags, cupToLog, dayWord, defaultAudience, startFor, startOn } from "./recipe";
import { clearRating, loadRating, saveRating, EMPTY_RATING } from "./drafts";
import { cupSides, peopleOf } from "./cup";
import type { Brew, Coffee, Profile } from "@/lib/types";

const coffee = (o: Partial<Coffee> = {}): Coffee => ({ id: "c", household_id: "h", name: "C", roaster: "R", notes: [], roast: "light", grams: 250, frozen_grams: 0, roasted_at: "2020-01-01", archived: false, ...o }) as Coffee;
const brew = (o: Partial<Brew>): Brew => ({ id: "b", coffee_id: "c", brewer_id: config.brewers[0].id, dose: 15, water: 250, bypass: 0, temp: 93, grind: 5, ratio: 16.7, water_type: "tap", started_at: "1", logged_by: "m", rate_for: null, session_id: null, stars: null, stars2: null, taster1: null, taster2: null, ...o }) as Brew;
const [one, two] = config.brewers;
const min: Profile = { id: "m", household_id: "h", name: "Min" }, kris: Profile = { id: "k", household_id: "h", name: "Kris" };

describe("where a cup starts from", () => {
  it("last time's brewer and recipe, waiting cups included", () => {
    const s = startFor(coffee(), [brew({ started_at: "1" }), brew({ id: "n", started_at: "9", brewer_id: two.id, grind: 7, pending: true })], config)!;
    expect([s.brewer.id, s.recipe.grind, s.last?.id]).toEqual([two.id, 7, "n"]);
  });
  it("a new coffee borrows the brewer's last recipe but claims no last time", () => {
    const s = startOn(coffee(), one, [brew({ coffee_id: "other", grind: 9 })], config);
    expect([s.recipe.grind, s.last]).toEqual([9, null]);
  });
  it("an unused brewer uses its own starting recipe and the usual water", () => {
    expect(startOn(coffee(), one, [], config).recipe).toMatchObject({ dose: one.dose, water_type: config.default_water });
  });
  it("no brewers, no starting point", () => {
    expect(startFor(coffee(), [], { ...config, brewers: [] })).toBeNull();
  });
  it("only an OXO defaults to a split, and only with someone to split with", () => {
    const oxo = { ...one, short: "OXO" };
    expect([defaultAudience(oxo, true), defaultAudience(oxo, false), defaultAudience({ ...one, id: "x", short: "V60" }, true)]).toEqual(["split", "me", "me"]);
  });
});

it("offers drinkable bags by last brewed, then frozen ones, never finished ones", () => {
  const bags = [coffee({ id: "ice", frozen_grams: 250, frozen_at: "2020-02-01" }), coffee({ id: "a" }), coffee({ id: "b" }), coffee({ id: "gone", archived: true })];
  expect(brewableBags(bags, [brew({ coffee_id: "b" })]).map((c) => c.id)).toEqual(["b", "a", "ice"]);
});

describe("cupToLog", () => {
  const base = { coffee: coffee(), brewer: one, recipe: { dose: 20, water: 200, bypass: 100, temp: 90, grind: 5, ratio: 0, water_type: "tap" }, profile: min, partnerId: "k", brews: [], now: 5 };
  it("a split is one pour in two joined rows", () => {
    const [a, b] = cupToLog({ ...base, audience: "split" });
    expect(a.session_id).toBeTruthy();
    expect([a.session_id === b.session_id, a.rate_for, b.rate_for, a.ratio, a.id !== b.id]).toEqual([true, null, "k", 15, true]);
  });
  it("hands a partner's cup over, and marks a guest's", () => {
    expect(cupToLog({ ...base, audience: "partner" }).map((b) => [b.rate_for, b.session_id])).toEqual([["k", null]]);
    expect(cupToLog({ ...base, audience: "guest" })[0]).toMatchObject({ guest: true, rate_for: null });
  });
});

describe("cupSides", () => {
  const people = peopleOf(min, [min, kris], config);
  const at = (rows: Brew[]) => { const s = cupSides(rows, people, [min, kris]); return [s.me && [s.me.row.id, s.me.slot], s.partner && [s.partner.row.id, s.partner.slot]]; };
  it("puts the second person in the second slot of a single cup", () => {
    expect(at([brew({})])).toEqual([["b", 1], ["b", 2]]);
    expect(at([brew({ taster1: "Kris", stars: 4 })])).toEqual([["b", 2], ["b", 1]]);
  });
  it("gives each half of a split its own row", () => {
    expect(at([brew({ session_id: "s" }), brew({ id: "z", session_id: "s", rate_for: "k" })])).toEqual([["b", 1], ["z", 1]]);
  });
});

it("names days the way you'd say them", () => {
  const now = new Date(2026, 5, 10, 9).getTime(), at = (d: number, h: number) => dayWord(new Date(2026, 5, d, h).getTime(), now);
  expect([at(10, 7), at(9, 23), at(8, 8)]).toEqual(["earlier today", "yesterday", "Monday"]);
  expect(at(1, 8)).toMatch(/1 Jun/);
});

describe("rating drafts", () => {
  beforeEach(() => sessionStorage.clear());
  it("keeps one per cup", () => {
    saveRating("a", { ...EMPTY_RATING, stars: 4 }); saveRating("b", { ...EMPTY_RATING, note: "jam" });
    clearRating("a");
    expect([loadRating("a"), loadRating("b")?.note]).toEqual([null, "jam"]);
  });
  it("survives a corrupt store", () => {
    sessionStorage.setItem("brewlog:ratings:v1", "{nope");
    expect(loadRating("a")).toBeNull();
  });
});
