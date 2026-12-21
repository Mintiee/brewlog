"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Button, Empty, Section } from "@/components/kit";
import { peopleOf } from "@/lib/brew/cup";
import { buildTogether, type Agreement, type CountSection, type ScoreSection, type Trend } from "@/lib/palate/together";
import { useAppSelector } from "@/lib/store/AppContext";
import { Insight } from "./Insight";
import css from "./stats.module.css";

const SHOWN = 6;
/** Squares past this many would be slivers. */
const SQUARES = 24;
const LS_NOTABLE = "brew_stats_notable";

const clamp = (v: number) => Math.min(5, Math.max(1, v));
/** Where a score sits on the 1 to 5 line, as a CSS percentage. */
const at = (v: number) => `${((clamp(v) - 1) / 4) * 100}%`;
const fmt = (v: number | null) => (v == null ? "–" : v.toFixed(1));
const stars = (v: number) => String(+v.toFixed(1));
const cupWord = (n: number) => `${n} ${n === 1 ? "cup" : "cups"}`;

function List<T>({ rows, children }: { rows: T[]; children: (r: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? rows : rows.slice(0, SHOWN)).map(children)}
      {rows.length > SHOWN && <Button look="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</Button>}
    </>
  );
}

function Line({ label, sub, me, partner, partnerName }: { label: string; sub: string; me: number | null; partner: number | null; partnerName: string | null }) {
  return (
    <div className={`${css.line} ${partnerName ? "" : css.solo}`}>
      <span className={css.label}>{label}<small>{sub}</small></span>
      <span className={css.axis} aria-hidden="true">
        {partnerName && partner != null && <b className={css.ring} style={{ left: at(partner) }} />}
        {me != null && <b className={css.dot} style={{ left: at(me) }} />}
      </span>
      <span className={css.num} aria-label={`You ${fmt(me)}`}>{fmt(me)}</span>
      {partnerName && <span className={`${css.num} ${css.dim}`} aria-label={`${partnerName} ${fmt(partner)}`}>{fmt(partner)}</span>}
    </div>
  );
}

function Scores({ section, partnerName }: { section: ScoreSection; partnerName: string | null }) {
  return (
    <Section title={section.title} sub={section.sub}>
      <List rows={section.rows}>
        {(r) => <Line key={r.key} label={r.label} sub={cupWord(r.n)} me={r.me} partner={r.partner} partnerName={partnerName} />}
      </List>
    </Section>
  );
}

function Counts({ section }: { section: CountSection }) {
  const max = section.rows[0].n;
  return (
    <Section title={section.title} sub={`Cups by ${section.id}`}>
      <List rows={section.rows}>
        {(r) => (
          <div key={r.key} className={css.count}>
            <span className={css.label}>{r.label}</span>
            <span className={css.track} aria-hidden="true"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
            <span className={css.num}>{r.n}</span>
          </div>
        )}
      </List>
    </Section>
  );
}

function Agree({ a, partnerName }: { a: Agreement; partnerName: string }) {
  const shown = a.cups.slice(-SQUARES);
  const said: string[] = [];
  if (a.differsOn) said.push(`You differ most on ${a.differsOn}.`);
  if (a.lean != null) said.push(Math.abs(a.lean) < 0.15 ? "On shared cups you score about the same."
    : `On shared cups ${a.lean > 0 ? `${partnerName} scores` : "you score"} ${Math.abs(a.lean).toFixed(1)} higher on average.`);
  if (a.widest) said.push(`Furthest apart on one cup of ${a.widest.coffee}: you ${stars(a.widest.me)}, ${partnerName} ${stars(a.widest.partner)}.`);
  if (a.loved) said.push(`You both loved ${a.loved}.`);
  return (
    <Section title={a.title} sub={a.cups.length ? "Scores within half a star count as agreeing." : "No cup has both your scores yet."}>
      {shown.length > 0 && (
        <div className={css.agree} role="img" aria-label={`Agreed on ${a.agreed} of ${a.cups.length} shared cups`}>
          {shown.map((ok, i) => <i key={i} className={ok ? css.yes : undefined} />)}
        </div>
      )}
      {a.cups.length > SQUARES && <p className={css.foot}>The latest {SQUARES}, oldest first.</p>}
      <Line label="All cups" sub={`You ${a.overall.meCups}, ${partnerName} ${a.overall.partnerCups}`} me={a.overall.me} partner={a.overall.partner} partnerName={partnerName} />
      {said.map((s) => <p key={s} className={css.said}>{s}</p>)}
    </Section>
  );
}

