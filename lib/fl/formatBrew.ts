import type { Brew, Coffee } from "@/lib/types";

/**
 * The FL post for a rating: just the coffee and its overall rating — the brew
 * details stay in brewlog. A second taster's stars on the same cup are added by
 * name, e.g. "☕ Test Roasters Kiambu AA — 4.5★ (Kris 4★)".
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
  const second = brew.stars2 ? ` (${brew.taster2?.trim() || "second taster"} ${stars(brew.stars2)})` : "";
  return { text: `☕ ${name}${mine}${second}`, date: localDayKey(Number(brew.started_at)) };
}
