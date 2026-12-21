// Flavour-note categorisation — 3-tier: learned cache (LLM-validated) → lexicon → "other"

import type { CSSProperties } from "react";

// ---- Colour-space helpers (no external deps) ----

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

// Björn Ottosson's OKLab — linear sRGB ↔ perceptual Lab
function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function linearToHex(r: number, g: number, b: number): string {
  const ch = (v: number) =>
    Math.round(Math.max(0, Math.min(1, linearToSrgb(v))) * 255)
      .toString(16)
      .padStart(2, "0");
  return "#" + ch(r) + ch(g) + ch(b);
}

// ---- Taxonomy (aligned to the coffee tasting wheel) ----

export type FlavourFamily =
  | "flower" | "citrus" | "yellowfruit" | "redfruit" | "berry"
  | "choco" | "roast" | "nut" | "sugar" | "spice" | "wine" | "leaf" | "drop";

// First-match lexicon — order matters; more-specific families listed before general ones.
// "redfruit" before "berry" so strawberry/raspberry hit redfruit; roast before leaf for smoke/ash.
const NOTE_ICONS: Array<[RegExp, FlavourFamily]> = [
  [/jasmine|floral|flower|honeysuckle|rose|lavender|blossom|elderflower|chamomile|hibiscus|geranium|violet|lilac|orange ?blossom|perfum|potpourri/, "flower"],
  [/\bcitrus|lemon|lime|\borange|grapefruit|bergamot|mandarin|tangerine|clementine|yuzu|pomelo|kumquat|zest/, "citrus"],
  [/peach|apricot|nectarine|mango|pineapple|papaya|passion|banana|melon|lychee|coconut|\bapple|\bpear|guava|tropical|stone ?fruit/, "yellowfruit"],
  [/cherr|strawberr|raspberr|redcurrant|cranberr|pomegranate|red ?fruit|\bplum|jammy/, "redfruit"],
  [/blueberr|blackberr|blackcurrant|\bcurrant|\bgrape|\bfig|\bdate|raisin|prune|sultana|mulberr|boysenberr|gooseberr|acai|elderberr|dried ?fruit|purple ?fruit|dark ?fruit|\bberry|\bberries/, "berry"],
  [/chocolate|cocoa|cacao|fudge|mocha|brownie|truffle|cocoa ?nib/, "choco"],
  [/\broast|toast|smoke|smoky|burnt|\bash\b|char/, "roast"],
  [/almond|walnut|hazelnut|peanut|pecan|cashew|macadamia|marzipan|praline|\bnut|nutty|malt|biscuit|bread|cereal|graham|cracker|granola|\boat|shortbread|digestive/, "nut"],
  [/caramel|brown ?sugar|cane ?sugar|\bsugar|honey|candied|syrup|toffee|molasses|maple|vanilla|butterscotch|nougat|panela|sweet/, "sugar"],
  [/cinnamon|clove|nutmeg|cardamom|ginger|baking|anise|\bspice/, "spice"],
  [/wine|winey|boozy|\brum|ferment|funky|brandy|\bport\b|whisk|champagne|cognac|liqueur|sherry|booze/, "wine"],
  [/\btea|herbal|\bherb|mint|grass|grassy|green|vegetal|vegetable|tomato|tobacco|\bhay|savory|savoury|thyme|basil|sage|eucalyptus|cedar|pine|earth|leather|mushroom|woody|\bwood/, "leaf"],
  // Non-flavour descriptors — LOWEST priority so a real flavour family always wins
  // first (e.g. "juicy strawberry" → redfruit, not citrus). These keep otherwise-
  // family-less notes (sparkly, silky, creamy…) from collapsing to grey.
  [/sparkl|bright|lively|vibrant|\bzing|zesty|juic|\btart\b|tangy|sherbet|effervescen|snappy|\bclean\b|crisp/, "citrus"], // acidity / effervescence
  [/creamy|buttery|milky|custard/, "nut"],                                                                              // dairy / creamy body
  [/silky|velvety|smooth|\bround\b|\blush\b|full ?bod|\brich\b/, "sugar"],                                              // sweet / syrupy body
];

