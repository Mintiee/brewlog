"use client";
import { useState } from "react";
import { Button, Field, IconButton, Section, Switch, TextInput } from "@/components/kit";
import { say } from "@/components/app/notice";
import { useAppActions, useAppSelector } from "@/lib/store/AppContext";
import { addWater, blankBrewer, finishBrewer, removeBrewer, removeWater, restoreBrewer, restoreWater, updateBrewer } from "@/lib/setup/kit";
import type { Brewer, Grinder } from "@/lib/types";
import { Item, StepRow } from "./Item";
import { useConfig } from "./useConfig";
import css from "./setup.module.css";

export function Gear() {
  const { config } = useConfig();
  const recipes = useAppSelector((s) => s.recipes);
  const { brewers, grinder } = config;
  return (
    <Section title="Gear">
      <Item id="grinder" title="Grinder" value={grinder.name || "Not set"}><GrinderEditor /></Item>
      <Item id="brewers" title="Brewers" value={`${brewers.length} brewer${brewers.length === 1 ? "" : "s"}`}><Brewers /></Item>
      <Item id="recipes" title="Saved recipes" value={recipes.length ? `${recipes.length} saved` : "None"}><Recipes /></Item>
      <Item id="water" title="Water" value={config.default_water || "Not set"}><Waters /></Item>
    </Section>
  );
}

