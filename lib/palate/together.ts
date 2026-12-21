// What the Stats view says: both people's scores, per cup and per group.
// Findings are stated, never advised, and only claimed when the data carries them.
import { normName, ratingOwnerId } from "@/lib/domain";
import { cupRows, cupScores, type People } from "@/lib/brew/cup";
import { familyLabel, noteIcon } from "@/lib/flavour";
import { inferSharedSessions, processLabel } from "@/lib/palate/stats";
import { varietalGroup } from "@/lib/varietal";
import type { Brew, Coffee, Config, Profile } from "@/lib/types";

/** A group needs this many cups to be named in a heading. */
const RANKABLE = 2;
/** "Notable": this much between the best and worst score, or this share of all cups. */
const NOTABLE_SPREAD = 0.6;
const NOTABLE_SHARE = 0.4;
const AGREE_WITHIN = 0.5;
const TREND_CUPS = 30;
const TREND_MIN = 4;

export interface StatCup {
  id: string;
  at: number;
  coffeeId: string;
  brewerId: string;
  restDays: number | null;
  me: number | null;
  partner: number | null;
}

const num = (v: number | null | undefined) => (v == null ? null : Number(v));
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const present = (a: (number | null)[]) => a.filter((v): v is number => v != null);
const joint = (me: number | null, partner: number | null) => mean(present([me, partner])) ?? 0;

/**
 * One entry per rated physical cup, oldest first. Guest cups and cups nobody has
 * scored are left out. Older brews logged as two un-linked rows are paired when
 * two different people rated them.
 */
export function ratedCups(brews: Brew[], people: People, members: Profile[]): StatCup[] {
  const taster = (b: Brew) => b.taster1 || members.find((m) => m.id === ratingOwnerId(b))?.name || people.me;
  const isMe = (b: Brew) => normName(taster(b)) === normName(people.me);

  const linked = new Map<string, Brew[]>();
  const loose: Brew[] = [];
  for (const b of brews) {
    if (b.guest) continue;
    if (!b.session_id) { loose.push(b); continue; }
    const rows = linked.get(b.session_id);
    if (rows) rows.push(b); else linked.set(b.session_id, [b]);
  }

  const groups: Brew[][] = [...linked.values()].map((rows) => cupRows(rows[0], rows));
  const inferred = new Map<string, { mine: Brew[]; theirs: Brew[] }>();
  for (const b of inferSharedSessions(loose.filter((x) => !x.pending && x.stars != null))) {
    // A row holding both scores is already a whole cup.
    if (!b.session_id || b.stars2 != null) { groups.push([b]); continue; }
    const g = inferred.get(b.session_id) ?? { mine: [], theirs: [] };
    (isMe(b) ? g.mine : g.theirs).push({ ...b, taster1: taster(b) });
    inferred.set(b.session_id, g);
  }
  for (const { mine, theirs } of inferred.values()) {
    for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
      groups.push([mine[i], theirs[i]].filter(Boolean));
    }
  }

  const cups: StatCup[] = [];
  for (const rows of groups) {
    const scores = cupScores(rows, people, members);
    const me = num(scores.me?.stars), partner = num(scores.partner?.stars);
    if (me == null && partner == null) continue;
    const b = rows[0];
    cups.push({ id: b.id, at: Number(b.started_at), coffeeId: b.coffee_id, brewerId: b.brewer_id, restDays: b.rest_days, me, partner });
  }
  return cups.sort((a, b) => a.at - b.at);
}

export interface ScoreRow {
  key: string;
  label: string;
  n: number;
  me: number | null;
  partner: number | null;
}

type Tag = { key: string; label: string };

export function groupCups(cups: StatCup[], tags: (c: StatCup) => Tag[]): ScoreRow[] {
  const acc = new Map<string, { label: string; n: number; me: number[]; partner: number[] }>();
  for (const c of cups) {
    for (const t of tags(c)) {
      let g = acc.get(t.key);
      if (!g) acc.set(t.key, (g = { label: t.label, n: 0, me: [], partner: [] }));
      g.n++;
      if (c.me != null) g.me.push(c.me);
      if (c.partner != null) g.partner.push(c.partner);
    }
  }
  return [...acc].map(([key, g]) => ({ key, label: g.label, n: g.n, me: mean(g.me), partner: mean(g.partner) }));
}

/** Groups with enough cups come first, best first; the rest follow. */
export function byScore(rows: ScoreRow[]): ScoreRow[] {
  return [...rows].sort((a, b) =>
    Number(b.n >= RANKABLE) - Number(a.n >= RANKABLE) || joint(b.me, b.partner) - joint(a.me, a.partner) || b.n - a.n);
}

