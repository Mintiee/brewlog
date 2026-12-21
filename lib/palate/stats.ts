/** Shared by the Journal's stats (together.ts does the rest). */
import type { Brew } from "@/lib/types";

function toCalendarDay(started_at: string | number): string {
  const d = new Date(typeof started_at === "string" ? Number(started_at) : started_at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Assigns a synthetic session_id to groups of un-tagged brews that share the
 *  same coffee, brewer, dose, and calendar day — treating them as implicit shared brews. */
export function inferSharedSessions(brews: Brew[]): Brew[] {
  const keyCount = new Map<string, number>();
  for (const b of brews) {
    if (b.session_id) continue;
    const key = `${b.coffee_id}|${b.brewer_id}|${b.dose}|${toCalendarDay(b.started_at)}`;
    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
  }
  const keyToSession = new Map<string, string>();
  keyCount.forEach((count, key) => { if (count >= 2) keyToSession.set(key, `inferred:${key}`); });
  if (!keyToSession.size) return brews;
  return brews.map((b) => {
    if (b.session_id) return b;
    const key = `${b.coffee_id}|${b.brewer_id}|${b.dose}|${toCalendarDay(b.started_at)}`;
    const sid = keyToSession.get(key);
    return sid ? { ...b, session_id: sid } : b;
  });
}

// Raw process name, anaerobic/anoxic variants lumped (matches the texture-free
// stats grouping used elsewhere).
export function processLabel(raw: string): string | null {
  const p = (raw || "").trim();
  if (!p) return null;
  return /anaerobic|anoxic/i.test(p) ? "Anaerobic" : p;
}
