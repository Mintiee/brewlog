import { activeGrams, coffeeStatus, defaultsFor, parseTs, recipeRatio, remainingGrams, restForBrew } from "@/lib/domain";
import type { Brew, Brewer, Coffee, Config, Profile, Recipe } from "@/lib/types";

export type Audience = "me" | "partner" | "split" | "guest";

export const recipeOf = (b: Pick<Brew, keyof Recipe>): Recipe =>
  ({ dose: b.dose, water: b.water, bypass: b.bypass || 0, temp: b.temp, grind: b.grind, ratio: b.ratio, water_type: b.water_type });

const newest = (brews: Brew[], match: (b: Brew) => boolean): Brew | null =>
  brews.reduce<Brew | null>((best, b) => (match(b) && (!best || parseTs(b.started_at) > parseTs(best.started_at)) ? b : best), null);

export interface StartingPoint {
  brewer: Brewer;
  recipe: Recipe;
  /** The cup of this coffee the numbers came from. Null when it's a first. */
  last: Brew | null;
}

/** What this coffee starts from on a brewer: its last cup there, else the last cup of
 *  anything on that brewer, else the brewer's own starting recipe. */
export function startOn(coffee: Coffee, brewer: Brewer, brews: Brew[], config: Config): StartingPoint {
  const last = newest(brews, (b) => b.coffee_id === coffee.id && b.brewer_id === brewer.id);
  const seed = last ?? newest(brews, (b) => b.brewer_id === brewer.id);
  return { brewer, last, recipe: seed ? recipeOf(seed) : { ...defaultsFor(coffee, brewer), water_type: config.default_water } };
}

/** Last time's brewer and recipe, so the usual cup is two taps. */
export function startFor(coffee: Coffee, brews: Brew[], config: Config): StartingPoint | null {
  const last = newest(brews, (b) => b.coffee_id === coffee.id);
  const brewer = config.brewers.find((b) => b.id === last?.brewer_id) ?? config.brewers[0];
  return brewer ? startOn(coffee, brewer, brews, config) : null;
}

/** An OXO batch is made for two; anything else is for whoever is brewing. */
export const defaultAudience = (b: Brewer, hasPartner: boolean): Audience =>
  hasPartner && /oxo/i.test(`${b.short} ${b.id}`) ? "split" : "me";

/** Bags to swipe through: drinkable ones first, most recently brewed leading, then
 *  resting, then those entirely in the freezer. */
export function brewableBags(coffees: Coffee[], brews: Brew[]): Coffee[] {
  const lastAt = new Map<string, number>();
  for (const b of brews) lastAt.set(b.coffee_id, Math.max(lastAt.get(b.coffee_id) ?? 0, parseTs(b.started_at)));
  const rank = (c: Coffee) => (activeGrams(c, brews) <= 0 ? 2 : coffeeStatus(c, brews).state === "resting" ? 1 : 0);
  return coffees
    .filter((c) => !c.archived && remainingGrams(c, brews) > 0)
    .map((c) => ({ c, rank: rank(c), at: lastAt.get(c.id) ?? 0 }))
    .sort((a, b) => a.rank - b.rank || b.at - a.at)
    .map((x) => x.c);
}

/**
 * The rows for one cup. A split is one pour in two rows joined by session_id, the
 * second addressed to the partner; "partner" is a single row handed straight over.
 */
export function cupToLog(o: {
  coffee: Coffee; brewer: Brewer; recipe: Recipe; audience: Audience;
  profile: Profile; partnerId: string | null; brews: Brew[]; now: number;
}): Brew[] {
  const { coffee, brewer, recipe: r, audience, profile, partnerId, brews, now } = o;
  const row = (extra: Partial<Brew>): Brew => ({
    id: crypto.randomUUID(), household_id: profile.household_id, coffee_id: coffee.id, brewer_id: brewer.id,
    dose: r.dose, water: r.water, bypass: r.bypass || 0, temp: r.temp, grind: r.grind, ratio: recipeRatio(r), water_type: r.water_type,
    started_at: String(now),
    // Snapshot the freeze-adjusted rest now, so it stays right if the bag is later re-frozen.
    rest_days: restForBrew(coffee, brews, now),
    rated_at: null, logged_by: profile.id, pending: true, rate_for: null, session_id: null, guest: audience === "guest",
    stars: null, stars2: null, taster1: null, taster2: null, acidity: null, sweetness: null, body: null, clarity: null, note: null,
    ...extra,
  });
  if (audience === "split" && partnerId) {
    const session_id = crypto.randomUUID();
    return [row({ session_id }), row({ session_id, rate_for: partnerId })];
  }
  return [row({ rate_for: audience === "partner" ? partnerId : null })];
}

/** Less than a serving left after this dose. A split still draws one dose. */
export const isLastDose = (coffee: Coffee, brews: Brew[], dose: number, config: Config) =>
  remainingGrams(coffee, brews) - dose < config.serving_grams;

/** "earlier today", "yesterday", "Tuesday", "6 Jun". */
export function dayWord(ms: number, now: number): string {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };
  const ago = day(now) - day(ms);
  if (ago <= 0) return "earlier today";
  if (ago === 1) return "yesterday";
  return new Date(ms).toLocaleDateString("en-AU", ago < 7 ? { weekday: "long" } : { day: "numeric", month: "short" });
}
