/** The bag form: its fields, what a scan fills in, and how an edit is saved. */
import { canonicalRoaster, daysAgoISO, originCode, shouldUnarchiveAfterEdit, todayISO } from "@/lib/domain";
import { normalizeText, producerLabel } from "@/lib/domain/search";
import { ROAST_ENUM } from "@/lib/import/materialize";
import type { ImportedCoffee } from "@/lib/import/types";
import { parseVarietals } from "@/lib/varietal";
import type { Coffee, Roast } from "@/lib/types";

export type Source = "photo" | "url" | "manual";

/** Stored as a session draft in this shape: change it and bump DRAFT_KEY. */
export interface BagFields {
  roaster: string;
  name: string;
  origin: string;
  region: string;
  varietal: string;
  process: string;
  roast: string;
  roastedAt: string;
  /** A link rarely carries the roast date, so today's is only a stand-in. */
  needsRoastDate: boolean;
  grams: number;
  notes: string;
}

export function blankFields(): BagFields {
  return {
    roaster: "", name: "", origin: "", region: "", varietal: "", process: "Washed",
    roast: "light", roastedAt: todayISO(), needsRoastDate: false, grams: 250, notes: "",
  };
}

export const isUntouched = (f: BagFields) => JSON.stringify(f) === JSON.stringify(blankFields());

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** /api/extract's answer as form fields. null when it couldn't read a roaster. */
export function scannedFields(data: unknown, fromUrl: boolean): BagFields | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!str(d.roaster)) return null;
  return {
    ...blankFields(),
    roaster: str(d.roaster),
    name: str(d.name),
    origin: str(d.origin),
    region: str(d.region),
    varietal: Array.isArray(d.varietals) ? d.varietals.filter(Boolean).join(", ") : str(d.varietal),
    process: str(d.process) || "Washed",
    roast: ROAST_ENUM.includes(d.roast as Roast) ? (d.roast as string) : "light",
    roastedAt: fromUrl ? todayISO() : daysAgoISO(d.roastDaysAgo != null ? Number(d.roastDaysAgo) : 4),
    needsRoastDate: fromUrl,
    notes: Array.isArray(d.notes) ? d.notes.join(", ") : "",
  };
}

export type Needed = "roaster" | "name" | "origin" | "roastedAt";

/** What still has to be filled in before the bag can be saved. */
export function missingFields(f: BagFields): Needed[] {
  const out: Needed[] = [];
  if (!f.roaster.trim()) out.push("roaster");
  if (!f.name.trim()) out.push("name");
  if (!f.origin.trim()) out.push("origin");
  if (f.needsRoastDate) out.push("roastedAt");
  return out;
}

export const splitNotes = (s: string) => s.split(",").map((n) => n.trim()).filter(Boolean);

/** For toCoffee, the one create path. */
export function toImported(f: BagFields): ImportedCoffee {
  return {
    roaster: f.roaster, name: f.name, origin: f.origin, region: f.region, varietal: f.varietal,
    process: f.process, roast: f.roast, roasted_at: f.roastedAt || todayISO(), grams: f.grams,
    notes: splitNotes(f.notes),
  };
}

export interface EditFields extends BagFields {
  /** Producer/farm override; blank keeps guessing from the name. */
  producer: string;
  /** Grams left now. */
  grams: number;
}

export function editFields(c: Coffee, remaining: number): EditFields {
  return {
    ...blankFields(),
    roaster: c.roaster, name: c.name, origin: c.origin, region: c.region, producer: c.producer ?? "",
    varietal: c.varietals.join(", "), process: c.process, roast: c.roast, roastedAt: c.roasted_at,
    notes: (c.notes || []).join(", "), grams: remaining,
  };
}

/** What the name alone would link on. */
export function guessProducer(c: Coffee, f: EditFields): string | null {
  return producerLabel({ ...c, name: f.name, origin: f.origin, region: f.region, varietals: parseVarietals(f.varietal), process: f.process, producer: null });
}

/**
 * The bag after saving an edit. The roast date is stored as typed (frozen days are
 * subtracted on read), and the stored bag size is what's left plus what's been used.
 */
export function applyEdit(c: Coffee, f: EditFields, shelf: Coffee[], used: number): Coffee {
  const typed = f.producer.trim();
  // An override only when it says something the name doesn't, so the bag keeps
  // following later renames.
  const producer = typed && normalizeText(typed) !== normalizeText(guessProducer(c, f) ?? "") ? typed : null;
  return {
    ...c,
    roaster: canonicalRoaster(f.roaster, shelf) || "Unknown",
    name: f.name || "Untitled",
    origin: f.origin,
    region: f.region || f.origin,
    // Left off for a coffee read before the column existed, unless there's something to save.
    ...("producer" in c || producer ? { producer } : {}),
    varietals: parseVarietals(f.varietal),
    process: f.process || "Washed",
    notes: splitNotes(f.notes),
    grams: f.grams + used,
    roasted_at: f.roastedAt || c.roasted_at,
    cc: originCode(f.origin),
    archived: shouldUnarchiveAfterEdit(c, f.grams) ? false : c.archived,
  };
}
