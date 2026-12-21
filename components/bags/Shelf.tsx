"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { Button, Duo, Empty, Icon, IconButton, Row, Section, TextInput, Tile } from "@/components/kit";
import { goTab } from "@/components/app/tabs";
import { peopleOf } from "@/lib/brew/cup";
import { coffeeStatus, cupsLeft, todayMidnightMs } from "@/lib/domain";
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
const frozenToo = ({ stat }: ShelfBag) => (stat.frozen > 0 && stat.active > 0 ? `, ${Math.round(stat.frozen)} g frozen` : "");

export function Shelf() {
  const { coffees, brews, profile, members, config } = useApp();
  const stats = useCoffeeStats(coffees, brews);
  const sections = useMemo(() => shelfSections(coffees, brews, stats), [coffees, brews, stats]);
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
          <Row key={b.coffee.id} lead={<Tile coffee={b.coffee} />} title={b.coffee.name} sub={b.coffee.roaster + frozenToo(b)} end={end(b)} onClick={() => openBag(b.coffee.id)} />
        ))}
      </Section>
    );

  return (
    <>
      <header className={css.header}>
        <h1>Shelf</h1>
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
                <Tile big coffee={b.coffee} />
                <span className={css.cardText}>
                  <b>{b.coffee.name}</b>
                  <small>{b.coffee.roaster}, {cupsText(b.stat.active)}{frozenToo(b)}</small>
                </span>
              </button>
              <IconButton icon="brew" label={`Brew ${b.coffee.name}`} onClick={() => getNav().open({ kind: "brew", coffeeId: b.coffee.id })} />
            </div>
          ))}
          {sections.ready.length === 0 && <p className={css.calm}>Nothing is ready to drink just now.</p>}
          {rows("Past its best", sections.past, (b) => cupsText(b.stat.active))}
          {rows("Resting", sections.resting, (b) => { const n = daysUntilReady(b); return `ready in ${n} ${n === 1 ? "day" : "days"}`; })}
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
  const tones = useCoffeeTones();
  const byId = new Map(coffees.map((c) => [c.id, c]));
  const days = stripDays(brews, todayMidnightMs());
  return (
    <button type="button" className={css.strip} aria-label="Cups in the last two weeks. Open the journal" onClick={() => goTab("journal")}>
      {days.map((ids, i) => (
        <i key={i}>
          {ids.map((id, j) => {
            const c = byId.get(id);
            return c && <u key={j} style={{ "--c": tones(c.notes).base } as React.CSSProperties} />;
          })}
        </i>
      ))}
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
            lead={<Tile coffee={c} />}
            title={c.name}
            sub={`${c.roaster}, ${c.archived ? "finished" : STATE_WORD[coffeeStatus(c, brews).state]}`}
            end={scores(c.id)}
            onClick={() => openBag(c.id)}
          />
        </div>
      ))}
    </>
  );
}
