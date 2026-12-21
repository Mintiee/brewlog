"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Dial, Empty, Row, Segmented, Sheet, TextInput, Tile, useToneStyle } from "@/components/kit";
import { getNav } from "@/lib/nav/useNav";
import { useApp } from "@/lib/store/AppContext";
import { localISODate, parseTs, pourEditPatch, recipeRatio } from "@/lib/domain";
import { cupRows, cupScores } from "@/lib/brew/cup";
import { brewableBags, dayWord, defaultAudience, recipeOf, startFor, startOn, type Audience } from "@/lib/brew/recipe";
import { clearBrew, loadBrew, saveBrew } from "@/lib/brew/drafts";
import type { Brew, Brewer, Coffee, Config, Recipe, SavedRecipe } from "@/lib/types";
import { useCupActions } from "./useCups";
import css from "./cup.module.css";

type Key = "grind" | "dose" | "water" | "temp" | "bypass";
interface Num { key: Key; label: string; unit: string; min: number; max: number; step: number }

const numbers = (config: Config, bypass: boolean): Num[] => {
  const g = config.grinder;
  return [
    { key: "grind", label: "Grind", unit: g.unit, min: g.grind_min ?? 0, max: g.grind_max ?? 50, step: g.grind_step || 1 },
    { key: "dose", label: "Coffee", unit: "g", min: 5, max: 40, step: 0.1 },
    { key: "water", label: "Water", unit: "g", min: 50, max: 600, step: 1 },
    { key: "temp", label: "Temperature", unit: "°C", min: 80, max: 100, step: 1 },
    ...(bypass ? [{ key: "bypass" as const, label: "Added after", unit: "g", min: 0, max: 400, step: 1 }] : []),
  ];
};

interface Cup { brewer: Brewer; recipe: Recipe; audience: Audience; last: Brew | null }

export function BrewSheet({ coffeeId, editBrewId }: { coffeeId?: string; editBrewId?: string }) {
  const { coffees, brews, config } = useApp();
  const editing = brews.find((b) => b.id === editBrewId);
  // Fixed while the sheet is open: logging or a sync must not reorder bags under a swipe.
  const [ids] = useState(() => {
    if (editBrewId) return editing ? [editing.coffee_id] : [];
    const list = brewableBags(coffees, brews).map((c) => c.id);
    return coffeeId && !list.includes(coffeeId) ? [coffeeId, ...list] : list;
  });
  const bags = ids.map((id) => coffees.find((c) => c.id === id)).filter((c): c is Coffee => !!c);

  if (!bags.length) return (
    <Sheet><Empty title="Nothing to brew yet" body="Add a bag and it will be here, ready to go."><Button onClick={() => getNav().replace({ kind: "bag-form" })}>Add a coffee</Button></Empty></Sheet>
  );
  if (!config.brewers.length && !editing) return (
    <Sheet><Empty title="What do you brew with?" body="Add your brewer once and it will be remembered."><Button onClick={() => getNav().replace({ kind: "settings" })}>Open settings</Button></Empty></Sheet>
  );
  return <Brewing bags={bags} startAt={coffeeId} editing={editing} />;
}

