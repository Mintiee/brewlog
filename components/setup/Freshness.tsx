"use client";
import { useMemo, useState } from "react";
import { Icon, Section } from "@/components/kit";
import { useAppSelector } from "@/lib/store/AppContext";
import { moveReadyFrom, roasterGroups, type RoasterRow } from "@/lib/setup/roasters";
import type { RoasterWindow } from "@/lib/types";
import { Item, StepRow } from "./Item";
import { useConfig } from "./useConfig";
import css from "./setup.module.css";

export function Freshness() {
  const { config, update } = useConfig();
  const { rest_days: rest, peak_days: peak, serving_grams: serving } = config;
  const set = Object.keys(config.roaster_rest).length;
  return (
    <Section title="Freshness">
      <Item id="rest" title="Ready from" value={`${rest} days`}>
        <StepRow label="Days after roast" value={rest} step={1} min={1} max={peak - 1} onChange={(v) => update({ rest_days: Math.round(v) })} />
        <p className={css.hint}>When a coffee finishes resting. Used for any roaster without its own window.</p>
      </Item>
      <Item id="peak" title="Best until" value={`${peak} days`}>
        <StepRow label="Days after roast" value={peak} step={1} min={rest + 1} max={365} onChange={(v) => update({ peak_days: Math.round(v) })} />
        <p className={css.hint}>When the drink window closes. Used for any roaster without its own window.</p>
      </Item>
      <Item id="serving" title="Serving size" value={`${serving} g`}>
        <StepRow label="Coffee per cup" value={serving} unit=" g" step={0.5} min={5} max={30} onChange={(v) => update({ serving_grams: +v.toFixed(1) })} />
      </Item>
      <Item id="roasters" title="By roaster" value={set ? `${set} set` : "None set"}><Roasters /></Item>
    </Section>
  );
}

/** One row per roaster; a row shows the household default until a stepper is moved,
 *  so opening one to look costs nothing. */
function Roasters() {
  const coffees = useAppSelector((s) => s.coffees);
  const { config, change } = useConfig();
  const { rest_days, peak_days, roaster_rest: windows, hidden_roasters: hidden } = config;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const groups = useMemo(() => roasterGroups(coffees, windows, hidden), [coffees, windows, hidden]);

  const setWindow = (row: RoasterRow, patch: Partial<RoasterWindow>) => change((c) => {
    const cur = c.roaster_rest[row.key] ?? { rest_days: c.rest_days, peak_days: c.peak_days };
    return { ...c, roaster_rest: { ...c.roaster_rest, [row.key]: { ...cur, ...patch, name: row.name } } };
  });
  const clear = (key: string) => change((c) => {
    const next = { ...c.roaster_rest };
    delete next[key];
    return { ...c, roaster_rest: next };
  });
  const setHidden = (key: string, hide: boolean) => {
    change((c) => ({ ...c, hidden_roasters: hide ? [...c.hidden_roasters, key] : c.hidden_roasters.filter((k) => k !== key) }));
    setExpanded(null); // the row is about to move lists; don't leave it open elsewhere
  };

  const renderRow = (row: RoasterRow) => {
    const open = expanded === row.key;
    const w = row.window ?? { rest_days, peak_days };
    const isHidden = hidden.includes(row.key);
    return (
      <div key={row.key} className={css.sub}>
        <button type="button" className={css.summary} aria-expanded={open} onClick={() => setExpanded(open ? null : row.key)}>
          <b>{row.name}</b>
          <span className={row.window ? css.own : undefined}><span className={css.measure}>{w.rest_days}–{w.peak_days}</span> days</span>
          <Icon name={open ? "chevDown" : "chev"} size={16} />
        </button>
        {open && (
          <div className={css.editor}>
            <StepRow label="Ready from" value={w.rest_days} step={1} min={1} max={364} onChange={(v) => setWindow(row, moveReadyFrom(w, Math.round(v)))} />
            <StepRow label="Best until" value={w.peak_days} step={1} min={w.rest_days + 1} max={365} onChange={(v) => setWindow(row, { rest_days: w.rest_days, peak_days: Math.round(v) })} />
            <div className={css.links}>
              {row.window && <button type="button" className={css.link} aria-label={`Use the default window for ${row.name}`} onClick={() => clear(row.key)}>Use default ({rest_days}–{peak_days} days)</button>}
              <button type="button" className={css.link} aria-label={`${isHidden ? "Unhide" : "Hide"} ${row.name}`} onClick={() => setHidden(row.key, !isHidden)}>{isHidden ? "Unhide" : "Hide"}</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const group = (rows: RoasterRow[], shown: boolean, toggle: () => void, label: string) => {
    if (!rows.length) return null;
    // Say when a collapsed list holds live windows, so nothing applies out of sight.
    const withWindows = rows.filter((r) => r.window).length;
    return (
      <>
        <button type="button" className={css.link} aria-expanded={shown} onClick={toggle}>
          {shown ? "Hide" : `Show ${rows.length}`} · {label}{!shown && withWindows > 0 && ` · ${withWindows} with a window`}
        </button>
        {shown && rows.map(renderRow)}
      </>
    );
  };

  const none = !groups.shelf.length && !groups.past.length && !groups.hidden.length;
  return (
    <>
      <p className={css.hint}>A roaster’s window applies to every coffee from them, past and future. Moving “Ready from” keeps the window the same length.</p>
      {none ? <p className={css.hint}>Add a coffee and its roaster will appear here.</p> : groups.shelf.map(renderRow)}
      {group(groups.past, showPast, () => setShowPast(!showPast), "not on the shelf")}
      {group(groups.hidden, showHidden, () => setShowHidden(!showHidden), "hidden")}
    </>
  );
}
