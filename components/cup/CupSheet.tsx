"use client";
import { useEffect, useState } from "react";
import { Button, Menu, Sheet, StarInput, TASTE, TasteScale, Tile, useToneStyle } from "@/components/kit";
import { getNav } from "@/lib/nav/useNav";
import { useApp } from "@/lib/store/AppContext";
import { brewEditPatch, journalDateText, localISODate, parseTs, previousBrewFor, rateBelongsTo, recipeDelta } from "@/lib/domain";
import { cupRows, cupSides, type Side } from "@/lib/brew/cup";
import { clearRating, EMPTY_RATING, loadRating, saveRating, type RatingDraft } from "@/lib/brew/drafts";
import type { Brew } from "@/lib/types";
import { useCupActions, useNow, useWaiting } from "./useCups";
import css from "./cup.module.css";

const ratingOf = (b: Brew): RatingDraft => ({
  stars: b.stars ?? 0, stars2: b.stars2 ?? 0, acidity: b.acidity ?? 0, sweetness: b.sweetness ?? 0, body: b.body ?? 0, clarity: b.clarity ?? 0, note: b.note ?? "",
});
const fields = Object.keys(EMPTY_RATING) as (keyof RatingDraft)[];

/** One cup: rating it the first time, and looking back at it, are the same screen. */
export function CupSheet({ brewId }: { brewId: string }) {
  const live = useApp().brews.find((b) => b.id === brewId);
  // Deleting closes the sheet; keep the last version on screen while it slides away.
  const [kept, setKept] = useState(live);
  if (live && live !== kept) setKept(live);
  useEffect(() => { if (!kept) getNav().close(); }, [kept]);
  return kept ? <Cup brew={live ?? kept} /> : null;
}

