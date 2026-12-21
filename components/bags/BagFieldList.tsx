"use client";
import { useState, type ReactNode } from "react";
import { Field, Segmented, Stepper, TextInput } from "@/components/kit";
import { roasterSuggestions, todayISO, roastDateText } from "@/lib/domain";
import type { BagFields, Needed } from "@/lib/shelf/form";
import type { Coffee } from "@/lib/types";
import css from "./bags.module.css";

const COMMON = ["Washed", "Natural"];

function Process({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const picked = COMMON.includes(value) ? value : "Other";
  return (
    <div className={css.process}>
      <span>Process</span>
      <Segmented
        raised
        label="Process"
        options={[...COMMON, "Other"].map((o) => ({ value: o, label: o }))}
        value={picked}
        onChange={(v) => { if (v !== "Other") onChange(v); else if (picked !== "Other") onChange(""); }}
      />
      {picked === "Other" && <TextInput autoFocus aria-label="Other process" placeholder="e.g. Anaerobic natural" value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

export interface ListProps {
  fields: BagFields & { producer?: string };
  set: (patch: Partial<BagFields & { producer: string }>) => void;
  coffees: Coffee[];
  missing: Needed[];
  /** Scanned: show each value as a row, and open one to fix it. */
  compact?: boolean;
  /** Why the roast date needs setting. */
  dateHint?: string;
  /** Shown only when editing. */
  producerHint?: string;
  gramsLabel: string;
  gramsStep: number;
  extra?: ReactNode;
}

/** The one set of bag fields, used to add and to edit. */
export function BagFieldList({ fields: f, set, coffees, missing, compact, dateHint, producerHint, gramsLabel, gramsStep }: ListProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const needs = (k: Needed) => missing.includes(k);

  const text = (label: string, key: "roaster" | "name" | "origin" | "region" | "varietal" | "notes" | "producer", placeholder: string) => (
    <Field label={label}>
      <TextInput autoFocus={compact} placeholder={placeholder} value={f[key] ?? ""} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );

  const suggestions = roasterSuggestions(f.roaster, coffees);
  const items: { key: string; label: string; value: string; needed?: boolean; editor: ReactNode }[] = [
    {
      key: "roaster", label: "Roaster", value: f.roaster, needed: needs("roaster"),
      editor: (
        <>
          {text("Roaster", "roaster", "Roaster")}
          {suggestions.length > 0 && (
            <div className={css.wrapChips} aria-label="On your shelf">
              {suggestions.map((s) => <button key={s} type="button" onClick={() => set({ roaster: s })}>{s}</button>)}
            </div>
          )}
        </>
      ),
    },
    { key: "name", label: "Coffee", value: f.name, needed: needs("name"), editor: text("Coffee", "name", "Name or lot") },
    { key: "origin", label: "Origin", value: f.origin, needed: needs("origin"), editor: text("Origin", "origin", "Country") },
    { key: "region", label: "Region", value: f.region, editor: text("Region", "region", "Region") },
    ...(producerHint != null
      ? [{ key: "producer", label: "Producer or farm", value: f.producer ?? "", editor: text("Producer or farm", "producer", producerHint || "Links bags from the same farm") }]
      : []),
    { key: "varietal", label: "Varietal", value: f.varietal, editor: text("Varietal", "varietal", "Varietal") },
    {
      key: "process", label: "Process", value: f.process,
      editor: <Process value={f.process} onChange={(process) => set({ process })} />,
    },
    {
      key: "roastedAt", label: "Roast date", value: needs("roastedAt") ? "" : f.roastedAt && roastDateText(f.roastedAt), needed: needs("roastedAt"),
      editor: (
        <Field label="Roast date" hint={needs("roastedAt") ? dateHint : undefined}>
          <TextInput type="date" max={todayISO()} value={f.roastedAt} onChange={(e) => set({ roastedAt: e.target.value, needsRoastDate: false })} />
        </Field>
      ),
    },
    {
      key: "grams", label: gramsLabel, value: `${f.grams} g`,
      editor: (
        <div className={css.group}>
          <span>{gramsLabel}</span>
          <Stepper label={gramsLabel} unit="g" step={gramsStep} min={0} max={Math.max(2000, f.grams)} value={f.grams} onChange={(grams) => set({ grams })} />
        </div>
      ),
    },
    { key: "notes", label: "Tasting notes", value: f.notes, editor: text("Tasting notes", "notes", "Separated by commas") },
  ];

  return (
    <>
      {items.map((i) => {
        const cls = i.needed ? css.needed : "";
        if (compact && !open.has(i.key)) {
          return (
            <button key={i.key} type="button" className={`${css.fieldRow} ${cls}`} onClick={() => setOpen(new Set(open).add(i.key))}>
              <span>{i.label}</span><b>{i.value || (i.needed ? "Add" : "–")}</b>
            </button>
          );
        }
        return <div key={i.key} className={`${css.editor} ${cls}`}>{i.editor}</div>;
      })}
    </>
  );
}