/**
 * The flavour palette, authored in OKLCH [lightness, chroma, hue].
 *
 * Tuned as one set for small tiles on near-black: chroma stays low enough that no
 * family shouts, and neighbours in hue are separated by lightness (choco and roast
 * sit well below nut and sugar). flavour.test.ts holds the minimum distance between
 * any two families, so a retune can't quietly make two of them look alike.
 */
export const FAMILY_TONES: Record<FlavourFamily, readonly [number, number, number]> = {
  flower:      [0.76, 0.075, 350],
  citrus:      [0.82, 0.105, 98],
  yellowfruit: [0.75, 0.105, 62],
  redfruit:    [0.62, 0.125, 25],
  berry:       [0.57, 0.095, 305],
  choco:       [0.47, 0.055, 48],
  roast:       [0.42, 0.018, 60],
  nut:         [0.76, 0.05, 80],
  sugar:       [0.68, 0.1, 76],
  spice:       [0.6, 0.11, 46],
  wine:        [0.5, 0.105, 5],
  leaf:        [0.66, 0.075, 130],
  drop:        [0.6, 0.015, 75],
};

const oklchToHex = (l: number, c: number, h: number): string => {
  const rad = (h * Math.PI) / 180;
  return linearToHex(...oklabToGamutLinear(l, c * Math.cos(rad), c * Math.sin(rad)));
};

export const NOTE_COLORS = Object.fromEntries(
  Object.entries(FAMILY_TONES).map(([fam, [l, c, h]]) => [fam, oklchToHex(l, c, h)]),
) as Record<FlavourFamily, string>;

export const FAMILY_LABEL: Record<FlavourFamily, string> = {
  flower:     "Floral",
  citrus:     "Citrus",
  yellowfruit:"Yellow fruit",
  redfruit:   "Red fruit",
  berry:      "Dark fruit",
  choco:      "Chocolate",
  roast:      "Roasty",
  nut:        "Nutty & malt",
  sugar:      "Sweet",
  spice:      "Spice",
  wine:       "Winey & fermented",
  leaf:       "Herbal & green",
  drop:       "Other",
};

// In-memory learned cache (populated from DB on mount, shared across the session)
let learnedNotes: Record<string, FlavourFamily> = {};

export function setLearnedNotes(map: Record<string, FlavourFamily>) {
  learnedNotes = { ...learnedNotes, ...map };
}

// ---- Classification ----

export function noteIcon(note: string): FlavourFamily {
  const n = (note || "").toLowerCase().trim();
  // Learned (LLM-validated, exact-match) entries outrank the regex lexicon —
  // a substring regex can misfire ("limestone" → \blime) and the learned map
  // is the correction channel.
  if (learnedNotes[n]) return learnedNotes[n];
  for (const [re, fam] of NOTE_ICONS) if (re.test(n)) return fam;
  return "drop";
}

export function noteColor(note: string): string {
  return NOTE_COLORS[noteIcon(note)] ?? NOTE_COLORS.drop;
}

export function familyColor(fam: FlavourFamily | string): string {
  return NOTE_COLORS[fam as FlavourFamily] ?? NOTE_COLORS.drop;
}

export function familyLabel(fam: FlavourFamily | string): string {
  return FAMILY_LABEL[fam as FlavourFamily] ?? "Other";
}

// ---- Process visual encoding ----
// Buckets a free-text process into one of four families, then maps each to a
// pure-CSS overlay texture (no image assets) painted over a coffee tile.

export type ProcessCategory = "washed" | "natural" | "other";

export function processCategory(process: string): ProcessCategory {
  const p = (process || "").toLowerCase();
  if (/wash/.test(p)) return "washed";
  if (/natural|\bdry|dried/.test(p)) return "natural";
  return "other";   // honey, anaerobic, experimental — everything less clean than natural
}

