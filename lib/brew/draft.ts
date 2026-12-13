import type { Recipe } from "@/lib/types";
import type { RatingDraft } from "@/components/brew/RatingFields";

/**
 * The in-progress Brew flow, kept in sessionStorage so it survives iOS evicting
 * the backgrounded PWA. An eviction reloads the page on return, and without this
 * the user lands back on the coffee list: that was the "rating jumps back a
 * screen after switching apps" glitch, because v1 only covered "what"/"how" and
 * the half-entered rating lived in StepRate's local state.
 *
 * "logged"/"done" are transient confirmation screens and are never restored.
 */
const DRAFT_KEY = "brewflow:draft:v2";
const LEGACY_KEY = "brewflow:draft:v1";

export type DraftStep = "what" | "how" | "rate";

export interface BrewDraft {
  step: DraftStep;
  coffeeId: string | null;
  brewerId: string | null;
  recipe: Recipe | null;
  /** The brew being rated (step "rate" only). */
  rateBrewId?: string | null;
  /** The rating entered so far (step "rate" only). */
  rating?: RatingDraft | null;
}

const isDraftStep = (s: unknown): s is DraftStep => s === "what" || s === "how" || s === "rate";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // private mode etc. — persistence is best-effort
  }
}

export function loadDraft(): BrewDraft | null {
  const s = storage();
  if (!s) return null;
  try {
    s.removeItem(LEGACY_KEY);
    const raw = s.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as BrewDraft;
    if (!d || !isDraftStep(d.step)) return null;
    if (d.step === "rate" && !d.rateBrewId) return null;
    return d;
  } catch {
    return null;
  }
}

/** Save the draft for a restorable step; any other step clears it. */
export function saveDraft(step: string, draft: Omit<BrewDraft, "step">) {
  const s = storage();
  if (!s) return;
  try {
    if (isDraftStep(step)) {
      const d: BrewDraft = { step, ...draft };
      if (step !== "rate") { delete d.rateBrewId; delete d.rating; }
      s.setItem(DRAFT_KEY, JSON.stringify(d));
    } else {
      s.removeItem(DRAFT_KEY);
    }
  } catch {
    // best-effort
  }
}

export function clearDraft() {
  try { storage()?.removeItem(DRAFT_KEY); } catch { /* best-effort */ }
}
