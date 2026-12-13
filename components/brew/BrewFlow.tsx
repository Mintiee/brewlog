"use client";
import { useState, useRef, useEffect } from "react";
import type { Brew, Brewer, Recipe } from "@/lib/types";
import { useApp } from "@/lib/store/AppContext";
import { restForBrew, activeGrams, defaultsFor } from "@/lib/domain";
import { Icon } from "@/components/ui";
import { StepWhat } from "./StepWhat";
import { StepHow, type Audience } from "./StepHow";
import { StepRate } from "./StepRate";
import { BrewDetail } from "@/components/palate/BrewDetail";
import { EMPTY_RATING, type RatingDraft } from "./RatingFields";
import { loadDraft, saveDraft, clearDraft } from "@/lib/brew/draft";
import { useFlPoster } from "@/lib/fl/useFlPoster";

import type { Coffee } from "@/lib/types";

type Step = "what" | "how" | "logged" | "rate" | "done";

interface BrewFlowProps {
  resetKey?: number;
  startCoffee?: { coffee: Coffee; nonce: number } | null;
  /** A "rate that brew?" push notification was tapped — open this brew's rating
   *  sheet. Carries a nonce so tapping the same nudge twice still reopens it. */
  rateStart?: { brewId: string; nonce: number } | null;
  /** Called once the rating sheet for `rateStart` has opened. */
  onRateStarted?: () => void;
  onGotoShelf?: () => void;
  /** Show this coffee's detail on the Shelf (tapping the bag card). */
  onOpenCoffee?: (c: Coffee) => void;
  onOpenSettings?: () => void;
}

