import type { Brew, Brewer, Coffee } from "@/lib/types";
import { recipeRatio } from "@/lib/domain";

/**
 * The FL post for a rating you made: one line on the coffee and how you rated
 * it, one on the recipe, then your sensory scores and note when you gave them.
 * Plain text: FL renders posts as notes.
 *
 * Only your own cup is described — a second taster's stars on the same brew
 * are left out, because the post goes into your journal as yours.
 */
export interface FlBrewPost {
  text: string;
  /** The local day the brew was made (YYYY-MM-DD) — the post's day in FL. */
  date: string;
}

const SCALES: [keyof Brew, string][] = [
  ["acidity", "acidity"],
  ["sweetness", "sweetness"],
  ["body", "body"],
  ["clarity", "clarity"],
];

/** Local calendar day of an epoch-ms value, as YYYY-MM-DD. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const stars = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}★`;
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function formatBrewForFl(
  brew: Brew,
  coffee: Coffee,
  brewer: Brewer | null,
  grindUnit: string,
): FlBrewPost {
  const name = [coffee.roaster, coffee.name].filter(Boolean).join(" ");
  const head = `☕ ${name}${brew.stars != null ? ` — ${stars(brew.stars)}` : ""}`;

  const total = brew.water + (brew.bypass || 0);
  const recipe = [
    brewer?.short || brewer?.name,
    `${num(brew.dose)}g:${num(total)}g`,
    `1:${recipeRatio(brew).toFixed(1)}`,
    `${num(brew.temp)}°C`,
    `grind ${num(brew.grind)}${grindUnit ? grindUnit[0] : ""}`,
    brew.rest_days != null ? `${Math.round(brew.rest_days)}d off roast` : null,
  ].filter(Boolean).join(" · ");

  const origin = [coffee.origin, coffee.process].filter(Boolean).join(", ");
  const scales = SCALES
    .filter(([k]) => typeof brew[k] === "number" && (brew[k] as number) > 0)
    .map(([k, label]) => `${label} ${brew[k]}/5`)
    .join(" · ");

  const lines = [head, origin, recipe, scales, brew.note?.trim() || ""].filter(Boolean);
  return { text: lines.join("\n"), date: localDayKey(Number(brew.started_at)) };
}
