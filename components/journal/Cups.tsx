"use client";
import { useMemo, useRef, useState } from "react";
import { Button, DaySquares, Duo, Row, Section, Tile, type DaySquare } from "@/components/kit";
import { journalDateText, todayMidnightMs } from "@/lib/domain";
import { peopleOf } from "@/lib/brew/cup";
import { getNav } from "@/lib/nav/useNav";
import { cupsToRate, dayName, journalCups, journalDays, type JournalCup } from "@/lib/palate/journal";
import { useAppSelector } from "@/lib/store/AppContext";
import css from "./journal.module.css";

// The journal can hold years of cups, so only a window of days is laid out.
// Display only: Stats still sees every cup.
const CHUNK_DAYS = 90;
const CALENDAR_DAYS = 28;

export function Cups() {
  const brews = useAppSelector((s) => s.brews);
  const coffees = useAppSelector((s) => s.coffees);
  const config = useAppSelector((s) => s.config);
  const profile = useAppSelector((s) => s.profile);
  const members = useAppSelector((s) => s.members);
  const [windowDays, setWindowDays] = useState(CHUNK_DAYS);
  const dayEls = useRef(new Map<number, HTMLElement>());

  const people = useMemo(() => peopleOf(profile, members, config), [profile, members, config]);
  const cups = useMemo(() => journalCups(brews, profile, people, members), [brews, profile, people, members]);
  const today = todayMidnightMs();
  const days = useMemo(() => journalDays(cups, today), [cups, today]);
  // eslint-disable-next-line react-hooks/purity -- "older than a day" is judged when the cups change
  const waiting = useMemo(() => cupsToRate(cups, profile, members, Date.now()), [cups, profile, members]);
  const coffeeById = useMemo(() => new Map(coffees.map((c) => [c.id, c])), [coffees]);
  const brewerById = useMemo(() => new Map(config.brewers.map((b) => [b.id, b.short])), [config.brewers]);
  const byDay = new Map(days.map((d) => [d.daysAgo, d.cups]));

  const visible = days.filter((d) => d.daysAgo < windowDays);
  const older = days[visible.length];

  const calendar: DaySquare[] = Array.from({ length: CALENDAR_DAYS }, (_, i) => {
    const daysAgo = CALENDAR_DAYS - 1 - i;
    const list = byDay.get(daysAgo) ?? [];
    const day = new Date(today);
    day.setDate(day.getDate() - daysAgo); // not minus 24 h: clocks change
    const at = day.getTime();
    return {
      at,
      coffees: list.map((c) => coffeeById.get(c.brew.coffee_id) ?? { notes: [] }),
      label: `${dayName(daysAgo, at)}: ${list.length} ${list.length === 1 ? "cup" : "cups"}`,
      onClick: list.length ? () => dayEls.current.get(daysAgo)?.scrollIntoView({ behavior: "smooth", block: "start" }) : undefined,
    };
  });

  const row = (cup: JournalCup, when?: string) => {
    const coffee = coffeeById.get(cup.brew.coffee_id);
    const brewer = brewerById.get(cup.brew.brewer_id) ?? cup.brew.brewer_id;
    const end = cup.guest ? "for a guest"
      : cup.pending && cup.me == null && cup.partner == null ? "not rated yet"
      : <Duo me={cup.me} partner={cup.partner} partnerName={people.partner} />;
    return (
      <div key={cup.id} className={css.cup}>
        <Row
          lead={<Tile coffee={coffee ?? { notes: [], cc: null, roaster: "" }} />}
          title={coffee?.name ?? "Unknown coffee"}
          sub={when ? `${brewer}, ${when}` : brewer}
          end={end}
          onClick={() => getNav().open({ kind: "cup", brewId: cup.id })}
        />
        {cup.note && <p className={css.note}>{cup.note.by ? `${cup.note.by}: ${cup.note.text}` : cup.note.text}</p>}
      </div>
    );
  };

  return (
    <>
      <div className={css.calendar} role="group" aria-label={`The last ${CALENDAR_DAYS} days, coloured by coffee`}>
        <DaySquares days={calendar} />
      </div>

      {waiting.length > 0 && <Section title="To rate">{waiting.map((c) => row(c, journalDateText(c.at)))}</Section>}

      {visible.map((d) => (
        <div key={d.daysAgo} className={css.dayGroup} ref={(el) => { if (el) dayEls.current.set(d.daysAgo, el); else dayEls.current.delete(d.daysAgo); }}>
          <Section title={dayName(d.daysAgo, d.at)}>{d.cups.map((c) => row(c))}</Section>
        </div>
      ))}

      {/* Snapped past any gap, so a long break never yields an empty page. */}
      {older && <div className={css.older}><Button look="quiet" onClick={() => setWindowDays(older.daysAgo + CHUNK_DAYS)}>Show older cups</Button></div>}
    </>
  );
}
