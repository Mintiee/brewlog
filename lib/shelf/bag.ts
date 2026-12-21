/** One bag's freshness line and freezer. */
import type { Coffee } from "@/lib/types";

/** The three stretches of a bag's life, in days, and where today falls (0 to 1). */
export function freshLine(day: number, rest: number, peak: number) {
  const best = Math.max(1, peak - rest);
  const fading = Math.max(1, Math.round((peak * 2) / 7));
  return { resting: rest, best, fading, at: Math.min(1, Math.max(0, day / (rest + best + fading))) };
}

/**
 * Set how many of the `remaining` grams are in the freezer, given `frozen` now.
 *
 * More going in pauses ageing: keep the original freeze date, clear any thaw.
 * The last gram coming out ends the freeze (thawed_at); a partial thaw leaves
 * the dates alone. Returns null when nothing changes.
 */
export function setFrozen(coffee: Coffee, frozen: number, next: number, remaining: number, today: string): Coffee | null {
  const grams = Math.min(Math.max(0, next), remaining);
  if (grams === frozen) return null;
  if (grams > frozen) return { ...coffee, frozen_grams: grams, frozen_at: coffee.frozen_at || today, thawed_at: null };
  if (grams <= 0) return { ...coffee, frozen_grams: 0, thawed_at: today };
  return { ...coffee, frozen_grams: grams };
}
