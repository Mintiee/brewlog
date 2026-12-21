import { describe, it, expect } from "vitest";
import { cupRows, cupScores, peopleOf, splitWaiting, WAITING_MS } from "./cup";
import type { Brew, Config, Profile } from "@/lib/types";

const min = { id: "m", household_id: "h", name: "Min" }, kris = { id: "k", household_id: "h", name: "Kris" };
const members: Profile[] = [min, kris];
const cfg = { taster2: "Kris" } as Config;
const brew = (o: Partial<Brew>): Brew => ({ id: "b", logged_by: "m", rate_for: null, session_id: null, stars: null, stars2: null, taster1: null, taster2: null, started_at: "0", ...o }) as Brew;
const seen = (rows: Brew[], who: Profile) => {
  const s = cupScores(rows, peopleOf(who, members, cfg), members);
  return [s.me?.stars ?? null, s.partner?.stars ?? null];
};

describe("cupScores", () => {
  it("reads two scores on one row the right way round on either phone", () => {
    const b = [brew({ stars: 5, taster1: "Min", stars2: 3, taster2: "Kris" })];
    expect(seen(b, min)).toEqual([5, 3]);
    expect(seen(b, kris)).toEqual([3, 5]);
  });

  it("joins the halves of a split, before and after rate_for is cleared", () => {
    const a = brew({ id: "a", session_id: "s", stars: 4, taster1: "Min" });
    const waiting = brew({ id: "z", session_id: "s", rate_for: "k" });
    const rated = brew({ id: "z", session_id: "s", stars: 2, taster1: "Kris" });
    expect(seen(cupRows(a, [waiting, a]), min)).toEqual([4, null]);
    expect(seen(cupRows(a, [a, rated]), min)).toEqual([4, 2]);
    expect(seen(cupRows(rated, [a, rated]), kris)).toEqual([2, 4]);
  });

  it("a cup handed over belongs to the person it was sent to", () => {
    expect(cupScores([brew({ rate_for: "k" })], peopleOf(kris, members, cfg), members).me?.brewId).toBe("b");
    expect(cupScores([brew({ rate_for: "k" })], peopleOf(min, members, cfg), members).me).toBeNull();
  });

  it("matches a person across duplicate profiles by name", () => {
    const dup = { ...min, id: "m2" };
    const people = peopleOf(dup, [...members, dup], cfg);
    expect(people.partner).toBe("Kris");
    expect(cupScores([brew({ stars: 4 })], people, members).me?.stars).toBe(4);
  });
});

it("moves unrated cups out of the bar after a day", () => {
  const now = 10 * WAITING_MS, at = (ms: number, id: string) => brew({ id, started_at: String(now - ms) });
  const { fresh, old } = splitWaiting([at(WAITING_MS + 1, "old"), at(60e3, "new"), at(5e3, "newest")], now);
  expect(fresh.map((b) => b.id)).toEqual(["newest", "new"]);
  expect(old.map((b) => b.id)).toEqual(["old"]);
});
