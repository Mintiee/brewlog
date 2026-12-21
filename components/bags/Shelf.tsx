"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { Button, DaySquares, Duo, Empty, Icon, IconButton, Row, Section, TextInput, Tile } from "@/components/kit";
import { goTab } from "@/components/app/tabs";
import { peopleOf } from "@/lib/brew/cup";
import { avgDailyGrams, coffeeStatus, cupsLeft, formatDaysWorth, formatWeight, todayMidnightMs } from "@/lib/domain";
import { coffeeHaystack, filterCoffees, isFilterActive, originFacets, roasterFacets, type Facet } from "@/lib/domain/search";
import { useCoffeeStats } from "@/lib/hooks/useCoffeeStats";
import { getNav } from "@/lib/nav/useNav";
import { bagAverages, daysUntilReady, shelfSections, stripDays, type ShelfBag } from "@/lib/shelf/shelf";
import { useApp, useCoffeeTones } from "@/lib/store/AppContext";
import type { Brew, Coffee } from "@/lib/types";
import css from "./bags.module.css";

const openBag = (coffeeId: string) => getNav().open({ kind: "bag", coffeeId });
const addBag = () => getNav().open({ kind: "bag-form" });

const cupsText = (grams: number) => {
  const n = Math.floor(cupsLeft(grams));
  return n < 1 ? "less than a cup left" : `${n} ${n === 1 ? "cup" : "cups"} left`;
};
const cupsShort = (grams: number) => (cupsLeft(grams) < 1 ? "under 1 cup" : cupsText(grams).replace(" left", ""));
const frozenToo = ({ stat }: ShelfBag) => (stat.frozen > 0 && stat.active > 0 ? `${Math.round(stat.frozen)} g frozen` : "");

/** The coffee's tile with its country underneath. */
const Origin = ({ coffee, big }: { coffee: Coffee; big?: boolean }) => (
  <span className={css.origin}><Tile coffee={coffee} big={big} />{coffee.origin && coffee.origin !== "—" && <small>{coffee.origin}</small>}</span>
);

const Name = ({ coffee }: { coffee: Coffee }) => <span className={css.name}>{coffee.name} <small>{coffee.roaster}</small></span>;

/** The varietal, then the bag's notes, each with a small mark in its own colour. */
function About({ coffee, more }: { coffee: Coffee; more?: string }) {
  const tones = useCoffeeTones();
  return (
    <>
      <span className={css.kind}>{[...coffee.varietals, more].filter((x) => x && x !== "—").join(", ")}</span>
      {coffee.notes.length > 0 && (
        <span className={css.notes}>
          {coffee.notes.map((n) => <span key={n} style={{ "--c": tones([n]).base } as React.CSSProperties}>{n}</span>)}
        </span>
      )}
    </>
  );
}

