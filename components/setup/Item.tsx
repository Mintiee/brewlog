"use client";
import { createContext, useContext, type ReactNode } from "react";
import { Icon, Stepper } from "@/components/kit";
import css from "./setup.module.css";

/** Which row is expanded: one at a time across the whole page. */
export const OpenItem = createContext<{ open: string | null; toggle: (id: string) => void }>({ open: null, toggle: () => {} });

/** A setting: its current value on the right, its editor underneath when tapped. */
export function Item({ id, title, value, children }: { id: string; title: string; value: ReactNode; children: ReactNode }) {
  const { open, toggle } = useContext(OpenItem);
  const on = open === id;
  return (
    <div className={css.item}>
      <button type="button" className={css.summary} aria-expanded={on} onClick={() => toggle(id)}>
        <b>{title}</b>
        <span>{value}</span>
        <Icon name={on ? "chevDown" : "chev"} size={16} />
      </button>
      {on && <div className={css.editor}>{children}</div>}
    </div>
  );
}

/** A labelled stepper. */
export function StepRow({ label, unit, ...p }: React.ComponentProps<typeof Stepper>) {
  return (
    <div className={css.line}>
      <span>{label}</span>
      <Stepper label={label} unit={unit} {...p} />
    </div>
  );
}
