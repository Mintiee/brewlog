"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * The signed-in person's FL link status, shared by Settings and the rate step.
 * A tiny module store: fetched once per session (on first use, authed only) and
 * updated in place when Settings links, picks a journal or unlinks.
 */
export interface FlStatus {
  linked: boolean;
  journalId?: string | null;
  journalName?: string | null;
}

let status: FlStatus | null = null; // null = not loaded
let loading = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function setFlStatus(s: FlStatus) {
  status = s;
  emit();
}

async function load() {
  if (loading || status) return;
  loading = true;
  try {
    const res = await fetch("/api/fl");
    // A missing table (migration 025 not applied) or any failure reads as unlinked.
    setFlStatus(res.ok ? ((await res.json()) as FlStatus) : { linked: false });
  } catch {
    setFlStatus({ linked: false });
  } finally {
    loading = false;
  }
}

export function useFlStatus(enabled: boolean): FlStatus | null {
  const s = useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => status,
    () => null,
  );
  useEffect(() => { if (enabled) void load(); }, [enabled]);
  return enabled ? s : null;
}

/** Ready to post: linked, with its coffee journal found. */
export const flReady = (s: FlStatus | null) => !!(s?.linked && s.journalId);
