// The Journal's cups: one entry per physical cup, grouped by local day.
import { daysAgoFromStartedAt, normName, rateBelongsTo, ratingOwnerId } from "@/lib/domain";
import { cupRows, cupScores, splitWaiting, type People } from "@/lib/brew/cup";
import type { Brew, Profile } from "@/lib/types";

export interface JournalCup {
  /** The row to open: your own half of a split when there is one. */
  id: string;
  /** The logger's row: the coffee, brewer and time of the cup. */
  brew: Brew;
  rows: Brew[];
  at: number;
  me: number | null;
  partner: number | null;
  guest: boolean;
  /** Still in someone's queue to rate. */
  pending: boolean;
  /** Yours first; `by` names the other person when it is theirs. */
  note: { text: string; by: string | null } | null;
}

const num = (v: number | null | undefined) => (v == null ? null : Number(v));

/** Every cup, newest first. The two rows of a split session are one cup. */
export function journalCups(brews: Brew[], profile: Profile, people: People, members: Profile[]): JournalCup[] {
  const sessions = new Map<string, Brew[]>();
  for (const b of brews) {
    if (!b.session_id) continue;
    const rows = sessions.get(b.session_id);
    if (rows) rows.push(b); else sessions.set(b.session_id, [b]);
  }
  const done = new Set<string>();
  const cups: JournalCup[] = [];
  for (const b of brews) {
    if (b.session_id) {
      if (done.has(b.session_id)) continue;
      done.add(b.session_id);
    }
    const rows = b.session_id ? cupRows(b, sessions.get(b.session_id)!) : [b];
    const { me, partner } = cupScores(rows, people, members);
    const mine = me?.brewId ?? rows.find((r) => rateBelongsTo(r, profile, members))?.id ?? rows[0].id;
    const noted = rows.find((r) => r.id === mine && r.note?.trim()) ?? rows.find((r) => r.note?.trim());
    let note: JournalCup["note"] = null;
    if (noted) {
      const owner = noted.taster1 || members.find((m) => m.id === ratingOwnerId(noted))?.name;
      const theirs = noted.id !== mine && !!owner && normName(owner) !== normName(people.me);
      note = { text: noted.note!.trim(), by: theirs ? owner : null };
    }
    cups.push({
      id: mine,
      brew: rows[0],
      rows,
      at: Number(rows[0].started_at),
      me: num(me?.stars),
      partner: num(partner?.stars),
      guest: rows.every((r) => r.guest),
      pending: rows.some((r) => r.pending && !r.guest),
      note,
    });
  }
  return cups.sort((a, b) => b.at - a.at);
}

export interface JournalDay {
  daysAgo: number;
  at: number;
  cups: JournalCup[];
}

/** Cups (newest first) cut into local calendar days. */
export function journalDays(cups: JournalCup[], todayMs: number): JournalDay[] {
  const days: JournalDay[] = [];
  for (const cup of cups) {
    const daysAgo = daysAgoFromStartedAt(cup.at, todayMs);
    const last = days.at(-1);
    if (last?.daysAgo === daysAgo) last.cups.push(cup);
    else days.push({ daysAgo, at: cup.at, cups: [cup] });
  }
  return days;
}

/** Your cups still unrated after a day: they have left the cup bar. */
export function cupsToRate(cups: JournalCup[], profile: Profile, members: Profile[], now: number): JournalCup[] {
  const mine = cups.flatMap((c) => c.rows.filter((r) => r.pending && !r.guest && rateBelongsTo(r, profile, members)));
  const old = new Set(splitWaiting(mine, now).old.map((r) => r.id));
  return cups.filter((c) => c.rows.some((r) => old.has(r.id)));
}

export function dayName(daysAgo: number, at: number, now = Date.now()): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  const d = new Date(at);
  const year = d.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" as const };
  return d.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", ...year });
}