export function Shelf() {
  const { coffees, brews, profile, members, config } = useApp();
  const stats = useCoffeeStats(coffees, brews);
  const sections = useMemo(() => shelfSections(coffees, brews, stats), [coffees, brews, stats]);
  // Everything on the shelf, freezer included, at the rate of the last two weeks.
  const total = useMemo(() => coffees.reduce((sum, c) => sum + (c.archived ? 0 : stats.get(c.id)?.remaining ?? 0), 0), [coffees, stats]);
  const perDay = useMemo(() => avgDailyGrams(brews), [brews]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState<string | null>(null);
  const [roaster, setRoaster] = useState<string | null>(null);
  const [showFinished, setShowFinished] = useState(false);

  // Haystacks and facets rebuild only when the shelf changes, never per keystroke.
  const haystacks = useMemo(() => new Map(coffees.map((c) => [c.id, coffeeHaystack(c)])), [coffees]);
  const origins = useMemo(() => originFacets(coffees), [coffees]);
  const roasters = useMemo(() => roasterFacets(coffees), [coffees]);
  const deferred = useDeferredValue(query);
  const filtering = searching && isFilterActive({ query, origin, roaster });
  const results = useMemo(() => {
    if (!isFilterActive({ query: deferred, origin, roaster })) return [];
    // Live bags first, then finished; newest roast first within each.
    return filterCoffees(coffees, { query: deferred, origin, roaster }, haystacks).sort(
      (a, b) => Number(a.archived) - Number(b.archived) || (b.roasted_at || "").localeCompare(a.roasted_at || ""),
    );
  }, [coffees, haystacks, deferred, origin, roaster]);

  const clear = () => { setQuery(""); setOrigin(null); setRoaster(null); };
  // Closing always returns the plain shelf: no filter is left applied out of sight.
  const toggleSearch = () => { if (searching) clear(); setSearching(!searching); };

  const people = peopleOf(profile, members, config);
  const scores = (id: string) => {
    const a = bagAverages(id, brews, people, members);
    return a.me == null && a.partner == null ? null : <Duo me={a.me} partner={a.partner} partnerName={people.partner} />;
  };

  const chips = (facets: Facet[], value: string | null, set: (v: string | null) => void, label: string) =>
    facets.length > 1 && (
      <div className={css.chips} role="group" aria-label={label}>
        {facets.map((f) => (
          <button key={f.key} type="button" aria-pressed={value === f.key} onClick={() => set(value === f.key ? null : f.key)}>{f.name}</button>
        ))}
      </div>
    );

  const rows = (title: string, bags: ShelfBag[], end: (b: ShelfBag) => string) =>
    bags.length > 0 && (
      <Section title={title}>
        {bags.map((b) => (
          <Row key={b.coffee.id} lead={<Origin coffee={b.coffee} />} title={<Name coffee={b.coffee} />} sub={<About coffee={b.coffee} more={frozenToo(b)} />} end={<span className={css.end}>{end(b)}</span>} onClick={() => openBag(b.coffee.id)} />
        ))}
      </Section>
    );

  return (
    <>
      <header className={css.header}>
        <div className={css.heading}><h1>Shelf</h1>{total > 0 && <p>{formatWeight(total)}{perDay > 0 && `, ${formatDaysWorth(total / perDay)}`}</p>}</div>
        {coffees.length > 0 && <IconButton filled icon={searching ? "close" : "search"} label={searching ? "Close search" : "Search"} aria-expanded={searching} onClick={toggleSearch} />}
        <IconButton filled icon="plus" label="Add a bag" onClick={addBag} />
        <button type="button" className={css.initial} aria-label="Settings" onClick={() => getNav().open({ kind: "settings" })}>
          {(profile.name || "You").trim().charAt(0).toUpperCase()}
        </button>
      </header>

      {searching && (
        <>
          <div className={css.search}>
            <TextInput autoFocus inputMode="search" enterKeyHint="search" placeholder="Search bags, farms, notes…" aria-label="Search the shelf" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && <IconButton icon="close" label="Clear search" onClick={() => setQuery("")} />}
          </div>
          {chips(origins, origin, setOrigin, "Origin")}
          {chips(roasters, roaster, setRoaster, "Roaster")}
        </>
      )}

      {filtering ? (
        <Results results={results} brews={brews} scores={scores} onClear={clear} />
      ) : coffees.length === 0 ? (
        <Empty title="Your shelf is empty" body="Scan a bag, paste a link or type it in.">
          <Button onClick={addBag}>Add a coffee</Button>
        </Empty>
      ) : (
        <>
          <Strip brews={brews} coffees={coffees} />
          {sections.ready.map((b) => (
            <div className={css.card} key={b.coffee.id}>
              <button type="button" className={css.open} onClick={() => openBag(b.coffee.id)}>
                <Origin big coffee={b.coffee} />
                <span className={css.cardText}>
                  <b><Name coffee={b.coffee} /></b>
                  <small><About coffee={b.coffee} more={frozenToo(b)} /></small>
                </span>
              </button>
              <button type="button" className={css.brew} aria-label={`Brew ${b.coffee.name}, ${cupsText(b.stat.active)}`} onClick={() => getNav().open({ kind: "brew", coffeeId: b.coffee.id })}>
                <Icon name="brew" /><small>{cupsShort(b.stat.active)}</small>
              </button>
            </div>
          ))}
          {sections.ready.length === 0 && <p className={css.calm}>Nothing is ready to drink just now.</p>}
          {rows("Past its best", sections.past, (b) => cupsShort(b.stat.active))}
          {rows("Resting", sections.resting, (b) => { const n = daysUntilReady(b); return `in ${n} ${n === 1 ? "day" : "days"}`; })}
          {rows("In the freezer", sections.frozen, (b) => `${Math.round(b.stat.frozen)} g`)}
          {sections.empty.length > 0 && rows("Looks empty", sections.empty, () => "")}
          {sections.finished.length > 0 && (
            <>
              <button type="button" className={css.disclosure} aria-expanded={showFinished} onClick={() => setShowFinished(!showFinished)}>
                <Icon name={showFinished ? "chevDown" : "chev"} />Finished, {sections.finished.length}
              </button>
              {showFinished && sections.finished.map(({ coffee }) => (
                <Row key={coffee.id} lead={<Tile coffee={coffee} />} title={coffee.name} sub={coffee.roaster} end={scores(coffee.id)} onClick={() => openBag(coffee.id)} />
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}

/** The last two weeks, today on the right, one square a day. Opens the Journal. */
function Strip({ brews, coffees }: { brews: Brew[]; coffees: Coffee[] }) {
  const byId = new Map(coffees.map((c) => [c.id, c]));
  const today = todayMidnightMs();
  const days = stripDays(brews, today).map((ids, i, all) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (all.length - 1 - i));
    return { at: d.getTime(), coffees: ids.map((id) => byId.get(id) ?? { notes: [] }) };
  });
  return (
    <button type="button" className={css.strip} aria-label="Cups in the last two weeks. Open the journal" onClick={() => goTab("journal")}>
      <DaySquares days={days} />
      <Icon name="chev" />
    </button>
  );
}

const STATE_WORD = { resting: "resting", peak: "at its best", past: "past its best", frozen: "frozen" } as const;

function Results({ results, brews, scores, onClear }: { results: Coffee[]; brews: Brew[]; scores: (id: string) => React.ReactNode; onClear: () => void }) {
  if (!results.length) {
    return (
      <Empty title="No bags match" body="Try a farm, roaster, origin or tasting note.">
        <Button look="quiet" onClick={onClear}>Clear filters</Button>
      </Empty>
    );
  }
  return (
    <>
      <p className={css.count}>{results.length} {results.length === 1 ? "bag" : "bags"}</p>
      {results.map((c) => (
        <div key={c.id} className={c.archived ? css.faded : undefined}>
          <Row
            lead={<Origin coffee={c} />}
            title={<Name coffee={c} />}
            sub={<About coffee={c} more={c.archived ? "finished" : STATE_WORD[coffeeStatus(c, brews).state]} />}
            end={scores(c.id)}
            onClick={() => openBag(c.id)}
          />
        </div>
      ))}
    </>
  );
}