/** The clear winner among groups that can be compared, or null. When both people
 *  score cups, only groups both have scored are compared. */
function leader(rows: ScoreRow[], together: boolean): ScoreRow | null {
  const able = byScore(rows.filter((r) => r.n >= RANKABLE && (!together || (r.me != null && r.partner != null))));
  if (able.length < 2) return null;
  return joint(able[0].me, able[0].partner) - joint(able[1].me, able[1].partner) >= 0.05 ? able[0] : null;
}

function spreadOf(rows: ScoreRow[]): number {
  const v = rows.filter((r) => r.n >= RANKABLE).map((r) => joint(r.me, r.partner));
  return v.length < 2 ? 0 : Math.max(...v) - Math.min(...v);
}

export interface ScoreSection {
  id: string;
  title: string;
  sub: string;
  rows: ScoreRow[];
  notable: boolean;
}

export interface CountSection {
  id: string;
  title: string;
  rows: { key: string; label: string; n: number }[];
  notable: boolean;
}

export interface Agreement {
  title: string;
  /** Each person's average over everything they've scored. */
  overall: { me: number | null; partner: number | null; meCups: number; partnerCups: number };
  agreed: number;
  /** Cups you both scored, oldest first: true when within half a star. */
  cups: boolean[];
  /** Partner's average minus yours on shared cups. */
  lean: number | null;
  differsOn: string | null;
  widest: { coffee: string; me: number; partner: number } | null;
  loved: string | null;
}

export interface Trend {
  title: string;
  points: { me: number | null; partner: number | null }[];
}

export interface Together {
  total: number;
  coffee: ScoreSection | null;
  agreement: Agreement | null;
  brewer: ScoreSection | null;
  rest: ScoreSection | null;
  trend: Trend | null;
  enjoyed: ScoreSection[];
  drink: CountSection[];
}

const WEEKS = ["Under 3 weeks", "3 to 4 weeks", "4 to 5 weeks", "5 to 6 weeks", "Over 6 weeks"];
const weekBucket = (days: number) => Math.min(WEEKS.length - 1, Math.max(0, Math.floor(days / 7) - 2));
const restPhrase = (label: string) => (/^\d/.test(label) ? `at ${label}` : label.toLowerCase());
const one = (label: string | null | undefined): Tag[] => (label?.trim() ? [{ key: label.trim(), label: label.trim() }] : []);

export function buildTogether({ brews, coffees, config, members, people }: {
  brews: Brew[]; coffees: Coffee[]; config: Config; members: Profile[]; people: People;
}): Together {
  const cups = ratedCups(brews, people, members);
  const coffeeById = new Map(coffees.map((c) => [c.id, c]));
  const brewerName = new Map(config.brewers.map((b) => [b.id, b.short || b.name]));
  const together = cups.some((c) => c.me != null) && cups.some((c) => c.partner != null);
  const coffeeName = (id: string) => coffeeById.get(id)?.name ?? "a coffee";
  const of = (c: StatCup, pick: (coffee: Coffee) => string | null | undefined) => {
    const coffee = coffeeById.get(c.coffeeId);
    return coffee ? one(pick(coffee)) : [];
  };

  const scored = (id: string, sub: string, rows: ScoreRow[], finding: (top: ScoreRow) => string, neutral: string): ScoreSection | null => {
    if (!rows.length) return null;
    const top = leader(rows, together);
    return { id, sub, rows: byScore(rows), title: top ? finding(top) : neutral, notable: spreadOf(rows) >= NOTABLE_SPREAD };
  };

  const coffeeRows = groupCups(cups, (c) => [{ key: c.coffeeId, label: coffeeName(c.coffeeId) }]);
  const coffee = scored("coffee", "Average score by coffee", coffeeRows,
    (t) => `${t.label} is your favourite${t.me != null && t.partner != null ? " together" : ""}`, "By coffee");

  const brewer = scored("brewer", "Average score by brewer",
    groupCups(cups, (c) => one(brewerName.get(c.brewerId) ?? c.brewerId)),
    (t) => `${t.label} scores highest`, "By brewer");

  const restRows = groupCups(cups, (c) =>
    c.restDays == null ? [] : [{ key: String(weekBucket(c.restDays)), label: WEEKS[weekBucket(c.restDays)] }]);
  const rest = scored("rest", "Average score by time since roast", restRows,
    (t) => `Highest ${restPhrase(t.label)} off roast`, "By rest time");
  rest?.rows.sort((a, b) => Number(a.key) - Number(b.key));

  const enjoyed = [
    scored("flavour", "Average score by tasting note on the bag", groupCups(cups, (c) => {
      const notes = coffeeById.get(c.coffeeId)?.notes ?? [];
      return [...new Set(notes.map(noteIcon))].filter((f) => f !== "drop").map((f) => ({ key: f, label: familyLabel(f) }));
    }), (t) => `${t.label} notes score highest`, "By flavour"),
    scored("roaster", "Average score by roaster", groupCups(cups, (c) => of(c, (x) => x.roaster)),
      (t) => `${t.label} scores highest`, "By roaster"),
    scored("origin", "Average score by origin", groupCups(cups, (c) => of(c, (x) => x.origin)),
      (t) => `${t.label} scores highest`, "By origin"),
    scored("varietal", "Average score by varietal", groupCups(cups, (c) => of(c, varietalGroup)),
      (t) => `${t.label} scores highest`, "By varietal"),
    scored("process", "Average score by process", groupCups(cups, (c) => of(c, (x) => processLabel(x.process))),
      (t) => `${t.label} coffees score highest`, "By process"),
  ].filter((s): s is ScoreSection => s != null);

  const counted = (id: string, rows: ScoreRow[], finding: (label: string) => string, neutral: string): CountSection | null => {
    if (!rows.length) return null;
    const sorted = [...rows].sort((a, b) => b.n - a.n).map(({ key, label, n }) => ({ key, label, n }));
    const total = sorted.reduce((s, r) => s + r.n, 0);
    const clear = sorted.length > 1 && sorted[0].n >= RANKABLE && sorted[0].n > sorted[1].n;
    return { id, rows: sorted, title: clear ? finding(sorted[0].label) : neutral, notable: sorted.length > 1 && sorted[0].n / total >= NOTABLE_SHARE };
  };
  const drink = [
    counted("origin", groupCups(cups, (c) => of(c, (x) => x.origin)), (l) => `${l} is what you drink most`, "Cups by origin"),
    counted("roaster", groupCups(cups, (c) => of(c, (x) => x.roaster)), (l) => `${l} is the roaster you drink most`, "Cups by roaster"),
    counted("process", groupCups(cups, (c) => of(c, (x) => processLabel(x.process))), (l) => `${l} is the process you drink most`, "Cups by process"),
  ].filter((s): s is CountSection => s != null);

  return {
    total: cups.length, coffee, brewer, rest, enjoyed, drink,
    agreement: people.partner ? agreementOf(cups, coffeeRows, coffeeName) : null,
    trend: trendOf(cups),
  };
}

