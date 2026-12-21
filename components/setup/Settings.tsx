"use client";
import { useCallback, useMemo, useState } from "react";
import { Page, Row, Section, Icon } from "@/components/kit";
import { getNav } from "@/lib/nav/useNav";
import { OpenItem } from "./Item";
import { Gear } from "./Gear";
import { Freshness } from "./Freshness";
import { Household } from "./Household";
import { Connections } from "./Connections";
import css from "./setup.module.css";

/** How is my kit set up? Five lists; each row opens its editor in place. */
export function Settings() {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpen((was) => (was === id ? null : id)), []);
  const value = useMemo(() => ({ open, toggle }), [open, toggle]);
  return (
    <OpenItem.Provider value={value}>
      <Page>
        <h1 className={css.title}>Settings</h1>
        <Gear />
        <Freshness />
        <Household />
        <Connections />
        <Section title="Data">
          <Row title="Import coffees" sub="From Bean Conqueror, a CSV file or a list" end={<Icon name="chev" size={16} />} onClick={() => getNav().open({ kind: "import" })} />
        </Section>
      </Page>
    </OpenItem.Provider>
  );
}