function GrinderEditor() {
  const { config, update } = useConfig();
  const g = config.grinder;
  const set = (patch: Partial<Grinder>) => update({ grinder: { ...g, ...patch } });
  const step = g.grind_step ?? 1;
  return (
    <>
      <div className={css.pair}>
        <Field label="Name"><TextInput value={g.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Unit"><TextInput value={g.unit} onChange={(e) => set({ unit: e.target.value })} /></Field>
      </div>
      <p className={css.hint}>The unit shows on every grind readout: clicks, numbers, µm.</p>
      <StepRow label="Lowest setting" value={g.grind_min ?? 0} step={step} min={0} max={g.grind_max ?? 50} onChange={(v) => set({ grind_min: v })} />
      <StepRow label="Highest setting" value={g.grind_max ?? 50} step={step} min={g.grind_min ?? 0} max={999} onChange={(v) => set({ grind_max: v })} />
      <StepRow label="Each step" value={step} step={0.1} min={0.1} max={10} onChange={(v) => set({ grind_step: v })} />
      <p className={css.hint}>A ZP6, for example, runs 0 to 10 in steps of 0.1.</p>
    </>
  );
}

function BypassRow({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={css.line}>
      <span>Add water after brewing (bypass)</span>
      <Switch on={on} onChange={onChange} label="Add water after brewing (bypass)" />
    </div>
  );
}

function Names({ brewer, onChange }: { brewer: Brewer; onChange: (patch: Partial<Brewer>) => void }) {
  return (
    <div className={css.pair}>
      <Field label="Name"><TextInput value={brewer.name} onChange={(e) => onChange({ name: e.target.value })} /></Field>
      <Field label="Short name"><TextInput value={brewer.short} onChange={(e) => onChange({ short: e.target.value })} /></Field>
    </div>
  );
}

function Brewers() {
  const { config, change } = useConfig();
  const [draft, setDraft] = useState<Brewer | null>(null);

  const remove = (b: Brewer, i: number) => {
    if (!change((c) => removeBrewer(c, i))) return;
    say({ title: "Brewer removed", sub: b.name, undo: () => { change((c) => restoreBrewer(c, b, i)); } });
  };

  return (
    <>
      {config.brewers.map((b, i) => (
        <div key={b.id || i} className={css.group}>
          <Names brewer={b} onChange={(patch) => change((c) => updateBrewer(c, i, patch))} />
          <BypassRow on={!!b.bypass} onChange={(v) => change((c) => updateBrewer(c, i, { bypass: v }))} />
          {config.brewers.length > 1 && (
            <button type="button" className={css.link} aria-label={`Remove ${b.name || "brewer"}`} onClick={() => remove(b, i)}>Remove</button>
          )}
        </div>
      ))}
      {draft ? (
        <AddBrewer
          draft={draft} grinder={config.grinder} onChange={(patch) => setDraft({ ...draft, ...patch })} onCancel={() => setDraft(null)}
          onAdd={() => { const b = finishBrewer(draft, "b" + Date.now()); change((c) => ({ ...c, brewers: [...c.brewers, b] })); setDraft(null); }}
        />
      ) : (
        <Button look="quiet" onClick={() => setDraft(blankBrewer())}>Add a brewer</Button>
      )}
      <p className={css.hint}>Each brew remembers its own recipe. A starting recipe is only used the first time you brew on a new brewer.</p>
    </>
  );
}

function AddBrewer({ draft, grinder, onChange, onAdd, onCancel }: { draft: Brewer; grinder: Grinder; onChange: (patch: Partial<Brewer>) => void; onAdd: () => void; onCancel: () => void }) {
  return (
    <div className={css.group}>
      <h3>New brewer</h3>
      <Names brewer={draft} onChange={onChange} />
      <StepRow label="Dose" value={draft.dose} unit=" g" step={0.5} min={8} max={40} onChange={(v) => onChange({ dose: v })} />
      <StepRow label="Water" value={draft.water ?? 240} unit=" g" step={1} min={50} max={1000} onChange={(v) => onChange({ water: v })} />
      <StepRow label="Temperature" value={draft.temp} unit=" °C" step={1} min={80} max={100} onChange={(v) => onChange({ temp: v })} />
      <StepRow label="Grind" value={draft.grind} unit={grinder.unit ? ` ${grinder.unit}` : ""} step={grinder.grind_step ?? 1} min={grinder.grind_min ?? 0} max={grinder.grind_max ?? 50} onChange={(v) => onChange({ grind: v })} />
      <BypassRow on={!!draft.bypass} onChange={(v) => onChange({ bypass: v })} />
      <div className={css.actions}>
        <Button look="plain" onClick={onCancel}>Cancel</Button>
        <Button onClick={onAdd}>Add brewer</Button>
      </div>
    </div>
  );
}

function Recipes() {
  const recipes = useAppSelector((s) => s.recipes);
  const { updateRecipe, deleteRecipe, addRecipe } = useAppActions();
  if (!recipes.length) return <p className={css.hint}>No saved recipes yet. Save one from the brew screen.</p>;
  return (
    <>
      {recipes.map((r) => (
        <div key={r.id} className={css.group}>
          <Field label="Name"><TextInput value={r.name} onChange={(e) => void updateRecipe({ ...r, name: e.target.value })} /></Field>
          <p className={css.measure}>{r.dose}g · {r.water + (r.bypass || 0)}mL · {r.temp}° · grind {r.grind}</p>
          <button
            type="button" className={css.link} aria-label={`Delete ${r.name || "recipe"}`}
            onClick={() => { void deleteRecipe(r.id); say({ title: "Recipe deleted", sub: r.name, undo: () => void addRecipe(r) }); }}
          >Delete</button>
        </div>
      ))}
    </>
  );
}

function Waters() {
  const { config, change, update } = useConfig();
  const [name, setName] = useState("");

  const remove = (water: string, i: number) => {
    const wasDefault = water === config.default_water;
    change((c) => removeWater(c, water));
    say({ title: "Water removed", sub: water, undo: () => { change((c) => restoreWater(c, water, i, wasDefault)); } });
  };

  return (
    <>
      {config.waters.map((w, i) => {
        const isDefault = w === config.default_water;
        return (
          <div key={w} className={css.line}>
            <button type="button" className={css.choice} aria-pressed={isDefault} onClick={() => update({ default_water: w })}>
              <span>{w}</span>
              {isDefault && <small>Default</small>}
            </button>
            <IconButton icon="close" label={`Remove ${w}`} onClick={() => remove(w, i)} />
          </div>
        );
      })}
      <form className={css.add} onSubmit={(e) => { e.preventDefault(); if (change((c) => addWater(c, name))) setName(""); }}>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a water" aria-label="Add a water" />
        <IconButton type="submit" icon="plus" label="Add water" filled />
      </form>
      <p className={css.hint}>Tap a water to make it the default.</p>
    </>
  );
}
