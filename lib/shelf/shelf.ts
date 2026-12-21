/** What the Shelf shows: which bags go where, and the two-week strip. */
import { cupScores, cupRows, type People } from "@/lib/brew/cup";
import { daysAgoFromStartedAt, resolveWindows } from "@/lib/domain";
import type { CoffeeStat } from "@/lib/domain/derive";
import { EMPTY_STAT } from "@/lib/domain/derive";
import type { Brew, Coffee, Profile } from "@/lib/types";

const ts = (b: Brew) => Number(b.started_at);

/** One row per physical cup (a split session is one), newest first. The row
 *  kept is the logger's own half. */
export function physicalCups(brews: Brew[]): Brew[] {
  const bySession = new Map<string, Brew>();
  const out: Brew[] = [];
  for (const b of brews) {
    if (!b.session_id) { out.push(b); continue; }
    const seen = bySession.get(b.session_id);
    if (!seen || (seen.rate_for != null && b.rate_for == null)) bySession.set(b.session_id, b);
  }
  return out.concat([...bySession.values()]).sort((a, b) => ts(b) - ts(a));
}

/** The coffee of each cup over the last `days` days, oldest day first (today last),
 *  cups within a day in the order they were made. */
export function stripDays(brews: Brew[], todayMs: number, days = 14): string[][] {
  const out: string[][] = Array.from({ length: days }, () => []);
  for (const b of physicalCups(brews).reverse()) {
    const ago = daysAgoFromStartedAt(b.started_at, todayMs);
    if (ago < days) out[days - 1 - ago].push(b.coffee_id);
  }
  return out;
}

export interface ShelfBag {
  coffee: Coffee;
  stat: CoffeeStat;
}

export interface ShelfSections {
  ready: ShelfBag[];
  past: ShelfBag[];
  resting: ShelfBag[];
  frozen: ShelfBag[];
  /** Nothing left, but not marked finished yet. */
  empty: ShelfBag[];
  finished: ShelfBag[];
}

/**
 * Where each bag sits. A partly frozen bag goes by its thawed part.
 * Ready bags: most recently brewed first, then the oldest roast.
 */
export function shelfSections(coffees: Coffee[], brews: Brew[], stats: Map<string, CoffeeStat>): ShelfSections {
  const s: ShelfSections = { ready: [], past: [], resting: [], frozen: [], empty: [], finished: [] };
  for (const coffee of coffees) {
    const stat = stats.get(coffee.id) ?? EMPTY_STAT;
    const bag = { coffee, stat };
    if (coffee.archived) s.finished.push(bag);
    else if (stat.active <= 0 && stat.frozen <= 0) s.empty.push(bag);
    else if (stat.status.state === "frozen") s.frozen.push(bag);
    else if (stat.status.state === "resting") s.resting.push(bag);
    else if (stat.status.state === "past") s.past.push(bag);
    else s.ready.push(bag);
  }

  const lastBrewed = new Map<string, number>();
  for (const b of brews) lastBrewed.set(b.coffee_id, Math.max(lastBrewed.get(b.coffee_id) ?? 0, ts(b)));
  const oldestRoast = (a: ShelfBag, b: ShelfBag) => (a.coffee.roasted_at || "").localeCompare(b.coffee.roasted_at || "");

  s.ready.sort((a, b) => (lastBrewed.get(b.coffee.id) ?? 0) - (lastBrewed.get(a.coffee.id) ?? 0) || oldestRoast(a, b));
  s.past.sort((a, b) => b.stat.status.day - a.stat.status.day);
  s.resting.sort((a, b) => daysUntilReady(a) - daysUntilReady(b));
  s.frozen.sort(oldestRoast);
  return s;
}

export function daysUntilReady({ coffee, stat }: ShelfBag): number {
  return Math.max(0, resolveWindows(coffee).rest - stat.status.day);
}

export interface Averages { me: number | null; partner: number | null }

/** Each person's average across a bag's cups. */
export function bagAverages(coffeeId: string, brews: Brew[], people: People, members: Profile[]): Averages {
  const mine: number[] = [];
  const theirs: number[] = [];
  for (const cup of physicalCups(brews.filter((b) => b.coffee_id === coffeeId))) {
    const s = cupScores(cupRows(cup, brews), people, members);
    if (s.me?.stars != null) mine.push(s.me.stars);
    if (s.partner?.stars != null) theirs.push(s.partner.stars);
  }
  const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  return { me: avg(mine), partner: avg(theirs) };
}

/** The cup with the highest score across whoever rated it; more raters, then the
 *  newer cup, break ties. null when nothing is rated. */
export function bestCup(cups: Brew[], brews: Brew[], people: People, members: Profile[]): Brew | null {
  let best: { cup: Brew; mean: number; n: number } | null = null;
  for (const cup of cups) {
    const s = cupScores(cupRows(cup, brews), people, members);
    const v = [s.me?.stars, s.partner?.stars].filter((x): x is number => x != null);
    if (!v.length) continue;
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    const better = !best || mean > best.mean || (mean === best.mean && (v.length > best.n || (v.length === best.n && ts(cup) > ts(best.cup))));
    if (better) best = { cup, mean, n: v.length };
  }
  return best?.cup ?? null;
}