function Brewing({ bags, startAt, editing }: { bags: Coffee[]; startAt?: string; editing?: Brew }) {
  const { brews, config, recipes, members, updateBrew, addRecipe } = useApp();
  const { people, log } = useCupActions();
  const tone = useToneStyle();
  const hasPartner = !!people.partnerId;

  const begin = (c: Coffee): Cup => {
    const s = startFor(c, brews, config)!;
    return { ...s, audience: defaultAudience(s.brewer, hasPartner) };
  };
  // Restored after an eviction, unless a particular bag was asked for.
  const [draft] = useState(() => {
    const d = editing ? null : loadBrew();
    const brewer = config.brewers.find((b) => b.id === d?.brewerId);
    return d && brewer && bags.some((c) => c.id === d.coffeeId) && (!startAt || startAt === d.coffeeId) ? { ...d, brewer } : null;
  });
  const [i, setI] = useState(() => Math.max(0, bags.findIndex((c) => c.id === (draft?.coffeeId ?? startAt))));
  const [cups, setCups] = useState<Record<string, Cup>>(() => {
    if (editing) {
      // A cup whose brewer has since been removed from settings can still be corrected.
      const brewer = config.brewers.find((b) => b.id === editing.brewer_id) ?? { id: editing.brewer_id, short: "Brewer", bypass: editing.bypass > 0 } as Brewer;
      return { [editing.coffee_id]: { brewer, recipe: recipeOf(editing), audience: "me", last: editing } };
    }
    if (!draft) return {};
    const c = bags.find((x) => x.id === draft.coffeeId)!;
    return { [c.id]: { brewer: draft.brewer, recipe: draft.recipe, audience: draft.audience, last: startOn(c, draft.brewer, brews, config).last } };
  });
  const [field, setField] = useState<Key>("grind");
  const [panel, setPanel] = useState<"water" | "recipes" | null>(null);
  const [name, setName] = useState("");
  const [today] = useState(() => Date.now());
  const [date, setDate] = useState(() => (editing ? localISODate(parseTs(editing.started_at)) : ""));

  const at = Math.min(i, bags.length - 1);
  const coffee = bags[at];
  const cup = cups[coffee.id] ?? begin(coffee);
  const { brewer, recipe: r, last } = cup;
  const set = (p: Partial<Cup>) => setCups((all) => ({ ...all, [coffee.id]: { ...(all[coffee.id] ?? cup), ...p } }));
  const setRecipe = (p: Partial<Recipe>) => setCups((all) => { const was = all[coffee.id] ?? cup; return { ...all, [coffee.id]: { ...was, recipe: { ...was.recipe, ...p } } }; });

  useEffect(() => {
    if (!editing) saveBrew({ coffeeId: coffee.id, brewerId: brewer.id, recipe: r, audience: cup.audience });
  }, [editing, coffee.id, brewer.id, r, cup.audience]);
  useEffect(() => clearBrew, []);

  const pick = useRef<HTMLDivElement>(null);
  const [first] = useState(at);
  useLayoutEffect(() => { const el = pick.current; if (el) el.scrollLeft = first * el.clientWidth; }, [first]);

  // Older cups can carry an "after" pour their brewer no longer declares.
  const nums = numbers(config, brewer.bypass || r.bypass > 0);
  const active = nums.find((n) => n.key === field) ?? nums[0];
  const changed = last ? nums.filter((n) => (last[n.key] || 0) !== (r[n.key] || 0)) : [];

  const chooseBrewer = (b: Brewer) => {
    if (editing) return set({ brewer: b });
    set({ ...startOn(coffee, b, brews, config), audience: defaultAudience(b, hasPartner) });
  };
  const applyRecipe = (s: SavedRecipe) => {
    const b = config.brewers.find((x) => x.id === s.brewer_id) ?? brewer;
    set({ brewer: b, recipe: recipeOf(s), last: startOn(coffee, b, brews, config).last });
    setPanel(null);
  };
  const keepRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void addRecipe({ id: crypto.randomUUID(), name: name.trim(), ...r, bypass: r.bypass || 0, ratio: recipeRatio(r), brewer_id: brewer.id });
    setName("");
    setPanel(null);
  };

  const saveEdit = () => {
    if (!editing) return;
    const siblings = cupRows(editing, brews);
    for (const { id, patch } of pourEditPatch({ target: editing, siblings, form: { ...r, bypass: r.bypass || 0, date: date || localISODate(parseTs(editing.started_at)) }, coffee, brews })) {
      void updateBrew(id, { ...patch, brewer_id: brewer.id });
    }
    getNav().close();
  };

  const story = () => {
    if (editing) return "Fix what was different. Your rating stays as it is.";
    if (!last) return `First time with this one on ${brewer.short}`;
    const { me, partner } = cupScores(cupRows(last, brews), people, members);
    const scores = [me?.stars != null && `you ${me.stars}`, partner?.stars != null && `${people.partner} ${partner.stars}`].filter(Boolean).join(", ");
    return `${changed.length ? "Changed from" : "Same as"} ${dayWord(parseTs(last.started_at), today)}${scores ? ` (${scores})` : ""}`;
  };

  return (
    <Sheet
      style={tone(coffee)}
      head={<>
        <div
          ref={pick} className={css.pick} aria-label={bags.length > 1 ? "Swipe to change bag" : undefined}
          onScroll={(e) => { const el = e.currentTarget; const n = Math.round(el.scrollLeft / el.clientWidth); if (n !== at && bags[n]) { setI(n); setPanel(null); } }}
        >
          {bags.map((c) => <div key={c.id} className={css.bag}><Tile coffee={c} big /><div className={css.name}><strong>{c.name}</strong><small>{c.roaster}</small></div></div>)}
        </div>
        <div className={css.dots} aria-hidden="true">{bags.length > 1 && bags.map((c, n) => <i key={c.id} data-on={n === at} />)}</div>
      </>}
      foot={<Button onClick={() => (editing ? saveEdit() : log(coffee, brewer, r, cup.audience))}>{editing ? "Save changes" : "Log this cup"}</Button>}
    >
      <Segmented label="Brewer" value={brewer.id} options={config.brewers.map((b) => ({ value: b.id, label: b.short }))} onChange={(id) => chooseBrewer(config.brewers.find((b) => b.id === id)!)} />
      <p className={css.last}>{story()}</p>
      <div className={css.nums} role="group" aria-label="Recipe">
        {nums.map((n) => (
          <button key={n.key} type="button" aria-pressed={n.key === active.key} onClick={() => setField(n.key)}>
            <span className={css.numTop}><span>{n.label}</span>{changed.includes(n) && last && <span>was {last[n.key] || 0}</span>}</span>
            <b>{r[n.key] || 0}</b><small>{n.unit}</small>
          </button>
        ))}
      </div>
      <div className={css.dial}>
        <Dial key={`${coffee.id}${brewer.id}${active.key}`} label={active.label} value={r[active.key] || 0} min={active.min} max={active.max} step={active.step} was={last ? last[active.key] || 0 : null} onChange={(v) => setRecipe({ [active.key]: v })} />
      </div>
      {!editing && (
        <Segmented<Audience>
          label="Who is it for" value={cup.audience} onChange={(audience) => set({ audience })}
          options={[{ value: "me", label: "Me" }, ...(hasPartner ? [{ value: "partner" as const, label: people.partner! }, { value: "split" as const, label: "Split" }] : []), { value: "guest", label: "Guest" }]}
        />
      )}
      {editing && <label className={css.date}>Brewed on<input type="date" value={date} max={localISODate(today)} onChange={(e) => setDate(e.target.value)} /></label>}
      <div className={css.pair}>
        <button type="button" aria-expanded={panel === "water"} onClick={() => setPanel(panel === "water" ? null : "water")}>{r.water_type ? `${r.water_type} water` : "Which water?"}</button>
        {!editing && <button type="button" aria-expanded={panel === "recipes"} onClick={() => setPanel(panel === "recipes" ? null : "recipes")}>Recipes</button>}
        <span className={css.ratio}>1:{recipeRatio(r).toFixed(1)}{r.bypass > 0 && `, ${r.water + r.bypass} g`}</span>
      </div>
      {panel === "water" && <div className={css.panel}><Segmented label="Water" value={r.water_type} options={config.waters.map((w) => ({ value: w, label: w }))} onChange={(water_type) => { setRecipe({ water_type }); setPanel(null); }} /></div>}
      {panel === "recipes" && (
        <div className={css.panel}>
          {recipes.map((s) => <Row key={s.id} title={s.name} sub={[config.brewers.find((b) => b.id === s.brewer_id)?.short, `${s.dose} g to ${s.water + (s.bypass || 0)} g`, `${s.temp}°`].filter(Boolean).join(", ")} onClick={() => applyRecipe(s)} />)}
          <form onSubmit={keepRecipe}><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Name these numbers" aria-label="Recipe name" enterKeyHint="done" /><Button type="submit" look="quiet" disabled={!name.trim()}>Keep</Button></form>
        </div>
      )}
    </Sheet>
  );
}
