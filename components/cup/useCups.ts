"use client";
import { useEffect, useMemo, useState } from "react";
import { getNav } from "@/lib/nav/useNav";
import { useApp } from "@/lib/store/AppContext";
import { pendingBrews, rateBelongsTo } from "@/lib/domain";
import { peopleOf, splitWaiting } from "@/lib/brew/cup";
import { cupToLog, isLastDose, type Audience } from "@/lib/brew/recipe";
import { clearRating } from "@/lib/brew/drafts";
import { useFlPoster } from "@/lib/fl/useFlPoster";
import { say } from "@/components/app/notice";
import type { Brew, Brewer, Coffee, Recipe } from "@/lib/types";

/** The time, refreshed often enough for "12 min ago". */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, everyMs);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [everyMs]);
  return now;
}

/** My cups waiting for a rating, newest first, from the last day. */
export function useWaiting(now: number): Brew[] {
  const { brews, profile, members } = useApp();
  return useMemo(
    () => splitWaiting(pendingBrews(brews).filter((b) => rateBelongsTo(b, profile, members)), now).fresh,
    [brews, profile, members, now],
  );
}

/** Everything that can happen to a cup, and what the bar says about it. */
export function useCupActions() {
  const app = useApp();
  const { brews, coffees, config, profile, members, startBrew, rateBrew, updateBrew, updateCoffee, dismissBrewSession } = app;
  const people = peopleOf(profile, members, config);
  const fl = useFlPoster();
  const bag = (b: Brew) => coffees.find((c) => c.id === b.coffee_id);

  return {
    people,

    log(coffee: Coffee, brewer: Brewer, recipe: Recipe, audience: Audience) {
      const rows = cupToLog({ coffee, brewer, recipe, audience, profile, partnerId: people.partnerId, brews, now: Date.now() });
      const last = isLastDose(coffee, brews, recipe.dose, config);
      const saved = Promise.all(rows.map((b) => startBrew(b)));
      getNav().close();

      const undo = () => { void dismissBrewSession(rows[0].id); };
      if (audience === "guest") say({ title: "Logged for your guest", sub: coffee.name, coffee, undo });
      else if (audience === "partner") say({ title: `Sent to ${people.partner}`, sub: `${coffee.name} is theirs to rate`, coffee, undo });
      else say({ title: "Enjoy it", sub: audience === "split" ? `Half is with ${people.partner} to rate` : `${coffee.name}. Rate it whenever you like`, coffee, undo });

      // A write that failed rolls itself back and shows in the bar with Retry, so only a
      // confirmed cup may finish the bag.
      if (last) void saved.then((ok) => {
        if (!ok.every(Boolean)) return;
        void updateCoffee({ ...coffee, archived: true });
        say({ title: "That was the last of it", sub: `${coffee.name} is finished`, coffee, undo: () => { void updateCoffee({ ...coffee, archived: false }); } });
      });
    },

    rate(brew: Brew, rating: Partial<Brew>) {
      const coffee = bag(brew);
      getNav().close();
      // The roaster's notes stay hidden until you've written yours.
      const open = () => getNav().open({ kind: "cup", brewId: brew.id });
      if (coffee?.notes.length) say({ title: `${coffee.roaster} tasted`, sub: coffee.notes.join(", "), coffee, onOpen: open }, 9000);
      else say({ title: "Saved", sub: coffee?.name, coffee, onOpen: open });
      void rateBrew(brew.id, rating).then((ok) => {
        // On failure the cup goes back to waiting, with its draft still there.
        if (!ok) return;
        clearRating(brew.id);
        if (!brew.guest) void fl.post({ ...brew, ...rating });
      });
    },

    /** Keep the cup but stop asking. rated_at with no stars is what "unrated" means. */
    leaveUnrated(brew: Brew) {
      getNav().close();
      void rateBrew(brew.id, { stars: null });
      say({ title: "Left unrated", sub: bag(brew)?.name, coffee: bag(brew), undo: () => { void updateBrew(brew.id, { rated_at: null, pending: true }); } });
    },

    send(brew: Brew) {
      if (!people.partnerId) return;
      getNav().close();
      void updateBrew(brew.id, { rate_for: people.partnerId });
      say({ title: `Sent to ${people.partner}`, sub: `${bag(brew)?.name ?? "It"} is theirs to rate`, coffee: bag(brew), undo: () => { void updateBrew(brew.id, { rate_for: null }); } });
    },

    /** Both halves of a split. The store offers Undo. */
    remove(brew: Brew) {
      getNav().close();
      void dismissBrewSession(brew.id);
    },
  };
}
