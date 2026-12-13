import type { Brew, Coffee } from "@/lib/types";

/**
 * The FL post for a rating: just the coffee and your overall rating, e.g.
 * "☕ Test Roasters Kiambu AA — 4.5★". The brew details stay in brewlog, and a
 * second taster's stars are left out: it's your journal.
 */
export interface FlBrewPost {
  text: string;
  /** The local day the brew was made (YYYY-MM-DD) — the post's day in FL. */
  date: string;
}

/** Local calendar day of an epoch-ms value, as YYYY-MM-DD. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const stars = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}★`;

export function formatBrewForFl(brew: Brew, coffee: Coffee): FlBrewPost {
  const name = [coffee.roaster, coffee.name].filter(Boolean).join(" ");
  const mine = brew.stars != null ? ` — ${stars(brew.stars)}` : "";
  return { text: `☕ ${name}${mine}`, date: localDayKey(Number(brew.started_at)) };
}
