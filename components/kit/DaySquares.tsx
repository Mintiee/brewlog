"use client";
import { useCoffeeTones } from "@/lib/store/AppContext";
import type { Coffee } from "@/lib/types";
import css from "./kit.module.css";

type Noted = Pick<Coffee, "notes">;
export interface DaySquare {
  /** Local midnight, or any time that day. */
  at: number;
  /** One entry per cup. */
  coffees: Noted[];
  label?: string;
  onClick?: () => void;
}

const isMonday = (at: number) => new Date(at).getDay() === 1;

/** Two weeks to a row, oldest first: a solid square a day, divided when the day had more
 *  than one cup, with a gap between weeks. The same on the Shelf and in the Journal. */
export function DaySquares({ days }: { days: DaySquare[] }) {
  const tones = useCoffeeTones();
  const rows = Array.from({ length: Math.ceil(days.length / 14) }, (_, i) => days.slice(i * 14, i * 14 + 14));
  return (
    <span className={css.days}>
      {rows.map((row) => (
        <span key={row[0].at} className={css.fortnight}>
          {row.map((d, i) => (
            <span
              key={d.at} className={css.daySquare}
              data-week={i > 0 && isMonday(d.at) ? "" : undefined}
              data-cups={d.coffees.length > 3 ? "many" : d.coffees.length || undefined}
            >
              {d.coffees.map((c, j) => <i key={j} style={{ "--c": tones(c.notes).base } as React.CSSProperties} />)}
              {/* Laid over the square, never the square itself: iPhones left the colours out
                  when the button was the grid. */}
              {d.onClick && <button type="button" aria-label={d.label} onClick={d.onClick} />}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
