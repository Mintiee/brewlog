"use client";
import { useState } from "react";
import type { Brew } from "@/lib/types";
import { useApp } from "@/lib/store/AppContext";
import { flReady, loadPostPref, savePostPref, useFlStatus } from "./useFlLink";
import { formatBrewForFl, localDayKey } from "./formatBrew";

/**
 * Posting a rating you just made to your FL journal. The rate step shows the
 * switch (`ready`, `on`, `setOn`); the caller calls `post` once the rating has
 * saved. A failed post never touches the rating: it shows in the banner with
 * Retry.
 */
export function useFlPoster() {
  const { authed, config, coffees, reportError } = useApp();
  const status = useFlStatus(authed);
  const [on, setOnState] = useState(loadPostPref);
  const setOn = (v: boolean) => { setOnState(v); savePostPref(v); };

  async function post(brew: Brew): Promise<void> {
    const coffee = coffees.find((c) => c.id === brew.coffee_id);
    if (!coffee || brew.stars == null) return;
    const brewer = config.brewers.find((b) => b.id === brew.brewer_id) ?? null;
    const { text, date } = formatBrewForFl(brew, coffee, brewer, config.grinder.unit);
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

  return { ready: flReady(status), journalName: status?.journalName ?? null, on, setOn, post };
}
