import { describe, it, expect } from "vitest";
import { cupsToRate, dayName, journalCups, journalDays } from "./journal";
import { peopleOf, WAITING_MS } from "@/lib/brew/cup";
import type { Brew, Config, Profile } from "@/lib/types";

const min = { id: "m", household_id: "h", name: "Min" }, kris = { id: "k", household_id: "h", name: "Kris" };
const members: Profile[] = [min, kris];
const cfg = { taster2: "Kris" } as Config;
const NOON = new Date(2026, 5, 15, 12).getTime();
const brew = (o: Partial<Brew>): Brew => ({ id: "b", logged_by: "m", rate_for: null, session_id: null, guest: false, pending: false, note: null, stars: null, stars2: null, taster1: null, taster2: null, started_at: String(NOON), ...o }) as Brew;
const seen = (brews: Brew[], who: Profile) => journalCups(brews, who, peopleOf(who, members, cfg), members);

const split = [
  brew({ id: "a", session_id: "s", stars: 4, taster1: "Min", note: "jammy" }),
  brew({ id: "z", session_id: "s", rate_for: "k", pending: true }),
];

describe("journalCups", () => {
  it("shows a split session as one cup and opens your own half", () => {
    expect(seen(split, min)).toMatchObject([{ id: "a", me: 4, partner: null, pending: true, note: { text: "jammy", by: null } }]);
    expect(seen(split, kris)).toMatchObject([{ id: "z", me: null, partner: 4, note: { text: "jammy", by: "Min" } }]);
  });

  it("orders newest first and keeps guest and unrated cups", () => {
    const cups = seen([brew({ id: "old", started_at: "1" }), brew({ id: "guest", guest: true })], min);
    expect(cups.map((c) => [c.id, c.guest, c.pending])).toEqual([["guest", true, false], ["old", false, false]]);
  });
});

describe("journalDays", () => {
  it("cuts by local calendar day, not by 24 hours", () => {
    const lateLast = new Date(2026, 5, 14, 23).getTime();
    const today = new Date(2026, 5, 15).getTime();
    const days = journalDays(seen([brew({ id: "a" }), brew({ id: "b", started_at: String(lateLast) })], min), today);
    expect(days.map((d) => [d.daysAgo, d.cups.length])).toEqual([[0, 1], [1, 1]]);
    expect([dayName(0, NOON), dayName(1, lateLast)]).toEqual(["Today", "Yesterday"]);
    expect(dayName(5, new Date(2025, 11, 30).getTime(), NOON)).toContain("2025");
  });
});

describe("cupsToRate", () => {
  const now = NOON + WAITING_MS + 1;
  const waiting = (who: Profile, brews: Brew[]) => cupsToRate(seen(brews, who), who, members, now).map((c) => c.id);

  it("lists only your own old pending cups, never guest ones", () => {
    expect(waiting(kris, split)).toEqual(["z"]);
    expect(waiting(min, split)).toEqual([]);
    expect(waiting(min, [brew({ pending: true, guest: true })])).toEqual([]);
    expect(waiting(min, [brew({ pending: true, started_at: String(now - 1000) })])).toEqual([]);
  });
});