export function BrewFlow({ resetKey, startCoffee, rateStart, onRateStarted, onGotoShelf, onOpenCoffee, onOpenSettings }: BrewFlowProps = {}) {
  const { coffees, brews, recipes, config, profile, members, authed, startBrew, rateBrew, updateBrew, updateCoffee, dismissBrewSession, addRecipe } = useApp();
  // The other household member (if any) — the target for "send to rate". Matched
  // by name, not id, so duplicate same-name profiles don't make me my own target.
  const otherMember = members.find((m) => m.name !== profile.name) ?? null;
  const fl = useFlPoster();

  const [step, setStep] = useState<Step>("what");
  const [coffee, setCoffee] = useState(coffees[0] ?? null);
  const [brewer, setBrewer] = useState<Brewer | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [rateTarget, setRateTarget] = useState<Brew | null>(null);
  // The rating being entered. Lives here, not in StepRate, so it is part of the
  // persisted draft and survives the PWA being evicted mid-rating.
  const [rating, setRating] = useState<RatingDraft>(EMPTY_RATING);
  const [detailBrew, setDetailBrew] = useState<Brew | null>(null);
  // How the rating step resolved — drives the "done" screen copy.
  const [doneKind, setDoneKind] = useState<"rated" | "unrated">("rated");
  // Audience chosen for the last log — drives the confirmation screen copy and action visibility.
  const [loggedAudience, setLoggedAudience] = useState<Audience>("me");
  // Persistence state of the just-logged brew(s): the confirmation screen shows
  // optimistically, but the auto-dismiss timer only starts once the insert is
  // confirmed — a failed save must not melt away as if it had worked.
  const [saveState, setSaveState] = useState<"saving" | "saved" | "failed">("saved");
  // The brew rows of the last log attempt, kept for the in-place Retry.
  const lastLogged = useRef<Brew[]>([]);
  // Set when the just-logged dose looks like the bag's last serving — the
  // logged screen shows an info line ("Marked {name} finished") and the bag
  // is auto-archived in persistLogged. Ref mirrors state so persistLogged
  // (called in the same tick the state is set) reads the fresh value.
  const [finishCandidate, setFinishCandidate] = useState<Coffee | null>(null);
  const finishRef = useRef<Coffee | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const logTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRestored = useRef(false);
  // Mirror of `step` for async callbacks (persistLogged) that must not act on a
  // step the user has already left.
  const stepRef = useRef<Step>(step);
  useEffect(() => { stepRef.current = step; }, [step]);

  useEffect(() => () => { if (logTimer.current) clearTimeout(logTimer.current); }, []);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [step]);
  // Restore an in-progress draft once data is loaded (coffees/brews can arrive
  // async from the store, so the referenced rows can't be validated any earlier).
  // A draft whose coffee is gone, or whose brew has since been rated or deleted,
  // is simply dropped.
  useEffect(() => {
    if (draftRestored.current) return;
    if (coffees.length === 0) return;
    const draft = loadDraft();
    if (draft?.step === "rate") {
      if (brews.length === 0) return; // wait for brews to seed
      draftRestored.current = true;
      const b = brews.find((x) => x.id === draft.rateBrewId);
      if (!b || !b.pending) { clearDraft(); return; }
      openRate(b, draft.rating ?? EMPTY_RATING);
      return;
    }
    draftRestored.current = true;
    if (!draft) return;
    const c = draft.coffeeId ? coffeeById(draft.coffeeId) : null;
    if (!c) { clearDraft(); return; }
    setCoffee(c);
    const b = draft.brewerId ? brewerById(draft.brewerId) : null;
    if (b) setBrewer(b);
    if (draft.recipe) setRecipe(draft.recipe);
    if (draft.step === "how") setStep("how");
  }, [coffees, brews]); // eslint-disable-line react-hooks/exhaustive-deps
  // Persist the draft on every change. saveDraft clears the entry on the
  // transient "logged"/"done" steps. Held back until the restore above has run,
  // so the initial render can't overwrite a draft before it is read.
  useEffect(() => {
    if (!draftRestored.current) return;
    saveDraft(step, {
      coffeeId: coffee?.id ?? null, brewerId: brewer?.id ?? null, recipe,
      rateBrewId: rateTarget?.id ?? null, rating,
    });
  }, [step, coffee, brewer, recipe, rateTarget, rating]);
  // Reset to the start when resetKey changes (Brew tab re-tapped).
  // Only on a *change*: on mount it would override the draft restore above
  // (both effects run in the same commit, and this one ran last).
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastResetKey.current) return;
    lastResetKey.current = resetKey;
    backHome();
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Jump to "how" when brewThis is called from another screen
  useEffect(() => {
    if (startCoffee?.coffee) { setCoffee(startCoffee.coffee); setStep("how"); }
  }, [startCoffee?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  // Open the rating sheet for a brew named by a push notification. Waits on
  // `brews` because the store seeds asynchronously — on a cold open from the
  // notification the array is still empty for a beat. A brew that has since been
  // rated (or deleted) simply doesn't resolve, and we land on the normal screen.
  //
  // Once it opens, the request is handed back so the parent can clear it.
  // Otherwise every later `brews` change (the nudge's own refresh, or the rating
  // being saved) would find the brew again and pop the sheet back open. So would
  // a remount after a tab switch.
  useEffect(() => {
    if (!rateStart) return;
    const b = brews.find((x) => x.id === rateStart.brewId);
    if (!b) return;
    openRate(b);
    onRateStarted?.();
  }, [rateStart?.nonce, brews]); // eslint-disable-line react-hooks/exhaustive-deps

  function coffeeById(id: string) {
    return coffees.find((c) => c.id === id) ?? null;
  }
  function brewerById(id: string) {
    return config.brewers.find((b) => b.id === id) ?? null;
  }

  /** Build a pending Brew row for `c`/`b`/`r`, started at `startedAt`. Every
   *  field that a split session's two rows share (coffee, brewer, recipe,
   *  timing, rest snapshot, and the not-yet-rated shape) is defined once here;
   *  callers pass only what makes a row different (rate_for, guest, session_id). */
  function makeBrew(c: Coffee, b: Brewer, r: Recipe, startedAt: number, overrides: Partial<Brew> = {}): Brew {
    return {
      id: crypto.randomUUID(),
      household_id: profile.household_id,
      coffee_id: c.id,
      brewer_id: b.id,
      dose: r.dose,
      water: r.water,
      temp: r.temp,
      grind: r.grind,
      water_type: r.water_type,
      bypass: r.bypass || 0,
      ratio: (r.water + (r.bypass || 0)) / r.dose,
      pending: true,
      rate_for: null,
      session_id: null,
      guest: false,
      started_at: String(startedAt),
      // Snapshot the freeze-adjusted rest now, so it stays correct if the
      // coffee is later re-frozen or its dates edited.
      rest_days: restForBrew(c, brews, startedAt),
      rated_at: null,
      logged_by: profile.id,
      stars: null,
      stars2: null,
      taster1: null,
      taster2: null,
      acidity: null,
      sweetness: null,
      body: null,
      clarity: null,
      note: null,
      ...overrides,
    };
  }

  function logCoffee(c: Coffee, b: Brewer, r: Recipe, audience: Audience) {
    setCoffee(c);
    setBrewer(b);
    setRecipe(r);
    const startedAt = Date.now();
    const isGuest = audience === "guest";
    // Assign a shared session_id when splitting with the other household member.
    const sessionId = audience === "split" && otherMember ? crypto.randomUUID() : null;
    // "partner" mode: whole cup for the other member — hand off the single row for them to rate.
    const rateFor = audience === "partner" && otherMember ? otherMember.id : null;
    const newBrew = makeBrew(c, b, r, startedAt, { rate_for: rateFor, session_id: sessionId, guest: isGuest });
    // For a split brew, also create a sibling row directed at the other member.
    // They see it as a normal pending brew on their device and rate it through
    // the unchanged StepRate flow. rate_for is cleared when they save their rating,
    // just like any other handoff. session_id links the two rows for the read layer
    // (TasterFaceoff pairing, Journal merge).
    if (sessionId && otherMember) {
      const siblingBrew = makeBrew(c, b, r, startedAt, { rate_for: otherMember.id, session_id: sessionId });
      lastLogged.current = [newBrew, siblingBrew];
    } else {
      lastLogged.current = [newBrew];
    }

    setLoggedAudience(audience);
    setRateTarget(newBrew);
    // Last-dose check: `brews` doesn't yet include the just-logged row(s), and a
    // split still draws one physical dose. Less than a serving left → probably done.
    const lastDose = activeGrams(c, brews) - r.dose < config.serving_grams;
    finishRef.current = lastDose ? c : null;
    setFinishCandidate(finishRef.current);
    setStep("logged");
    if (logTimer.current) clearTimeout(logTimer.current);
    void persistLogged();
  }

  /** Insert the brew(s) of the last log attempt and gate the confirmation on
   *  the result: auto-dismiss only after the DB write is confirmed; on failure
   *  the screen flips to a retry state instead of melting away. In unauthed
   *  demo mode writes are local-only by design, so treat them as done. */
  async function persistLogged() {
    setSaveState("saving");
    const oks = await Promise.all(lastLogged.current.map((b) => startBrew(b)));
    const ok = !authed || oks.every(Boolean);
    setSaveState(ok ? "saved" : "failed");
    if (ok) {
      // Auto-archive when the last dose left less than one serving — inform on
      // screen, no prompt. Safe to re-run (idempotent) on Retry.
      if (finishRef.current) updateCoffee({ ...finishRef.current, archived: true });
      // Only auto-dismiss if the user is still looking at the confirmation. If
      // they tapped "Rate now" while the insert was in flight, arming the timer
      // here would yank them off the rating screen four seconds later.
      if (stepRef.current !== "logged") return;
      if (logTimer.current) clearTimeout(logTimer.current);
      logTimer.current = setTimeout(backHome, 4200);
    }
  }

  // Long-press shortcut from StepWhat: log this coffee again with its last
  // recipe (same brewer, dose, ratio, etc.), or the brewer's seed defaults if
  // it's never been brewed. Always logged as "me" — a long-press has no audience
  // picker, so it can't express split/partner/guest.
  function brewAgain(c: Coffee) {
    const last = brews
      .filter((x) => x.coffee_id === c.id)
      .sort((a, b) => Number(b.started_at) - Number(a.started_at))[0] || null;
    const b = (last && brewerById(last.brewer_id)) || config.brewers[0];
    const r: Recipe = last
      ? { dose: last.dose, ratio: last.ratio, water: last.water, bypass: last.bypass || 0, temp: last.temp, grind: last.grind, water_type: last.water_type }
      : { ...defaultsFor(c, b), water_type: config.default_water };
    logCoffee(c, b, r, "me");
  }

  function openRate(brew: Brew, initial: RatingDraft = EMPTY_RATING) {
    if (logTimer.current) clearTimeout(logTimer.current);
    setRateTarget(brew);
    setRating(initial);
    const c = coffeeById(brew.coffee_id);
    const b = brewerById(brew.brewer_id);
    if (c) setCoffee(c);
    if (b) setBrewer(b);
    setRecipe({
      dose: brew.dose,
      water: brew.water,
      temp: brew.temp,
      grind: brew.grind,
      water_type: brew.water_type,
      bypass: brew.bypass || 0,
      ratio: brew.ratio,
    });
    setStep("rate");
  }

  function backHome() {
    if (logTimer.current) clearTimeout(logTimer.current);
    setStep("what");
    setCoffee(coffees[0] ?? null);
    setRateTarget(null);
    setRating(EMPTY_RATING);
    setLoggedAudience("me");
    setFinishCandidate(null);
    finishRef.current = null;
    clearDraft();
  }

  function saveRating(rating: object) {
    setDoneKind("rated");
    setStep("done");
    if (logTimer.current) clearTimeout(logTimer.current);
    logTimer.current = setTimeout(backHome, 1600);
    if (!rateTarget) return;
    const target = rateTarget;
    // Your own rating of your own cup → your FL journal, once it has saved.
    const toFl = fl.ready && fl.on && !target.guest;
    // Show "Rated." optimistically, but if the write finally fails (state is
    // already rolled back; the banner shows Retry) bounce back to the rate
    // step so it doesn't melt away looking saved.
    void rateBrew(target.id, rating as Partial<Brew>).then((ok) => {
      if (!ok && authed) {
        if (logTimer.current) clearTimeout(logTimer.current);
        setStep("rate");
        return;
      }
      if (ok && toFl) void fl.post({ ...target, ...(rating as Partial<Brew>) });
    });
  }

  // "Don't rate this one" — keep the cup in the log but resolve it as unrated, so
  // it drops off the brew screen / pending count instead of being deleted. Setting
  // a rated_at (with stars left null) is what clears `pending` — which is derived
  // from rated_at on load — so the cup stays gone after a refresh too. Stars-null
  // keeps it out of stats and shows an "Unrated" badge in the journal.
  function skipRating() {
    if (!rateTarget) { backHome(); return; }
    setDoneKind("unrated");
    setStep("done");
    if (logTimer.current) clearTimeout(logTimer.current);
    logTimer.current = setTimeout(backHome, 1600);
    // Touch only this row — a split sibling (the other member's cup) must stay intact.
    void rateBrew(rateTarget.id, { stars: null }).then((ok) => {
      if (!ok && authed) {
        if (logTimer.current) clearTimeout(logTimer.current);
        setStep("rate");
      }
    });
  }

  return (
    <div className="screen" ref={scrollRef}>
      {step === "what" && (
        <StepWhat
          coffees={coffees}
          brews={brews}
          config={config}
          profile={profile}
          members={members}
          onPick={(c) => { setCoffee(c); setStep("how"); }}
          onRate={openRate}
          onSend={(b) => { if (otherMember) updateBrew(b.id, { rate_for: otherMember.id }); }}
          onOpenBrew={setDetailBrew}
          onGotoShelf={onGotoShelf}
          onOpenSettings={onOpenSettings}
          onBrewAgain={brewAgain}
        />
      )}
      {step === "how" && coffee && (
        <StepHow
          coffee={coffee}
          brews={brews}
          config={config}
          recipes={recipes}
          addRecipe={addRecipe}
          canSplit={!!otherMember}
          splitPartnerName={otherMember?.name}
          onChangeCoffee={() => setStep("what")}
          onOpenCoffee={onOpenCoffee ? () => onOpenCoffee(coffee) : undefined}
          onLog={(b, r, a) => logCoffee(coffee, b, r, a)}
        />
      )}
      {step === "rate" && coffee && brewer && recipe && rateTarget && (
        <StepRate
          coffee={coffee}
          brewer={brewer}
          recipe={recipe}
          brew={rateTarget}
          profile={profile}
          config={config}
          value={rating}
          onChange={(p) => setRating((d) => ({ ...d, ...p }))}
          onSave={saveRating}
          onOpenCoffee={onOpenCoffee ? () => onOpenCoffee(coffee) : undefined}
          onSkip={skipRating}
          fl={fl.ready && !rateTarget.guest ? { journalName: fl.journalName, on: fl.on, onChange: fl.setOn } : undefined}
        />
      )}
      {step === "logged" && saveState === "failed" && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, textAlign: "center" }}>
          <div className="rise" style={{ width: 76, height: 76, borderRadius: "50%", background: "color-mix(in srgb, var(--bad, #b65f4f) 18%, transparent)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--bad, #b65f4f)" }}>
            <Icon name="close" size={36} stroke={2.2} />
          </div>
          <div className="rise rise-1" style={{ fontSize: 20, fontWeight: 600, marginTop: 18 }}>Couldn&apos;t save this brew</div>
          <div className="rise rise-2 mono" style={{ fontSize: 13, color: "var(--ink-faint)", marginTop: 6 }}>{coffee && coffee.name}</div>
          <div className="rise rise-2" style={{ fontSize: 14, color: "var(--ink-dim)", lineHeight: 1.5, maxWidth: 260, marginTop: 12 }}>
            It isn&apos;t in your log yet. Check your connection and retry.
          </div>
          <button className="btn btn-accent rise rise-3" onClick={() => void persistLogged()} style={{ marginTop: 22, width: "auto", padding: "0 26px", display: "inline-flex" }}>
            Retry
          </button>
          <button className="rise rise-3" onClick={backHome} style={{
            marginTop: 14, background: "none", border: "none", cursor: "pointer",
            color: "var(--ink-faint)", fontFamily: "var(--font-ui)", fontSize: 13.5, fontWeight: 600,
            textDecoration: "underline", textUnderlineOffset: 3,
          }}>
            Discard this brew
          </button>
        </div>
      )}
      {step === "logged" && saveState !== "failed" && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, textAlign: "center" }}>
          <div style={{ position: "relative", width: 76, height: 76, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div className="done-ring" style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "2px solid var(--accent)" }} />
            <div className="rise" style={{ width: 76, height: 76, borderRadius: "50%", background: "var(--accent-soft)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--accent)" }}>
              <Icon name="check" size={40} stroke={2.2} />
            </div>
          </div>
          <div className="rise rise-1" style={{ fontSize: 20, fontWeight: 600, marginTop: 18 }}>Logged.</div>
          <div className="rise rise-2 mono" style={{ fontSize: 13, color: "var(--ink-faint)", marginTop: 6 }}>{coffee && coffee.name}</div>
          <div className="rise rise-2" style={{ fontSize: 14, color: "var(--ink-dim)", lineHeight: 1.5, maxWidth: 260, marginTop: 12 }}>
            {loggedAudience === "guest"
              ? "Brewed for your guest — no rating needed."
              : loggedAudience === "partner" && otherMember
                ? <>Sent a cup to <strong>{otherMember.name}</strong> to rate.</>
                : loggedAudience === "split" && otherMember
                  ? <>Sent a cup to <strong>{otherMember.name}</strong> to rate — yours is waiting whenever you&apos;re ready.</>
                  : "We'll keep it on your home screen so you can rate it once you've had a cup."}
          </div>
          {finishCandidate && (
            <div className="rise rise-3 mono" style={{ marginTop: 16, fontSize: 13, color: "var(--ink-faint)", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icon name="check" size={13} stroke={2.2} /> Marked <strong style={{ color: "var(--ink-dim)", fontWeight: 600 }}>{finishCandidate.name}</strong> finished
            </div>
          )}
          {/* "Rate now" only makes sense when you have a cup to rate (me or split). */}
          {(loggedAudience === "me" || loggedAudience === "split") && (
            <button className="rise rise-3" onClick={() => { if (rateTarget) openRate(rateTarget); }} style={{
              marginTop: 22, background: "none", border: "none", cursor: "pointer",
              color: "var(--ink-faint)", fontFamily: "var(--font-ui)", fontSize: 13.5, fontWeight: 600,
              display: "inline-flex", alignItems: "center", gap: 5, textDecoration: "underline", textUnderlineOffset: 3,
            }}>
              Already had it? Rate now
            </button>
          )}
        </div>
      )}
      {step === "done" && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
          <div style={{ position: "relative", width: 76, height: 76, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div className="done-ring" style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "2px solid var(--accent)" }} />
            <div className="rise" style={{ width: 76, height: 76, borderRadius: "50%", background: "var(--accent-soft)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--accent)" }}>
              <Icon name="check" size={40} stroke={2.2} />
            </div>
          </div>
          <div className="rise rise-1" style={{ fontSize: 19, fontWeight: 600 }}>{doneKind === "unrated" ? "Left unrated." : "Rated."}</div>
          <div className="rise rise-2 mono" style={{ fontSize: 13, color: "var(--ink-dim)" }}>{coffee && coffee.name}</div>
        </div>
      )}

      {/* BrewDetail sheet — opened by tapping a day cell on the recent strip */}
      <BrewDetail
        brew={detailBrew}
        coffees={coffees}
        brews={brews}
        config={config}
        onClose={() => setDetailBrew(null)}
        onUpdate={updateBrew}
        onDelete={dismissBrewSession}
      />
    </div>
  );
}
