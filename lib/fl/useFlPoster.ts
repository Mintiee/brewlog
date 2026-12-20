"use client";
import type { Brew } from "@/lib/types";
import { useApp } from "@/lib/store/AppContext";
import { ensureFlStatus, flReady } from "./useFlLink";
import { formatBrewForFl, localDayKey } from "./formatBrew";

/**
 * Posting a rating you just made to your FL coffee journal. Linked means on —
 * there's no per-rating switch; unlink in Settings to stop. The caller calls
 * `post` once the rating has saved, for every rating of your own cup: whether FL
 * is linked is decided here, at post time, not from a snapshot taken when the
 * screen loaded. A failed post never touches the rating: it shows in the banner
 * with Retry.
 */
export function useFlPoster() {
  const { coffees, reportError } = useApp();

  async function post(brew: Brew): Promise<void> {
    const coffee = coffees.find((c) => c.id === brew.coffee_id);
    if (!coffee || brew.stars == null) return;
    // A definite "not linked" is the only reason to stay quiet. If the status
    // can't be read, try the post anyway: the route checks the link itself.
    const status = await ensureFlStatus();
    if (status && !flReady(status)) return;
    const { text, date } = formatBrewForFl(brew, coffee);
    const retry = () => { void post(brew); };
    try {
      const res = await fetch("/api/fl/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ today: localDayKey(Date.now()), date, text }),
      });
      if (res.status === 404) return; // not linked after all — nothing to post to
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        reportError(`Rated, but not posted to FL: ${data.error ?? `error ${res.status}`}`, retry);
      }
    } catch {
      reportError("Rated, but couldn't reach FL to post it", retry);
    }
  }

  return { post };
}
