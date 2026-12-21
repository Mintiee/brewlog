"use client";
import { useEffect } from "react";
import { claimNudgeIntent, takeNudgeIntent } from "@/lib/notify/intent";

/**
 * Push-notification taps. A nudge arrives as a route, which `open` acts on once.
 *
 * It can arrive three ways:
 *  - the mailbox: an entry notificationclick in sw.js writes to Cache Storage. We
 *    pull it on launch and whenever the app comes to the front. This is the path iOS
 *    actually honours, because a suspended home-screen app that a tap brings forward
 *    drops both of the others (lib/notify/intent.ts).
 *  - a postMessage from the worker to an already-open window.
 *  - the launch URL's query, for a cold open. It is stripped afterwards, otherwise a
 *    refresh would reopen the same sheet.
 * Intents carry an id and are claimed at most once, so a tap that arrives by more
 * than one path still acts once. `open` must be stable.
 */
export function useNudges(open: (url: string) => void) {
  useEffect(() => {
    let alive = true;
    const pull = () => { void takeNudgeIntent().then((i) => { if (alive && i) open(i.url); }); };

    // Cold open. A mailbox entry describes the same tap as the launch URL, so it wins
    // and the query is only a fallback (an older worker, or no Cache Storage).
    const query = window.location.search;
    // null, not history.state: Next ignores a change that carries its own state, and
    // would later put the query back.
    if (query) window.history.replaceState(null, "", window.location.pathname);
    void takeNudgeIntent().then((i) => {
      if (!alive) return;
      if (i) open(i.url);
      else if (query) open(query);
    });

    // Coming to the front. notificationclick can write the mailbox a beat after the
    // page resumes, so look again shortly afterwards.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const onFront = () => {
      if (document.visibilityState !== "visible") return;
      pull();
      timers.push(setTimeout(pull, 600), setTimeout(pull, 2000));
    };
    document.addEventListener("visibilitychange", onFront);
    window.addEventListener("pageshow", onFront);
    window.addEventListener("focus", onFront);

    const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "brewlog:navigate") return;
      const i = claimNudgeIntent(e.data.intent);
      if (i) open(i.url);
      pull(); // clears the mailbox copy of this same tap
    };
    sw?.addEventListener("message", onMessage);

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onFront);
      window.removeEventListener("pageshow", onFront);
      window.removeEventListener("focus", onFront);
      sw?.removeEventListener("message", onMessage);
    };
  }, [open]);
}