function Cup({ brew }: { brew: Brew }) {
  const { coffees, brews, config, profile, members, updateBrew } = useApp();
  const { people, rate, leaveUnrated, send, remove } = useCupActions();
  const waiting = useWaiting(useNow());
  const tone = useToneStyle();

  const rows = cupRows(brew, brews);
  const split = rows.length > 1;
  const sides = cupSides(rows, people, members);
  // The row this phone writes to: my half of a split, otherwise the cup itself.
  const mine = split ? sides.me?.row ?? brew : brew;
  const myCup = rateBelongsTo(mine, profile, members);
  // A cup handed to someone else is theirs until they've rated it.
  const theirs = mine.pending && !myCup;

  const stored = ratingOf(mine);
  const [draft, setDraft] = useState<RatingDraft | null>(() => (mine.pending ? loadRating(mine.id) : null));
  const value = draft ?? stored;
  const patch = (p: Partial<RatingDraft>) => {
    const next = { ...value, ...p };
    setDraft(next);
    if (mine.pending) saveRating(mine.id, next);
  };
  const dirty = fields.some((k) => value[k] !== stored[k]);

  const [who, setWho] = useState<"me" | "partner">("me");
  const side = sides[who];
  const canEdit = (s: Side | null) => !!s && !theirs && !mine.guest && s.row.id === mine.id;
  const starsKey = (s: Side) => (s.slot === 1 ? "stars" as const : "stars2" as const);
  const shown = (s: Side | null) => (!s ? null : s.row.id === mine.id ? value[starsKey(s)] || null : s.stars);
  const editable = canEdit(side);
  // Taste and note describe a row, so on a split they follow whose half you're looking at.
  const taste = side && side.row.id !== mine.id ? ratingOf(side.row) : value;

  const coffee = coffees.find((c) => c.id === brew.coffee_id);
  const brewer = config.brewers.find((b) => b.id === brew.brewer_id);
  const started = parseTs(brew.started_at);

  const save = () => {
    const primary = sides.me?.slot === 1 ? people.me : people.partner ?? people.me;
    const second = sides.me?.slot === 1 ? people.partner : people.me;
    if (mine.pending) {
      const { stars2, ...own } = value;
      return rate(mine, { ...own, taster1: people.me, stars2: stars2 || null, taster2: stars2 ? second : null });
    }
    // Only this row: nothing about the pour changed, and the other half isn't ours to write.
    const [own] = brewEditPatch({
      target: mine, siblings: [mine], meName: primary,
      form: { ...value, taster2: mine.taster2 || second || "", date: localISODate(started), dose: mine.dose, water: mine.water, bypass: mine.bypass || 0, temp: mine.temp, grind: mine.grind, water_type: mine.water_type || "" },
    });
    void updateBrew(own.id, own.patch);
    clearRating(mine.id);
    getNav().close();
  };

  const nth = waiting.findIndex((b) => b.id === mine.id);
  const next = nth >= 0 && waiting.length > 1 ? waiting[(nth + 1) % waiting.length] : null;

  const menu = [
    ...(mine.pending && myCup && !mine.guest ? [
      ...(people.partnerId && !split && !mine.rate_for ? [{ label: `Send to ${people.partner}`, onClick: () => send(mine) }] : []),
      { label: "Leave unrated", onClick: () => leaveUnrated(mine) },
    ] : []),
    ...(theirs && !split ? [{ label: "I'll rate it instead", onClick: () => { void updateBrew(mine.id, { rate_for: null }); } }] : []),
    { label: "Fix the recipe", onClick: () => getNav().open({ kind: "brew", editBrewId: brew.id }) },
    { label: split ? "Delete both halves" : "Delete this cup", danger: true, onClick: () => remove(brew) },
  ];

  const scoreButton = (key: "me" | "partner", name: string) => {
    const s = sides[key];
    const waits = !canEdit(s) && s?.stars == null;
    const v = shown(s);
    const why = mine.guest ? "for a guest" : s?.row.pending ? (key === "partner" ? "on their phone" : "not yours") : "unrated";
    return (
      <button type="button" aria-pressed={who === key} disabled={waits} onClick={() => setWho(key)}>
        {name}<b className={waits ? css.wait : undefined}>{waits ? why : v ?? "–"}</b>
      </button>
    );
  };

  const total = brew.water + (brew.bypass || 0);
  const line = [brewer?.short, `${brew.grind} ${config.grinder.unit}`, `${brew.dose} g to ${total} g`, `${brew.temp}°`].filter(Boolean).join(", ");
  const footer = mine.pending ? !theirs && !mine.guest : dirty;

  return (
    <Sheet
      style={coffee && tone(coffee)}
      head={
        <div className={css.hero}>
          {coffee && <Tile coffee={coffee} big />}
          <div className={css.name}>
            <strong>{coffee?.name ?? "A coffee that's gone"}</strong>
            <button type="button" className={css.recipe} aria-label={`Fix the recipe: ${line}`} onClick={() => getNav().open({ kind: "brew", editBrewId: brew.id })}>{line}</button>
          </div>
          <Menu items={menu} />
        </div>
      }
      foot={footer ? <>
        {next && <button type="button" className={css.next} onClick={() => getNav().replace({ kind: "cup", brewId: next.id })}>Cup {nth + 1} of {waiting.length}. Next one</button>}
        <Button disabled={mine.pending ? !value.stars : !dirty} onClick={save}>{mine.pending ? "Save" : "Save changes"}</Button>
      </> : undefined}
    >
      <div className={`${css.both} ${people.partner ? "" : css.one}`} role="group" aria-label="Whose score">
        {scoreButton("me", "You")}
        {people.partner && scoreButton("partner", people.partner)}
      </div>
      {side && editable && <>
        <StarInput label={who === "me" ? "Your score" : `Score from ${people.partner}`} value={value[starsKey(side)]} onChange={(v) => patch({ [starsKey(side)]: v })} />
        {TASTE.map((axis) => <TasteScale key={axis.key} axis={axis} value={value[axis.key]} onChange={(v) => patch({ [axis.key]: v })} />)}
        <textarea className={css.note} rows={1} value={value.note} placeholder="What did you notice?" aria-label="Note" onChange={(e) => patch({ note: e.target.value })} />
      </>}
      {side && !editable && side.stars != null && (
        <div inert>
          <StarInput label="Score" value={side.stars} onChange={() => {}} />
          {TASTE.filter((a) => taste[a.key]).map((axis) => <TasteScale key={axis.key} axis={axis} value={taste[axis.key]} onChange={() => {}} />)}
          {taste.note && <p className={css.said}>{taste.note}</p>}
        </div>
      )}
      {!mine.pending || mine.guest || theirs ? <Facts brew={brew} notes={mine.pending && !mine.guest ? [] : coffee?.notes ?? []} roaster={coffee?.roaster} /> : null}
    </Sheet>
  );
}

/** What there is to know about a cup once it's rated. Kept back before that, so the
 *  roaster's words don't become yours. */
function Facts({ brew, notes, roaster }: { brew: Brew; notes: string[]; roaster?: string }) {
  const { brews, config } = useApp();
  // Not this cup's own other half.
  const others = brew.session_id ? brews.filter((b) => b.session_id !== brew.session_id) : brews;
  const prev = previousBrewFor(brew.coffee_id, brew.brewer_id, others, brew.id, parseTs(brew.started_at));
  const changes = prev && recipeDelta(prev, brew).filter((d) => d.changed);
  return (
    <dl className={css.facts}>
      <dt>Brewed</dt>
      <dd>{journalDateText(parseTs(brew.started_at))}{brew.rest_days != null && `, ${brew.rest_days} days after roasting`}</dd>
      {brew.water_type && <><dt>Water</dt><dd>{brew.water_type}{brew.bypass > 0 && `, ${brew.bypass} g added after`}</dd></>}
      {changes && <><dt>Since the cup before</dt><dd>{changes.length ? changes.map((d) => `${{ dose: "Coffee", temp: "Temperature" }[d.key] ?? d.label} ${d.prev} to ${d.current}${d.key === "grind" ? ` ${config.grinder.unit}` : d.key === "temp" ? "°" : " g"}`).join(", ") : "Same recipe"}</dd></>}
      {notes.length > 0 && <><dt>{roaster} tasted</dt><dd>{notes.join(", ")}</dd></>}
    </dl>
  );
}
