"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getNav } from "@/lib/nav/useNav";
import { IconButton } from "./controls";
import css from "./overlay.module.css";

/** Drag further than this, or flick, and the sheet closes. */
const CLOSE_PX = 110;
const FLICK_PX_PER_MS = 0.6;

const close = () => getNav().close();

/** One layer of the stack. Handles the exit animation, focus and Escape. */
export function Layer({ leaving, top, label, children }: { leaving?: boolean; top: boolean; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => { if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    if (!top) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [top]);
  return (
    <div ref={ref} className={`${css.layer} ${leaving ? css.leaving : ""}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} inert={!top}>
      {children}
    </div>
  );
}

/** Height the on-screen keyboard covers, so a sheet's footer stays above it. */
function useKeyboardInset() {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener("resize", read);
    vv.addEventListener("scroll", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); };
  }, []);
  // Below this it is browser chrome moving, not a keyboard.
  return kb > 120 ? kb : 0;
}

interface SheetProps {
  /** Stays put while the body scrolls, and can be dragged down to close. */
  head?: ReactNode;
  /** Pinned under the body, within thumb reach. */
  foot?: ReactNode;
  style?: React.CSSProperties;
  children: ReactNode;
}

export function Sheet({ head, foot, style, children }: SheetProps) {
  const kb = useKeyboardInset();
  const [dy, setDy] = useState<number | null>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const hasFoot = !!foot;
  // Messages sit above the footer and the keyboard, so they need to know how tall those are.
  useEffect(() => {
    const root = document.documentElement;
    const set = () => root.style.setProperty("--lift", `${(footRef.current?.offsetHeight ?? 0) + kb}px`);
    set();
    const watch = new ResizeObserver(set);
    if (footRef.current) watch.observe(footRef.current);
    return () => { watch.disconnect(); root.style.removeProperty("--lift"); };
  }, [kb, hasFoot]);
  const drag = useRef<{ x: number; y: number; t: number; on: boolean } | null>(null);

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, on: false }; },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const mx = e.clientX - d.x, my = e.clientY - d.y;
      if (!d.on) {
        if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) { drag.current = null; return; } // a sideways swipe
        if (my < 8) return;
        d.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      setDy(Math.max(0, my));
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.on) return;
      const my = e.clientY - d.y;
      if (my > CLOSE_PX || my / Math.max(1, e.timeStamp - d.t) > FLICK_PX_PER_MS) close(); // --drag stays, so the exit starts here
      else setDy(null);
    },
    onPointerCancel: () => { drag.current = null; setDy(null); },
  };

  return (
    <>
      <div className={css.scrim} onClick={close} />
      <div
        className={`${css.sheet} ${dy != null ? css.dragging : ""}`}
        style={{ ...style, "--drag": `${dy ?? 0}px`, "--kb": `${kb}px` } as React.CSSProperties}
      >
        <div className={css.head} {...handlers}><div className={css.grip} />{head}</div>
        <div className={css.body}>{children}</div>
        {foot && <div ref={footRef} className={css.foot}>{foot}</div>}
      </div>
    </>
  );
}

/** A full page that slides in from the right, with a back button. */
export function Page({ actions, style, children }: { actions?: ReactNode; style?: React.CSSProperties; children: ReactNode }) {
  return (
    <div className={css.page} style={style}>
      <div className={css.bar}><IconButton icon="back" label="Back" onClick={close} /><div>{actions}</div></div>
      {children}
    </div>
  );
}
