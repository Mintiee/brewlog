"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import css from "./kit.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { look?: "primary" | "quiet" | "plain" | "danger" };
export function Button({ look = "primary", className, ...p }: BtnProps) {
  return <button type="button" {...p} className={cx(css.btn, css[look], className)} />;
}

export function IconButton({ icon, label, filled, ...p }: { icon: string; label: string; filled?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" aria-label={label} {...p} className={cx(css.iconBtn, filled && css.filled, p.className)}><Icon name={icon} /></button>;
}

export interface Option<T extends string> { value: T; label: string }
export function Segmented<T extends string>({ options, value, onChange, label, raised }: { options: Option<T>[]; value: T; onChange: (v: T) => void; label: string; raised?: boolean }) {
  return (
    <div className={cx(css.seg, raised && css.raised)} role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Section({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return <section className={css.section}><h2>{title}</h2>{sub && <p>{sub}</p>}{children}</section>;
}

interface RowProps { lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void }
/** The one list row. A button when it does something, a plain row otherwise. */
export function Row({ lead, title, sub, end, onClick }: RowProps) {
  const inner = <>{lead}<span className={css.rowText}><b>{title}</b>{sub && <small>{sub}</small>}</span>{end != null && <span className={css.rowEnd}>{end}</span>}</>;
  return onClick ? <button type="button" className={css.row} onClick={onClick}>{inner}</button> : <div className={css.row}>{inner}</div>;
}

const fmt = (n: number | null | undefined) => (n == null ? "–" : String(+n.toFixed(1)));
/** Both people's scores, always in the same order. */
export function Duo({ me, partner, partnerName }: { me: number | null; partner: number | null; partnerName: string | null }) {
  return <span className={css.duo}><span>You<b>{fmt(me)}</b></span>{partnerName && <span>{partnerName}<b>{fmt(partner)}</b></span>}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className={css.field}><span>{label}</span>{children}{hint && <div className={css.hint}>{hint}</div>}</label>;
}

export function TextInput({ suggestions, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { suggestions?: string[] }) {
  const id = useId();
  return <><input {...p} list={suggestions?.length ? id : undefined} className={css.input} />{!!suggestions?.length && <datalist id={id}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}</>;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={css.switch} onClick={() => onChange(!on)} />;
}

export function Range({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="range" aria-label={label} {...p} className={css.range} />;
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return <div className={css.empty}><h2>{title}</h2>{body && <p>{body}</p>}{children}</div>;
}

/** Press and hold to repeat: a pause, then a steady rate, then faster. */
export function useHoldRepeat(step: (dir: 1 | -1) => void) {
  const latest = useRef(step);
  useEffect(() => { latest.current = step; });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  return (dir: 1 | -1) => ({
    onPointerDown: () => {
      held.current = false;
      stop();
      let n = 0;
      const tick = () => { held.current = true; latest.current(dir); timer.current = setTimeout(tick, ++n > 12 ? 50 : 120); };
      timer.current = setTimeout(tick, 500);
    },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (held.current) held.current = false; else latest.current(dir); },
  });
}

const clampStep = (v: number, min: number, max: number) => Math.min(max, Math.max(min, +v.toFixed(2)));

export function Stepper({ label, value, unit = "", step = 1, min = 0, max = 999, onChange }: { label: string; value: number; unit?: string; step?: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const hold = useHoldRepeat((d) => onChange(clampStep(value + d * step, min, max)));
  return (
    <div className={css.stepper} role="group" aria-label={label}>
      <IconButton icon="minus" label={`Less: ${label}`} {...hold(-1)} />
      <output>{value}{unit}</output>
      <IconButton icon="plus" label={`More: ${label}`} {...hold(1)} />
    </div>
  );
}

/** A ⋯ button with a small list of less common actions. */
export function Menu({ items, label = "More" }: { items: { label: string; onClick: () => void; danger?: boolean }[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className={css.menuWrap} ref={ref}>
      <IconButton icon="more" label={label} aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && <div className={css.menu}>{items.map((i) => <button key={i.label} type="button" className={i.danger ? css.danger : undefined} onClick={() => { setOpen(false); i.onClick(); }}>{i.label}</button>)}</div>}
    </div>
  );
}