// Subtle overlay textures. Painted on a span layered above the tile fill, so they
// read against any flavour colour while leaving flags/initials legible.
export function processTexture(process: string): CSSProperties {
  switch (processCategory(process)) {
    case "natural": // speckled — evokes fruit/skin contact of dry processing
      return {
        backgroundImage: "radial-gradient(circle, rgba(0,0,0,0.28) 1px, transparent 1.6px)",
        backgroundSize: "5px 5px",
      };
    case "other": // dense dark cross-hatch — aggressively flags honey/experimental/uncommon
      return {
        backgroundImage:
          "repeating-linear-gradient(45deg, rgba(0,0,0,0.32) 0 1px, transparent 1px 4px), " +
          "repeating-linear-gradient(-45deg, rgba(0,0,0,0.32) 0 1px, transparent 1px 4px)",
      };
    case "washed": // clean — no overlay
    default:
      return {};
  }
}

export function isNoteKnown(note: string): boolean {
  const n = note.toLowerCase().trim();
  for (const [re] of NOTE_ICONS) if (re.test(n)) return true;
  return !!learnedNotes[n];
}

export function unknownNotes(notes: string[]): string[] {
  return [...new Set(notes.map((n) => n.toLowerCase().trim()).filter(Boolean))].filter(
    (n) => !isNoteKnown(n)
  );
}

// ---- Gamut mapping ----
// Bring an OKLab colour into sRGB by scaling chroma toward the neutral axis
// (preserving hue + lightness) rather than clipping channels (which dulls + skews
// hue). Binary-searches the largest in-gamut chroma scale.
function oklabToGamutLinear(L: number, a: number, b: number): [number, number, number] {
  const Lc = Math.min(1, Math.max(0, L));
  const inGamut = (t: number) => {
    const [r, g, bl] = oklabToLinear(Lc, a * t, b * t);
    const e = 0.0001;
    return r >= -e && r <= 1 + e && g >= -e && g <= 1 + e && bl >= -e && bl <= 1 + e;
  };
  if (inGamut(1)) return oklabToLinear(Lc, a, b);
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(mid)) lo = mid; else hi = mid;
  }
  return oklabToLinear(Lc, a * lo, b * lo);
}

// ---- Coffee tones ----

export interface CoffeeTones {
  /** Tile ground: the first note's family. */
  base: string;
  /** Origin shape on that ground: the next different family. */
  mark: string;
}

/** Grounds at or above this lightness take a dark mark; below it, a light one. */
const LIGHT_GROUND = 0.55;

/**
 * A coffee's two colours, from its tasting notes in the order the roaster lists them.
 *
 * Hues are never averaged. The previous version blended every note into one colour,
 * so jasmine (pink) with bergamot (yellow) came out salmon, which is neither, and
 * reads as red fruit. Here each colour on the tile is a note that is on the bag.
 * Notes with no family are skipped, so a generic headline like "Fruity" falls
 * through to the first real flavour.
 */
export function coffeeTones(notes: string[]): CoffeeTones {
  const families = [...new Set(notes.map(noteIcon))].filter((f) => f !== "drop");
  const ground = families[0] ?? "drop";
  const [gl] = FAMILY_TONES[ground];
  const [, mc, mh] = FAMILY_TONES[families[1] ?? ground];
  if (gl < LIGHT_GROUND) return { base: NOTE_COLORS[ground], mark: oklchToHex(0.8, Math.min(mc, 0.09), mh) };
  // Darkened yellows turn olive, which reads as "green note". Pull them to brown.
  const hue = mh > 70 && mh < 115 ? 62 : mh;
  return { base: NOTE_COLORS[ground], mark: oklchToHex(0.33, Math.min(mc, 0.07), hue) };
}

/** Just the ground colour, for marks too small to carry two (day squares, dots). */
export function coffeeColor(notes: string[]): string {
  return coffeeTones(notes).base;
}
