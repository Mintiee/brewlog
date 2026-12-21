"use client";
import { useCallback, useMemo, useState } from "react";
import { Page, Row, Section, Icon } from "@/components/kit";
import { ImportSheet } from "@/components/import/ImportSheet";
import { OpenItem } from "./Item";
import { Gear } from "./Gear";
import { Freshness } from "./Freshness";
import { Household } from "./Household";
import { Connections } from "./Connections";
import { NoticeBar } from "./NoticeBar";
import css from "./setup.module.css";

/** How is my kit set up? Five lists; each row opens its editor in place. */
export function Settings() {
  const [open, setOpen] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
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
          <Row title="Import coffees" sub="From Bean Conqueror, a CSV file or a list" end={<Icon name="chev" size={16} />} onClick={() => setImporting(true)} />
        </Section>
      </Page>
      <NoticeBar />
      <ImportSheet open={importing} onClose={() => setImporting(false)} />
    </OpenItem.Provider>
  );
}
