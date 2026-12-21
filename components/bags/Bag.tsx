"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { say } from "@/components/app/notice";
import { Button, Duo, Menu, Page, Range, Row, useToneStyle } from "@/components/kit";
import { cupRows, cupScores, peopleOf, type People } from "@/lib/brew/cup";
import { coffeeStatus, cupsLeft, daysAgoFromStartedAt, frozenDays, resolveWindows, roastDateText, todayISO } from "@/lib/domain";
import { OUTLINES } from "@/lib/domain/outlines";
import { producerLabel, relatedByProducer } from "@/lib/domain/search";
import { useCoffeeStats } from "@/lib/hooks/useCoffeeStats";
import { getNav } from "@/lib/nav/useNav";
import { freshLine, setFrozen } from "@/lib/shelf/bag";
import { bagAverages, bestCup, physicalCups } from "@/lib/shelf/shelf";
import { useApp } from "@/lib/store/AppContext";
import type { Brew, Coffee, Profile } from "@/lib/types";
import css from "./bags.module.css";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const grams = (g: number) => Math.round(g);

function ago(startedAt: string) {
  const d = daysAgoFromStartedAt(startedAt);
  return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

export function Bag({ coffeeId }: { coffeeId: string }) {
  const { coffees } = useApp();
  const coffee = coffees.find((c) => c.id === coffeeId);
  useEffect(() => { if (!coffee) getNav().close(); }, [coffee]);
  return coffee ? <BagPage coffee={coffee} /> : null;
}

function BagPage({ coffee }: { coffee: Coffee }) {
  const { coffees, brews, profile, members, config, updateCoffee } = useApp();
  const tone = useToneStyle()(coffee);
  const stat = useCoffeeStats(coffees, brews).get(coffee.id)!;
  const people = peopleOf(profile, members, config);
  const cups = useMemo(() => physicalCups(brews.filter((b) => b.coffee_id === coffee.id)), [brews, coffee.id]);
  const related = useMemo(() => relatedByProducer(coffee, coffees), [coffee, coffees]);
  const averages = bagAverages(coffee.id, brews, people, members);
  const brewerName = (b: Brew) => { const found = config.brewers.find((x) => x.id === b.brewer_id); return found?.short || found?.name || "Brew"; };
  const outline = coffee.cc && OUTLINES.has(coffee.cc) ? coffee.cc : null;
  const done = coffee.archived;

  const setArchived = (archived: boolean) => {
    void updateCoffee({ ...coffee, archived });
    say({ title: archived ? "Marked as finished" : "Back on the shelf", sub: coffee.name, coffee, undo: () => void updateCoffee({ ...coffee, archived: !archived }) });
  };

  const place = [coffee.origin, coffee.region !== coffee.origin ? coffee.region : ""].filter((s) => s && s !== "—").join(", ");
  const made = [coffee.process, coffee.varietals.join(", ")].filter(Boolean).join(" · ");

  return (
    <Page
      style={tone}
      actions={<Menu items={[
        { label: "Edit", onClick: () => getNav().open({ kind: "bag-form", coffeeId: coffee.id }) },
        { label: done ? "Back on the shelf" : "Mark as finished", onClick: () => setArchived(!done) },
      ]} />}
    >
      <header className={css.hero}>
        {outline && <span className={css.outline} aria-hidden="true" style={{ "--map": `url(/maps/${outline}.svg)` } as React.CSSProperties} />}
        <p>{coffee.roaster}</p>
        <h1>{coffee.name}</h1>
        {place && <p className={css.how}>{place}</p>}
        {made && <p className={css.how}>{made}</p>}
      </header>

      {done ? (
        <Farewell coffee={coffee} cups={cups} brews={brews} people={people} members={members} brewerName={brewerName} grindUnit={config.grinder.unit} />
      ) : stat.remaining <= 0 ? (
        <section className={css.block}>
          <h2>Looks empty</h2>
          <p className={css.dim}>Roasted {roastDateText(coffee.roasted_at)}</p>
          <Button look="quiet" className={css.save} onClick={() => setArchived(true)}>Mark as finished</Button>
        </section>
      ) : (
        <>
          <Freshness coffee={coffee} brews={brews} />
          <Freezer
            key={coffee.id}
            coffee={coffee}
            remaining={stat.remaining}
            frozen={stat.frozen}
            onSet={(n) => {
              const next = setFrozen(coffee, stat.frozen, n, stat.remaining, todayISO());
              if (!next) return;
              void updateCoffee(next);
              say({
                title: next.frozen_grams ? `${grams(next.frozen_grams)} g in the freezer` : "All out of the freezer",
                sub: coffee.name,
                coffee,
                undo: () => void updateCoffee(coffee),
              });
            }}
          />
        </>
      )}

      {coffee.notes.length > 0 && (
        <section className={css.block}>
          <h2>The bag says</h2>
          <p>{coffee.notes.join(", ")}</p>
        </section>
      )}

      <section className={css.block}>
        <h2>{cups.length ? plural(cups.length, "cup") : "No cups yet"}</h2>
        {averages.me != null && (
          <p className={css.dim}>
            You average {averages.me.toFixed(1)}{averages.partner != null && `, ${people.partner} ${averages.partner.toFixed(1)}`}
          </p>
        )}
        {averages.me == null && averages.partner != null && <p className={css.dim}>{people.partner} averages {averages.partner.toFixed(1)}</p>}
        <div className={css.cups}>
          {cups.map((b) => {
            const s = cupScores(cupRows(b, brews), people, members);
            // A finished bag already quotes the notes above.
            const note = done ? "" : cupRows(b, brews).map((r) => r.note).find(Boolean);
            const sub = [note ? brewerName(b) : "", ago(b.started_at), b.guest ? "for a guest" : ""].filter(Boolean).join(", ");
            return (
              <Row
                key={b.id}
                title={note || brewerName(b)}
                sub={sub}
                end={b.guest ? undefined : <Duo me={s.me?.stars ?? null} partner={s.partner?.stars ?? null} partnerName={people.partner} />}
                onClick={() => getNav().open({ kind: "cup", brewId: b.id })}
              />
            );
          })}
        </div>
      </section>

      {related.length > 0 && (
        <section className={css.block}>
          <h2>Also from {producerLabel(coffee)}</h2>
          {related.map((c) => (
            <Row
              key={c.id}
              title={c.name}
              sub={[c.roaster, c.roasted_at && roastDateText(c.roasted_at), c.archived ? "finished" : ""].filter(Boolean).join(", ")}
              onClick={() => getNav().replace({ kind: "bag", coffeeId: c.id })}
            />
          ))}
        </section>
      )}

      {!done && stat.remaining > 0 && (
        <div className={css.sticky}>
          <Button onClick={() => getNav().open({ kind: "brew", coffeeId: coffee.id })}>
            {stat.active > 0 ? "Brew this" : "Brew from the freezer"}
          </Button>
        </div>
      )}
    </Page>
  );
}

function Freshness({ coffee, brews }: { coffee: Coffee; brews: Brew[] }) {
  const st = coffeeStatus(coffee, brews);
  const w = resolveWindows(coffee);
  const line = freshLine(st.day, w.rest, Math.max(w.peak, w.rest + 1));
  const title =
    st.state === "frozen" ? "Frozen, so it isn’t ageing"
    : st.state === "resting" ? `Ready in ${plural(w.rest - st.day, "day")}`
    : st.state === "peak" ? "At its best"
    : `${plural(st.day - Math.max(w.peak, w.rest + 1), "day")} past its best`;
  const iced = frozenDays(coffee);
  return (
    <section className={css.block}>
      <h2>{title}</h2>
      <div className={css.fresh} role="img" aria-label={`Day ${st.day} since roasting: ${title}`}>
        <i style={{ flex: line.resting }} />
        <i style={{ flex: line.best }} />
        <i style={{ flex: line.fading }} />
        <b style={{ left: `${line.at * 100}%` }} />
      </div>
      <div className={`${css.ends} ${css.dim}`}><span>resting</span><span>at its best</span><span>fading</span></div>
      <p className={css.dim}>Roasted {roastDateText(coffee.roasted_at)}{iced > 0 && `, frozen for ${plural(iced, "day")}`}</p>
    </section>
  );
}

/** One slider for how many grams are in the freezer. Saved when you let go. */
function Freezer({ coffee, remaining, frozen, onSet }: { coffee: Coffee; remaining: number; frozen: number; onSet: (grams: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onSet);
  useEffect(() => { latest.current = onSet; });
  useEffect(() => {
    // React's onChange fires on every tick; the native change event fires on release.
    const el = box.current;
    const commit = (e: Event) => { latest.current(Number((e.target as HTMLInputElement).value)); setDrag(null); };
    el?.addEventListener("change", commit);
    return () => el?.removeEventListener("change", commit);
  }, []);

  const inFreezer = Math.min(drag ?? frozen, remaining);
  const out = remaining - inFreezer;
  const cups = Math.floor(cupsLeft(out));
  return (
    <section className={`${css.block} ${css.freezer}`} ref={box}>
      <h2>{grams(remaining)} g left</h2>
      <p className={css.dim}>
        {inFreezer > 0
          ? `${grams(out)} g out, ${grams(inFreezer)} g in the freezer`
          : `${plural(cups, "cup")}. Slide to put some in the freezer.`}
      </p>
      <Range
        label={`Grams of ${coffee.name} in the freezer`}
        min={0}
        max={Math.ceil(remaining)}
        step={1}
        value={Math.ceil(inFreezer)}
        onChange={(e) => setDrag(Math.min(Number(e.target.value), remaining))}
      />
    </section>
  );
}

interface FarewellProps { coffee: Coffee; cups: Brew[]; brews: Brew[]; people: People; members: Profile[]; brewerName: (b: Brew) => string; grindUnit: string }

function Farewell({ coffee, cups, brews, people, members, brewerName, grindUnit }: FarewellProps) {
  const best = bestCup(cups, brews, people, members);
  const s = best && cupScores(cupRows(best, brews), people, members);
  const notes = [...cups].reverse().flatMap((b) => cupRows(b, brews).map((r) => ({ id: r.id, note: r.note }))).filter((n) => n.note);
  return (
    <>
      <section className={css.block}>
        <h2>Finished</h2>
        <p>{cups.length ? `${plural(cups.length, "cup")} from this bag.` : `No cups were logged from ${coffee.name}.`}</p>
        {best && s && (
          <button type="button" className={css.best} onClick={() => getNav().open({ kind: "cup", brewId: best.id })}>
            <span>
              <span className={css.dim}>Your best cup, {ago(best.started_at)}</span><br />
              <b>{brewerName(best)}</b><br />
              <span className={css.dim}>{`${best.grind} ${grindUnit}, ${best.dose} g to ${best.water + (best.bypass || 0)} g, ${best.temp}°`}</span>
            </span>
            <Duo me={s.me?.stars ?? null} partner={s.partner?.stars ?? null} partnerName={people.partner} />
          </button>
        )}
      </section>
      {notes.length > 0 && (
        <section className={css.block}>
          <h2>What you wrote</h2>
          {notes.map((n) => <p key={n.id} className={css.quote}>“{n.note}”</p>)}
        </section>
      )}
    </>
  );
}