function agreementOf(cups: StatCup[], coffeeRows: ScoreRow[], coffeeName: (id: string) => string): Agreement | null {
  const mine = present(cups.map((c) => c.me)), theirs = present(cups.map((c) => c.partner));
  if (!theirs.length) return null;
  const both = cups.filter((c): c is StatCup & { me: number; partner: number } => c.me != null && c.partner != null);
  const agrees = (c: { me: number; partner: number }) => Math.abs(c.me - c.partner) <= AGREE_WITHIN;
  const agreed = both.filter(agrees).length;

  const gap = (r: ScoreRow) => (r.n < RANKABLE || r.me == null || r.partner == null ? 0 : Math.abs(r.me - r.partner));
  const apart = [...coffeeRows].sort((a, b) => gap(b) - gap(a))[0];
  const wide = [...both].sort((a, b) => Math.abs(b.me - b.partner) - Math.abs(a.me - a.partner))[0];
  const loved = both.filter((c) => c.me >= 4 && c.partner >= 4).sort((a, b) => b.me + b.partner - (a.me + a.partner))[0];

  return {
    title: both.length >= RANKABLE ? `You agree on ${agreed} of ${both.length} cups` : "How often you agree",
    overall: { me: mean(mine), partner: mean(theirs), meCups: mine.length, partnerCups: theirs.length },
    agreed,
    cups: both.map(agrees),
    lean: both.length >= RANKABLE ? mean(both.map((c) => c.partner - c.me)) : null,
    differsOn: apart && gap(apart) > AGREE_WITHIN ? apart.label : null,
    widest: wide && Math.abs(wide.me - wide.partner) >= 1 ? { coffee: coffeeName(wide.coffeeId), me: wide.me, partner: wide.partner } : null,
    loved: loved ? coffeeName(loved.coffeeId) : null,
  };
}

function trendOf(cups: StatCup[]): Trend | null {
  const points = cups.slice(-TREND_CUPS).map(({ me, partner }) => ({ me, partner }));
  if (points.length < TREND_MIN) return null;
  const half = Math.floor(points.length / 2);
  const avg = (p: typeof points) => mean(p.map((x) => joint(x.me, x.partner)))!;
  const d = avg(points.slice(half)) - avg(points.slice(0, half));
  return { title: `Your scores are ${d > 0.2 ? "climbing" : d < -0.2 ? "dipping" : "holding steady"}`, points };
}
