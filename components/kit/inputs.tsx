"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { IconButton, useHoldRepeat } from "./controls";
import css from "./kit.module.css";

const STAR = "M12 2.9l2.75 5.75 6.3.8-4.62 4.35 1.18 6.25L12 17l-5.61 3.05 1.18-6.25L2.95 9.45l6.3-.8Z";
const arrow = (e: React.KeyboardEvent) => ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 })[e.key] ?? 0;
const fraction = (e: React.PointerEvent) => {
  const r = e.currentTarget.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
};

/** Tap or slide, in half steps. Tapping the current score again clears it. 0 = no score. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const start = useRef<{ was: number; moved: boolean } | null>(null);
  const at = (e: React.PointerEvent) => Math.max(0.5, Math.ceil(fraction(e) * 10) / 2);
  return (
    <div
      className={css.stars} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={value}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { was: value, moved: false }; const v = at(e); if (v !== value) { start.current.moved = true; onChange(v); } }}
      onPointerMove={(e) => { if (!start.current) return; const v = at(e); if (v !== value) { start.current.moved = true; onChange(v); } }}
      onPointerUp={() => { const s = start.current; start.current = null; if (s && !s.moved && s.was) onChange(0); }}
      onPointerCancel={() => { start.current = null; }}
      onKeyDown={(e) => { const d = arrow(e); if (d) { e.preventDefault(); onChange(Math.min(5, Math.max(0, value + d * 0.5))); } }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i}>
          <svg viewBox="2.5 2 19 18.5" aria-hidden="true"><path d={STAR} /></svg>
          <svg viewBox="2.5 2 19 18.5" aria-hidden="true" style={{ "--w": `${Math.min(1, Math.max(0, value - i)) * 100}%` } as React.CSSProperties}><path d={STAR} /></svg>
        </span>
      ))}
    </div>
  );
}

export interface TasteAxis { key: "acidity" | "sweetness" | "body" | "clarity"; label: string; low: string; high: string }
/** Stored 1 to 5. The words describe the cup; neither end is the good one. */
export const TASTE: TasteAxis[] = [
  { key: "acidity", label: "Acidity", low: "soft", high: "bright" },
  { key: "sweetness", label: "Sweetness", low: "dry", high: "sweet" },
  { key: "body", label: "Body", low: "light", high: "full" },
  { key: "clarity", label: "Clarity", low: "blended", high: "distinct" },
];

/** A place between two words. No marker until touched; tap the marker to clear. 0 = unset. */
export function TasteScale({ axis, value, onChange }: { axis: TasteAxis; value: number; onChange: (v: number) => void }) {
  const start = useRef<{ was: number; moved: boolean } | null>(null);
  const at = (e: React.PointerEvent) => Math.min(5, Math.floor(fraction(e) * 5) + 1);
  const words = ["not set", axis.low, `fairly ${axis.low}`, "in between", `fairly ${axis.high}`, axis.high];
  return (
    <div className={css.taste}>
      <p>{axis.label}</p>
      <div className={css.poles}>
        <span>{axis.low}</span>
        <div
          className={css.track} role="slider" tabIndex={0} aria-label={axis.label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={value} aria-valuetext={words[value]}
          onPointerDown={(e) => { start.current = { was: value, moved: false }; const v = at(e); if (v !== value) { start.current.moved = true; onChange(v); } }}
          onPointerMove={(e) => { if (!start.current) return; const v = at(e); if (v !== value) { start.current.moved = true; onChange(v); } }}
          onPointerUp={() => { const s = start.current; start.current = null; if (s && !s.moved && s.was) onChange(0); }}
          // The browser took the gesture for scrolling: put back what was there.
          onPointerCancel={() => { const s = start.current; start.current = null; if (s?.moved) onChange(s.was); }}
          onPointerLeave={() => { start.current = null; }}
          onKeyDown={(e) => { const d = arrow(e); if (d) { e.preventDefault(); onChange(value ? Math.min(5, Math.max(1, value + d)) : 3); } else if (e.key === "Backspace" || e.key === "Delete") onChange(0); }}
        >
          {[1, 2, 3, 4, 5].map((i) => <i key={i} style={{ left: `${(i - 0.5) * 20}%` }} />)}
          {value > 0 && <b style={{ left: `${(value - 0.5) * 20}%` }} />}
        </div>
        <span>{axis.high}</span>
      </div>
    </div>
  );
}

const STEP_PX = 12; // matches .lane in kit.module.css

/**
 * A ruler you drag under a fixed needle, with − and + for exact steps.
 *
 * Scroll events only change the value while a finger (or its momentum) is moving the
 * ruler. Positioning it from code also fires them, and a stored value can sit between
 * steps (15.03 g), so reacting to every scroll would quietly round it.
 */
export function Dial({ label, value, min, max, step, was, onChange }: { label: string; value: number; min: number; max: number; step: number; was?: number | null; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const user = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const n = Math.round((max - min) / step);
  const x = (v: number) => ((v - min) / step) * STEP_PX;
  const bound = (v: number) => Math.min(max, Math.max(min, +v.toFixed(2)));
  const hold = useHoldRepeat((d) => { user.current = false; onChange(bound(value + d * step)); });

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !user.current) el.scrollLeft = ((value - min) / step) * STEP_PX;
  }, [value, min, max, step]);
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current); }, []);

  const onScroll = () => {
    const el = ref.current;
    if (!el || !user.current) return;
    const v = bound(min + Math.min(n, Math.max(0, Math.round(el.scrollLeft / STEP_PX))) * step);
    if (v !== value) onChange(v);
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => { user.current = false; el.scrollTo({ left: x(v), behavior: "smooth" }); }, 140);
  };
  const grab = () => { user.current = true; };

  return (
    <div className={css.dial}>
      <IconButton icon="minus" label={`Less: ${label}`} {...hold(-1)} />
      <div className={css.rule}>
        <div
          ref={ref} className={css.scroll} onScroll={onScroll} onPointerDown={grab} onTouchStart={grab} onWheel={grab}
          role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
          onKeyDown={(e) => { const d = arrow(e); if (d) { e.preventDefault(); user.current = false; onChange(bound(value + d * step)); } }}
        >
          <div className={css.lane} style={{ width: (n + 1) * STEP_PX }}>{was != null && <i style={{ left: x(was) }} />}</div>
        </div>
      </div>
      <IconButton icon="plus" label={`More: ${label}`} {...hold(1)} />
    </div>
  );
}
