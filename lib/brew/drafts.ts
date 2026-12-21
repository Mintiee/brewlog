import type { Overlay } from "@/lib/nav/stack";
import type { Recipe } from "@/lib/types";
import type { Audience } from "./recipe";

/**
 * Half-finished work in sessionStorage. iOS evicts a backgrounded home-screen app and
 * reloads it on return; without this you'd come back to the Shelf with your rating gone.
 */
export interface RatingDraft {
  stars: number;   // 0 = no score yet
  stars2: number;
  acidity: number; // 0 = not set, else 1 to 5
  sweetness: number;
  body: number;
  clarity: number;
  note: string;
}
export const EMPTY_RATING: RatingDraft = { stars: 0, stars2: 0, acidity: 0, sweetness: 0, body: 0, clarity: 0, note: "" };

export interface BrewDraft { coffeeId: string; brewerId: string; recipe: Recipe; audience: Audience }

const RATINGS = "brewlog:ratings:v1", BREW = "brewlog:brew:v1", OPEN = "brewlog:open:v1";

function read<T>(key: string): T | null {
  try { return JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null; } catch { return null; }
}
function write(key: string, value: unknown) {
  try { if (value == null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* best effort */ }
}

const ratings = () => read<Record<string, RatingDraft>>(RATINGS) ?? {};
export const loadRating = (brewId: string): RatingDraft | null => {
  const d = ratings()[brewId];
  return d ? { ...EMPTY_RATING, ...d } : null;
};
export const saveRating = (brewId: string, d: RatingDraft) => write(RATINGS, { ...ratings(), [brewId]: d });
export const clearRating = (brewId: string) => { const all = ratings(); delete all[brewId]; write(RATINGS, all); };

export const loadBrew = () => read<BrewDraft>(BREW);
export const saveBrew = (d: BrewDraft) => write(BREW, d);
export const clearBrew = () => write(BREW, null);

/** The brew or cup sheet that was up, to put back after an eviction. */
export const loadOpen = () => read<Overlay>(OPEN);
export const saveOpen = (o: Overlay | null) => write(OPEN, o);
