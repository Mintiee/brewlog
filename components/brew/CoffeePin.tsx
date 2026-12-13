"use client";
import type { Coffee, Brew } from "@/lib/types";
import { coffeeStatus } from "@/lib/domain";
import { useCoffeeColor } from "@/lib/store/AppContext";
import { Icon, FreshDot, OriginTile, CoffeeName } from "@/components/ui";

interface CoffeePinProps {
  coffee: Coffee;
  brews: Brew[];
  /** Open this bag (its detail on the Shelf). */
  onOpen?: () => void;
}

export function CoffeePin({ coffee, brews, onOpen }: CoffeePinProps) {
  const colorOf = useCoffeeColor();
  const st = coffeeStatus(coffee, brews);
  return (
    <button onClick={onOpen} disabled={!onOpen} aria-label={`Open ${coffee.name} on the shelf`} style={{
      width: "100%", display: "flex", alignItems: "center", gap: 13,
      background: "var(--surface)", border: "1px solid var(--line)",
      borderRadius: 16, padding: "12px 14px", cursor: "pointer", textAlign: "left",
    }}>
      <OriginTile code={coffee.cc} roaster={coffee.roaster} color={colorOf(coffee.notes)} size={30} radius={9} process={coffee.process} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="label" style={{ color: "var(--ink-faint)" }}>{coffee.roaster}</div>
        <CoffeeName coffee={coffee} style={{ fontSize: 15.5 }} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--ink-faint)" }}>
        <FreshDot state={st.state} />
        {onOpen && <Icon name="chev" size={16} stroke={1.8} />}
      </div>
    </button>
  );
}
