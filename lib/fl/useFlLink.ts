"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * The signed-in person's FL link status, shared by Settings and the rate step.
 * A tiny module store: fetched on first use (authed only) and updated in place
 * when Settings links, picks a journal or unlinks.
 *
 * Only a real answer from /api/fl is stored. A failed fetch (offline, a cold
 * start, auth not ready yet) leaves it unknown so the next use asks again — it
 * used to be stored as "unlinked" for the rest of the session, and every rating
 * in that session silently skipped FL.
 */
export interface FlStatus {
  linked: boolean;
  journalId?: string | null;
  journalName?: string | null;
}

let status: FlStatus | null = null; // null = not known yet
let loading: Promise<FlStatus | null> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function setFlStatus(s: FlStatus) {
  status = s;
  emit();
}

/** The link status, fetching it if it isn't known; null if FL's status
 *  couldn't be read right now (try again later — never read it as unlinked). */
export function ensureFlStatus(): Promise<FlStatus | null> {
  if (status) return Promise.resolve(status);
  loading ??= (async () => {
    try {
      const res = await fetch("/api/fl");
      if (!res.ok) return null;
      setFlStatus((await res.json()) as FlStatus);
      return status;
    } catch {
      return null;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

export function useFlStatus(enabled: boolean): FlStatus | null {
  const s = useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => status,
    () => null,
  );
  useEffect(() => { if (enabled) void ensureFlStatus(); }, [enabled]);
  return enabled ? s : null;
}

/** Ready to post: linked, with its coffee journal found. */
export const flReady = (s: FlStatus | null) => !!(s?.linked && s.journalId);
