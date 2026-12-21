import { normName, ratingOwnerId } from "@/lib/domain";
import type { Brew, Config, Profile } from "@/lib/types";

/** One person's score for a cup, and where it is stored. */
export interface Score {
  name: string;
  stars: number | null;
  /** The row and column that hold it. */
  brewId: string;
  slot: 1 | 2;
}

export interface People {
  me: string;
  /** The other person in the household, or null when there is nobody to rate with. */
  partner: string | null;
  partnerId: string | null;
}

/** Identity is by name, because re-logins mint duplicate profiles (see rateBelongsTo). */
export function peopleOf(profile: Profile, members: Profile[], config: Config): People {
  const other = members.find((m) => normName(m.name) !== normName(profile.name)) ?? null;
  return { me: profile.name || "You", partner: other?.name ?? (config.taster2 || null), partnerId: other?.id ?? null };
}

/** Every row of the one physical cup: both halves of a split, or just the brew.
 *  The logger's own half comes first. */
export function cupRows(brew: Brew, brews: Brew[]): Brew[] {
  if (!brew.session_id) return [brew];
  const rows = brews.filter((b) => b.session_id === brew.session_id);
  return rows.length ? rows.sort((a, b) => Number(a.rate_for != null) - Number(b.rate_for != null)) : [brew];
}

/**
 * Both people's scores for a cup, as seen by whoever is holding the phone.
 *
 * A score can live in three places: this row's `stars`, this row's `stars2` (both
 * rated on one phone), or the other half of a split. The same cup must read the
 * right way round on either phone, so scores are matched by the taster's name.
 */
export function cupScores(rows: Brew[], people: People, members: Profile[]): { me: Score | null; partner: Score | null } {
  const all: Score[] = [];
  rows.forEach((b, i) => {
    const owner = members.find((m) => m.id === ratingOwnerId(b))?.name;
    // The second half of a split belongs to the other person even once rate_for is cleared.
    const fallback = i > 0 ? people.partner : owner ?? people.me;
    all.push({ name: b.taster1 || (b.rate_for ? owner : fallback) || people.me, stars: b.stars, brewId: b.id, slot: 1 });
    if (b.stars2 != null) all.push({ name: b.taster2 || people.partner || "", stars: b.stars2, brewId: b.id, slot: 2 });
  });
  const isMe = (s: Score) => normName(s.name) === normName(people.me);
  return { me: all.find(isMe) ?? null, partner: all.find((s) => !isMe(s)) ?? null };
}

/** Where a person's score for a cup is kept, whether or not they have given one. */
export interface Side { row: Brew; slot: 1 | 2; stars: number | null }

/** Like cupScores, but also says where a missing score would go: each half of a split
 *  has its own row, and otherwise the second person uses the second slot. */
export function cupSides(rows: Brew[], people: People, members: Profile[]): { me: Side | null; partner: Side | null } {
  const { me, partner } = cupScores(rows, people, members);
  const side = (s: Score | null): Side | null => s && { row: rows.find((r) => r.id === s.brewId)!, slot: s.slot, stars: s.stars };
  const second = (): Side | null => (rows.length === 1 ? { row: rows[0], slot: 2, stars: null } : null);
  return {
    me: side(me) ?? second(),
    partner: side(partner) ?? (people.partner ? second() : null),
  };
}

export const WAITING_MS = 24 * 60 * 60 * 1000;

/** Cups still to rate, newest first: `fresh` ones ride in the cup bar, and after a
 *  day they move to "To rate" in the Journal. */
export function splitWaiting(pending: Brew[], now: number): { fresh: Brew[]; old: Brew[] } {
  const sorted = [...pending].sort((a, b) => Number(b.started_at) - Number(a.started_at));
  return {
    fresh: sorted.filter((b) => now - Number(b.started_at) < WAITING_MS),
    old: sorted.filter((b) => now - Number(b.started_at) >= WAITING_MS),
  };
}
