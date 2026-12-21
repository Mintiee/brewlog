import { describe, expect, it } from "vitest";
import { buildCoffeeStats } from "@/lib/domain/derive";
import { daysAgoISO, todayMidnightMs } from "@/lib/domain";
import type { Brew, Coffee } from "@/lib/types";
import { bagAverages, bestCup, physicalCups, shelfSections, stripDays } from "./shelf";
import { freshLine, setFrozen } from "./bag";
import { applyEdit, editFields, missingFields, scannedFields } from "./form";

const today = todayMidnightMs();
const DAY = 86400000;
const coffee = (p: Partial<Coffee> = {}): Coffee => ({
  id: "c", roaster: "Sey", name: "Hamasho", origin: "Ethiopia", region: "Sidama", varietals: [], process: "Washed",
  roast: "light", roasted_at: daysAgoISO(35), rest_days: 28, peak_days: 56, grams: 250, frozen_grams: 0,
  frozen_at: null, thawed_at: null, archived: false, notes: [], cc: "et", ...p,
});
const brew = (p: Partial<Brew> = {}): Brew => ({
  id: "b", coffee_id: "c", brewer_id: "v60", dose: 15, water: 240, bypass: 0, temp: 96, grind: 5, ratio: 16,
  water_type: "", started_at: String(today), rest_days: null, rated_at: null, logged_by: "me", pending: false,
  rate_for: null, session_id: null, guest: false, stars: null, stars2: null, taster1: null, taster2: null,
  acidity: null, sweetness: null, body: null, clarity: null, note: null, ...p,
});
const people = { me: "Ann", partner: "Bo", partnerId: "bo" };
const members = [{ id: "me", household_id: "h", name: "Ann" }, { id: "bo", household_id: "h", name: "Bo" }];

describe("strip", () => {
  it("counts a split session once and puts today last", () => {
    const brews = [
      brew({ id: "1", session_id: "s", rate_for: "bo" }),
      brew({ id: "2", session_id: "s" }),
      brew({ id: "3", coffee_id: "d", started_at: String(today - 13 * DAY) }),
      brew({ id: "4", started_at: String(today - 14 * DAY) }),
    ];
    expect(physicalCups(brews)[0].id).toBe("2");
    const days = stripDays(brews, today);
    expect(days[13]).toEqual(["c"]);
    expect(days[0]).toEqual(["d"]);
    expect(days.flat()).toHaveLength(2);
  });
});

describe("shelf sections", () => {
  it("orders ready bags by last brewed, then oldest roast, and files the rest", () => {
    const coffees = [
      coffee({ id: "new", roasted_at: daysAgoISO(30) }),
      coffee({ id: "old", roasted_at: daysAgoISO(40) }),
      coffee({ id: "brewed", roasted_at: daysAgoISO(29) }),
      coffee({ id: "rest", roasted_at: daysAgoISO(3) }),
      coffee({ id: "past", roasted_at: daysAgoISO(90) }),
      coffee({ id: "ice", frozen_grams: 250, frozen_at: daysAgoISO(1) }),
      coffee({ id: "part", frozen_grams: 100, frozen_at: daysAgoISO(30), roasted_at: daysAgoISO(31) }),
      coffee({ id: "gone", grams: 15 }),
      coffee({ id: "done", archived: true }),
    ];
    const brews = [brew({ coffee_id: "brewed" }), brew({ id: "x", coffee_id: "gone" })];
    const s = shelfSections(coffees, brews, buildCoffeeStats(coffees, brews));
    const ids = (v: { coffee: Coffee }[]) => v.map((b) => b.coffee.id);
    expect(ids(s.ready)).toEqual(["brewed", "old", "part", "new"]);
    expect(ids(s.resting)).toEqual(["rest"]);
    expect(ids(s.past)).toEqual(["past"]);
    expect(ids(s.frozen)).toEqual(["ice"]);
    expect(ids(s.empty)).toEqual(["gone"]);
    expect(ids(s.finished)).toEqual(["done"]);
  });
});

describe("scores", () => {
  const brews = [
    brew({ id: "1", stars: 5, taster1: "Ann" }),
    brew({ id: "2", stars: 4, stars2: 5, taster1: "Ann", taster2: "Bo", started_at: String(today - DAY) }),
    brew({ id: "3" }),
  ];
  it("averages each person", () => {
    expect(bagAverages("c", brews, people, members)).toEqual({ me: 4.5, partner: 5 });
  });
  it("picks the best cup by the mean of those who rated", () => {
    expect(bestCup(brews, brews, people, members)?.id).toBe("1");
    expect(bestCup([brews[2]], brews, people, members)).toBeNull();
  });
});

describe("freezer", () => {
  const t = "2026-05-01";
  it("going in keeps the freeze date and clears the thaw", () => {
    expect(setFrozen(coffee({ frozen_at: "2026-04-01", thawed_at: "2026-04-02" }), 0, 100, 200, t))
      .toMatchObject({ frozen_grams: 100, frozen_at: "2026-04-01", thawed_at: null });
    expect(setFrozen(coffee(), 0, 300, 200, t)).toMatchObject({ frozen_grams: 200, frozen_at: t });
  });
  it("a partial thaw only lowers the grams; the last gram out records the thaw", () => {
    const c = coffee({ frozen_grams: 100, frozen_at: "2026-04-01" });
    expect(setFrozen(c, 100, 40, 200, t)).toEqual({ ...c, frozen_grams: 40 });
    expect(setFrozen(c, 100, 0, 200, t)).toEqual({ ...c, frozen_grams: 0, thawed_at: t });
    expect(setFrozen(c, 100, 100, 200, t)).toBeNull();
  });
  it("places today along the line", () => {
    expect(freshLine(36, 28, 56)).toEqual({ resting: 28, best: 28, fading: 16, at: 0.5 });
    expect(freshLine(400, 28, 56).at).toBe(1);
  });
});

describe("form", () => {
  it("flags a link's roast date", () => {
    const f = scannedFields({ roaster: "Sey", varietals: ["SL28", "SL34"] }, true)!;
    expect(f.varietal).toBe("SL28, SL34");
    expect(missingFields(f)).toEqual(["name", "origin", "roastedAt"]);
    expect(scannedFields({ name: "x" }, false)).toBeNull();
  });
  it("stores what's left plus what's used, and brings a finished bag back", () => {
    const c = coffee({ archived: true, producer: null });
    const next = applyEdit(c, { ...editFields(c, 0), grams: 40 }, [c], 250);
    expect(next).toMatchObject({ grams: 290, archived: false, producer: null, roasted_at: c.roasted_at });
  });
});