const W = 300, H = 72, PAD = 7;

function TrendLine({ trend, partnerName }: { trend: Trend; partnerName: string | null }) {
  const n = trend.points.length;
  const x = (i: number) => PAD + (i / (n - 1)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (clamp(v) - 1) / 4) * (H - 2 * PAD);
  const draw = (who: "me" | "partner") => {
    const pts = trend.points.flatMap((p, i) => (p[who] == null ? [] : [{ x: x(i), y: y(p[who]) }]));
    const last = pts.at(-1);
    if (!last) return null;
    return (
      <g className={who === "me" ? css.mine : css.theirs}>
        <path d={pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} />
        <circle cx={last.x} cy={last.y} r={who === "me" ? 4 : 6} />
      </g>
    );
  };
  return (
    <Section title={trend.title} sub={`The last ${n} rated cups, oldest first`}>
      <svg className={css.trend} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Scores over time">
        {partnerName && draw("partner")}
        {draw("me")}
      </svg>
    </Section>
  );
}

export function Stats() {
  const brews = useAppSelector((s) => s.brews);
  const coffees = useAppSelector((s) => s.coffees);
  const config = useAppSelector((s) => s.config);
  const profile = useAppSelector((s) => s.profile);
  const members = useAppSelector((s) => s.members);
  // Learned varietal names arrive after load; regroup when they do.
  const varietalsVersion = useAppSelector((s) => s.varietalsVersion);
  const [notable, setNotable] = useState(() => {
    try { return localStorage.getItem(LS_NOTABLE) === "1"; } catch { return false; }
  });
  const toggle = () => {
    try { localStorage.setItem(LS_NOTABLE, notable ? "0" : "1"); } catch { /* ignore */ }
    setNotable(!notable);
  };

  const people = useMemo(() => peopleOf(profile, members, config), [profile, members, config]);
  const s = useMemo(
    () => buildTogether({ brews, coffees, config, members, people }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- varietalsVersion is a regroup trigger, not an input
    [brews, coffees, config, members, people, varietalsVersion],
  );
  const partner = people.partner;

  if (!s.total) return <Empty title="Nothing rated yet" body="Stats appear once a cup has a score." />;

  const keep = <T extends { notable: boolean }>(a: T | null): a is T => !!a && (!notable || a.notable);
  return (
    <>
      <div className={css.key}>
        <i className={css.dot} />You
        {partner && <><i className={css.ring} />{partner}</>}
        <span>out of 5</span>
      </div>
      {s.coffee && <Scores section={s.coffee} partnerName={partner} />}
      {s.agreement && partner && <Agree a={s.agreement} partnerName={partner} />}
      {[s.brewer, s.rest].filter(keep).map((x) => <Scores key={x.id} section={x} partnerName={partner} />)}
      {s.trend && <TrendLine trend={s.trend} partnerName={partner} />}
      {s.enjoyed.filter(keep).map((x) => <Scores key={x.id} section={x} partnerName={partner} />)}
      {s.drink.filter(keep).map((x) => <Counts key={x.id} section={x} />)}
      <div className={css.filter}>
        <Button look="plain" aria-pressed={notable} onClick={toggle}>{notable ? "Showing clear differences only. Show everything" : "Show clear differences only"}</Button>
      </div>
      <Insight />
    </>
  );
}
