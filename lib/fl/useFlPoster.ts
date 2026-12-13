"use client";
import type { Brew } from "@/lib/types";
import { useApp } from "@/lib/store/AppContext";
import { flReady, useFlStatus } from "./useFlLink";
import { formatBrewForFl, localDayKey } from "./formatBrew";

/**
 * Posting a rating you just made to your FL coffee journal. Linked means on —
 * there's no per-rating switch; unlink in Settings to stop. The caller calls
 * `post` once the rating has saved. A failed post never touches the rating: it
 * shows in the banner with Retry.
 */
export function useFlPoster() {
  const { authed, coffees, reportError } = useApp();
  const status = useFlStatus(authed);

  async function post(brew: Brew): Promise<void> {
    const coffee = coffees.find((c) => c.id === brew.coffee_id);
    if (!coffee || brew.stars == null) return;
    const { text, date } = formatBrewForFl(brew, coffee);
    const retry = () => { void post(brew); };
    try {
      const res = await fetch("/api/fl/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ today: localDayKey(Date.now()), date, text }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        reportError(`Rated, but not posted to FL: ${data.error ?? `error ${res.status}`}`, retry);
      }
    } catch {
      reportError("Rated, but couldn't reach FL to post it", retry);
    }
  }

  return { ready: flReady(status), post };
}
