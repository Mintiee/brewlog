"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { AppProvider, useApp, type AppData } from "@/lib/store/AppContext";
import { Splash } from "@/components/ui/Splash";
import { Icon, Layer } from "@/components/kit";
import { getNav, useNavEntries } from "@/lib/nav/useNav";
import type { Overlay } from "@/lib/nav/stack";
import { Shelf } from "@/components/bags/Shelf";
import { Journal } from "@/components/journal/Journal";
import { BrewSheet } from "@/components/cup/BrewSheet";
import { CupSheet } from "@/components/cup/CupSheet";
import { CupBar } from "./CupBar";
import { loadOpen, saveOpen } from "@/lib/brew/drafts";
import { goTab, useTab } from "./tabs";
import { useNudges } from "./useNudges";
import css from "./app.module.css";

// Opened deliberately and warmed on idle, so they stay out of the first download.
const loadBag = () => import("@/components/bags/Bag");
const loadBagForm = () => import("@/components/bags/BagForm");
const loadImport = () => import("@/components/import/ImportSheet");
const loadStats = () => import("@/components/journal/Stats");
const loadSettings = () => import("@/components/setup/Settings");
const Bag = dynamic(() => loadBag().then((m) => m.Bag), { ssr: false });
const BagForm = dynamic(() => loadBagForm().then((m) => m.BagForm), { ssr: false });
const ImportSheet = dynamic(() => loadImport().then((m) => m.ImportSheet), { ssr: false });
const Settings = dynamic(() => loadSettings().then((m) => m.Settings), { ssr: false });

const LABEL: Record<Overlay["kind"], string> = { bag: "Bag", "bag-form": "Bag details", brew: "Brew", cup: "Cup", settings: "Settings", import: "Import coffees" };

function Screen({ o }: { o: Overlay }) {
  switch (o.kind) {
    case "bag": return <Bag coffeeId={o.coffeeId} />;
    case "bag-form": return <BagForm coffeeId={o.coffeeId} />;
    case "brew": return <BrewSheet coffeeId={o.coffeeId} editBrewId={o.editBrewId} />;
    case "cup": return <CupSheet brewId={o.brewId} />;
    case "settings": return <Settings />;
    case "import": return <ImportSheet open onClose={() => getNav().close()} />;
  }
}

/** Put the brew or cup sheet back after iOS evicted the app. Once per page load. */
let restored = false;
const restorable = (o: Overlay) => o.kind === "cup" || (o.kind === "brew" && !o.editBrewId);

/** Anti-flash floor: data is usually seeded, and a splash gone in one frame reads as a flicker. */
const SPLASH_FLOOR_MS = 300;
const subscribeNever = () => () => {};

function Shell() {
  const { ready, brews, refresh } = useApp();
  const entries = useNavEntries();
  const tab = useTab();
  // The screens render relative dates, so they mount on the client only (see AppShell's history).
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [floor, setFloor] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFloor(true), SPLASH_FLOOR_MS); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const t = setTimeout(() => { void loadBag(); void loadBagForm(); void loadSettings(); void loadStats(); }, 1500);
    return () => clearTimeout(t);
  }, []);

  // A "rate that brew?" tap can name a cup that hasn't arrived yet: the data may be
  // hours old. Refresh, and open it when it lands.
  const [wanted, setWanted] = useState<string | null>(null);
  const onNudge = useCallback((url: string) => {
    const q = new URLSearchParams(url.includes("?") ? url.slice(url.indexOf("?")) : "");
    const rate = q.get("rate");
    if (!rate && !q.get("log")) return;
    void refresh();
    getNav().closeAll();
    goTab("shelf");
    if (rate) setWanted(rate); else getNav().open({ kind: "brew" });
  }, [refresh]);
  useNudges(onNudge);

  // After useNudges: it cleans the launch address, which must happen before this adds a
  // history entry on top of it.
  useEffect(() => {
    if (!ready) return;
    if (!restored) {
      restored = true;
      const o = loadOpen();
      const stillThere = o?.kind !== "cup" || brews.some((b) => b.id === o.brewId && b.pending);
      if (o && stillThere && !getNav().get().length) { getNav().open(o); return; }
    }
    saveOpen(entries.findLast((e) => !e.leaving && restorable(e.overlay))?.overlay ?? null);
  }, [ready, entries, brews]);

  const arrived = wanted ? brews.find((b) => b.id === wanted) : undefined;
  useEffect(() => {
    if (!arrived) return;
    if (arrived.pending) getNav().open({ kind: "cup", brewId: arrived.id });
    setWanted(null); // eslint-disable-line react-hooks/set-state-in-effect -- the request is consumed exactly once
  }, [arrived]);

  if (!ready || !mounted || !floor) return <Splash />;

  const live = entries.filter((e) => !e.leaving);
  const top = live.at(-1)?.key;
  return (
    <div className={css.root}>
      <div className={css.base} inert={live.length > 0}>
        <main className={css.view} hidden={tab !== "shelf"}><Shelf /></main>
        <main className={css.view} hidden={tab !== "journal"}><Journal /></main>
        <nav className={css.nav}>
          <CupBar show={live.length ? "cup" : "all"} />
          <div className={css.tabs}>
            <button type="button" aria-current={tab === "shelf" ? "page" : undefined} onClick={() => goTab("shelf")}><Icon name="shelf" />Shelf</button>
            <button type="button" className={css.go} onClick={() => getNav().open({ kind: "brew" })}><Icon name="brew" />Brew</button>
            <button type="button" aria-current={tab === "journal" ? "page" : undefined} onClick={() => goTab("journal")}><Icon name="log" />Journal</button>
          </div>
        </nav>
      </div>
      {entries.map((e) => <Layer key={e.key} leaving={e.leaving} top={e.key === top} label={LABEL[e.overlay.kind]}><Screen o={e.overlay} /></Layer>)}
      {live.length > 0 && <div className={css.over}><CupBar show="messages" /></div>}
      {/* iOS ignores the manifest's portrait orientation (see .rotate-lock in globals). */}
      <div className="rotate-lock" aria-hidden="true"><span className="rotate-lock-glyph">⟲</span><div className="rotate-lock-title">Rotate to portrait</div></div>
    </div>
  );
}

export function App({ initialData }: { initialData?: AppData }) {
  return <AppProvider initialData={initialData}><Shell /></AppProvider>;
}
