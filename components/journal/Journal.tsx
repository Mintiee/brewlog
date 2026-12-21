"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Button, Empty, Segmented } from "@/components/kit";
import { getNav } from "@/lib/nav/useNav";
import { useAppSelector } from "@/lib/store/AppContext";
import { Cups } from "./Cups";
import css from "./journal.module.css";

// Behind the toggle, so it stays out of the first download.
const Stats = dynamic(() => import("./Stats").then((m) => m.Stats), { ssr: false });

type View = "cups" | "stats";

export function Journal() {
  const none = useAppSelector((s) => s.brews.length === 0);
  const [view, setView] = useState<View>("cups");
  return (
    <>
      <header className={css.header}><h1>Journal</h1></header>
      {none ? (
        <Empty title="No cups yet" body="Each cup you brew is kept here, with its score and your notes.">
          <Button onClick={() => getNav().open({ kind: "brew" })}>Brew a cup</Button>
        </Empty>
      ) : (
        <>
          <Segmented raised label="View" value={view} onChange={setView} options={[{ value: "cups", label: "Cups" }, { value: "stats", label: "Stats" }]} />
          {view === "cups" ? <Cups /> : <Stats />}
        </>
      )}
    </>
  );
}
