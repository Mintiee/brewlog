"use client";
import { initials } from "@/lib/domain";
import { OUTLINES } from "@/lib/domain/outlines";
import { useCoffeeTones } from "@/lib/store/AppContext";
import type { Coffee } from "@/lib/types";
import css from "./kit.module.css";

/** The coffee's colours as CSS variables, for anything drawn in them (--c ground, --k mark). */
export const useToneStyle = () => {
  const tones = useCoffeeTones();
  return (c: Pick<Coffee, "notes">) => { const t = tones(c.notes); return { "--c": t.base, "--k": t.mark } as React.CSSProperties; };
};

/** How a coffee looks everywhere: first note as the ground, origin shape in the second. */
export function Tile({ coffee, big }: { coffee: Pick<Coffee, "notes" | "cc" | "roaster">; big?: boolean }) {
  const tone = useToneStyle()(coffee);
  const known = coffee.cc && OUTLINES.has(coffee.cc);
  return (
    <span className={`${css.tile} ${big ? css.big : ""}`} aria-hidden="true" style={known ? { ...tone, "--map": `url(/maps/${coffee.cc}.svg)` } as React.CSSProperties : tone}>
      {known ? <span className={css.shape} /> : initials(coffee.roaster)}
    </span>
  );
}
