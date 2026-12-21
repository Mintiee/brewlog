import { distinctRoasters, roasterKey } from "@/lib/domain";
import type { Coffee, RoasterWindow } from "@/lib/types";

export interface RoasterRow {
  key: string;
  name: string;
  /** null = using the household default */
  window: RoasterWindow | null;
}

/**
 * The roasters to offer rest windows for, in three lists:
 *   - shelf: on the shelf, or carrying a window (so one that is silently applying
 *     is never out of sight)
 *   - past: every bag finished
 *   - hidden: hidden by hand, which wins over the other two
 */
export function roasterGroups(coffees: Coffee[], windows: Record<string, RoasterWindow>, hidden: string[]) {
  const hiddenKeys = new Set(hidden);
  const onShelf = new Set(distinctRoasters(coffees.filter((c) => !c.archived)).map(roasterKey));
  const seen = new Set<string>();
  const shelf: RoasterRow[] = [], past: RoasterRow[] = [], hiddenRows: RoasterRow[] = [];
  const place = (row: RoasterRow) => {
    seen.add(row.key);
    (hiddenKeys.has(row.key) ? hiddenRows : onShelf.has(row.key) || row.window ? shelf : past).push(row);
  };
  for (const name of distinctRoasters(coffees)) place({ key: roasterKey(name), name, window: windows[roasterKey(name)] ?? null });
  // A window or a hide whose roaster has left the store still needs a row to undo it.
  for (const [key, w] of Object.entries(windows)) if (!seen.has(key)) place({ key, name: w.name, window: w });
  for (const key of hidden) if (!seen.has(key)) place({ key, name: key, window: null });
  const byName = (a: RoasterRow, b: RoasterRow) => a.name.localeCompare(b.name);
  return { shelf: shelf.sort(byName), past: past.sort(byName), hidden: hiddenRows.sort(byName) };
}

/** Moving "Ready from" carries "Best until" with it, keeping the window the same
 *  length: 28–56 set to 14 gives 14–42. */
export function moveReadyFrom(cur: { rest_days: number; peak_days: number }, rest: number) {
  const span = Math.max(1, cur.peak_days - cur.rest_days);
  return { rest_days: rest, peak_days: Math.min(365, rest + span) };
}
