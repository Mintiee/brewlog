"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { say } from "@/components/app/notice";
import { Button, Page, TextInput, Tile } from "@/components/kit";
import { gramsUsed, originCode, remainingGrams } from "@/lib/domain";
import { toCoffee } from "@/lib/import/materialize";
import { getNav } from "@/lib/nav/useNav";
import {
  applyEdit, blankFields, editFields, guessProducer, isUntouched, missingFields, scannedFields, splitNotes, toImported,
  type BagFields, type EditFields, type Source,
} from "@/lib/shelf/form";
import { useApp } from "@/lib/store/AppContext";
import type { Coffee } from "@/lib/types";
import { BagFieldList } from "./BagFieldList";
import { PhotoPicker } from "./PhotoPicker";
import css from "./bags.module.css";

const ImportSheet = dynamic(() => import("@/components/import/ImportSheet").then((m) => m.ImportSheet), { ssr: false });

export function BagForm({ coffeeId }: { coffeeId?: string }) {
  const { coffees } = useApp();
  const coffee = coffees.find((c) => c.id === coffeeId);
  const gone = !!coffeeId && !coffee;
  useEffect(() => { if (gone) getNav().close(); }, [gone]);
  if (gone) return null;
  return coffee ? <EditBag coffee={coffee} /> : <AddBag />;
}

function EditBag({ coffee }: { coffee: Coffee }) {
  const { coffees, brews, updateCoffee } = useApp();
  const [fields, setFields] = useState<EditFields>(() => editFields(coffee, +remainingGrams(coffee, brews).toFixed(2)));

  function save() {
    void updateCoffee(applyEdit(coffee, fields, coffees, gramsUsed(coffee.id, brews)));
    getNav().close();
  }

  return (
    <Page>
      <h1 className={css.title}>Edit bag</h1>
      <BagFieldList
        fields={fields}
        set={(patch) => setFields((f) => ({ ...f, ...patch }))}
        coffees={coffees}
        missing={[]}
        producerHint={guessProducer(coffee, fields) ?? ""}
        gramsLabel="Left now"
        gramsStep={2.5}
      />
      <Button className={css.save} onClick={save}>Save</Button>
    </Page>
  );
}

// An entry in progress survives the page closing (backgrounding mid-scan, a stray
// swipe). Bump the key when BagFields changes shape.
const DRAFT_KEY = "addcoffee:draft:v2";
const DRAFT_DEBOUNCE_MS = 300;
/** The server gives the page fetch 8s and then asks the model, so well past that. */
const SCAN_TIMEOUT_MS = 60_000;

interface Draft { form: BagFields; source: Source }

// Storage is best effort: private mode and the like.
function loadDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch { return null; }
}
function storeDraft(d: Draft | null) {
  try {
    if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {}
}

type Phase = "start" | "scanning" | "form";

function AddBag() {
  const { coffees, llmEnabled, addCoffee } = useApp();
  const [restored] = useState(loadDraft);
  const [phase, setPhase] = useState<Phase>(restored || !llmEnabled ? "form" : "start");
  const [fields, setFields] = useState<BagFields>(() => restored?.form ?? blankFields());
  const [source, setSource] = useState<Source>(restored?.source ?? "manual");
  const [fromDraft, setFromDraft] = useState(!!restored);
  const [url, setUrl] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  // A new form each time it starts over, so opened rows close again.
  const [round, setRound] = useState(0);
  const saved = useRef(false);

  // Debounced: a synchronous storage write per keystroke blocks typing. The
  // cleanup flushes, so nothing is lost by waiting.
  useEffect(() => {
    if (phase !== "form" || isUntouched(fields)) return;
    const flush = () => { if (!saved.current) storeDraft({ form: fields, source }); };
    const t = setTimeout(flush, DRAFT_DEBOUNCE_MS);
    return () => { clearTimeout(t); flush(); };
  }, [phase, fields, source]);

  const show = (next: BagFields, from: Source) => {
    setFields(next);
    setSource(from);
    setRound((n) => n + 1);
    setPhase("form");
  };

  function startOver() {
    saved.current = true; // don't let the cleanup write it back
    storeDraft(null);
    setFromDraft(false);
    setError("");
    setPhoto(undefined);
    setFields(blankFields());
    setSource("manual");
    setPhase(llmEnabled ? "start" : "form");
    setRound((n) => n + 1);
    setTimeout(() => { saved.current = false; });
  }

  // The photo is passed in rather than read from state: the scan starts in the same
  // tick as setPhoto, and state would still be empty.
  async function scan(from: "photo" | "url", image?: string) {
    setSource(from);
    setError("");
    setPhase("scanning");
    let data: unknown = null;
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(from === "url" ? { url: url.trim() } : { image }),
        signal: AbortSignal.timeout(SCAN_TIMEOUT_MS),
      });
      if (res.ok) data = await res.json();
    } catch {
      data = null;
    }
    const read = scannedFields(data, from === "url");
    if (read) return show(read, from);
    // Fall through to typing it in, and say so. Nothing was read, so it is "manual".
    setError(from === "url" ? "Couldn’t read that link. Fill it in below." : "Couldn’t read that bag. Fill it in below.");
    show(blankFields(), "manual");
  }

  function add() {
    const coffee = toCoffee(toImported(fields), coffees);
    saved.current = true;
    storeDraft(null);
    void addCoffee(coffee);
    getNav().close();
    say({ title: "On the shelf", sub: coffee.name, coffee, onOpen: () => getNav().open({ kind: "bag", coffeeId: coffee.id }) });
  }

  const missing = missingFields(fields);
  const scanned = source !== "manual";
  const from = source === "url" ? "the link" : "the bag";
  const importButton = <Button look="plain" onClick={() => setImporting(true)}>Import a file</Button>;

  return (
    <Page>
      <h1 className={css.title}>{phase === "form" && scanned ? "Check the details" : "Add a coffee"}</h1>

      {phase === "start" && (
        <>
          <PhotoPicker preview={photo} onPhoto={(dataUrl) => { setPhoto(dataUrl); void scan("photo", dataUrl); }} />
          <form className={css.link} onSubmit={(e) => { e.preventDefault(); if (url.trim()) void scan("url"); }}>
            <TextInput inputMode="url" placeholder="Or paste a link" aria-label="Link to the coffee" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button look="quiet" type="submit" disabled={!url.trim()}>Read</Button>
          </form>
          <p className={css.note}>A link rarely has the roast date, so you’ll add that.</p>
          <div className={css.stack}>
            <Button look="quiet" onClick={() => show(blankFields(), "manual")}>Type it in</Button>
            {importButton}
          </div>
        </>
      )}

      {phase === "scanning" && (
        <div className={css.scanning} role="status">
          <p>{source === "url" ? "Reading the page…" : "Reading the bag…"}</p>
          <div />
        </div>
      )}

      {phase === "form" && (
        <>
          {error && (
            <div className={css.banner} role="alert">
              <span>{error}</span>
              <button type="button" className={css.action} onClick={startOver}>Try again</button>
            </div>
          )}
          {fromDraft && (
            <div className={css.banner}>
              <span>Restored your unsaved draft</span>
              <button type="button" className={css.action} onClick={startOver}>Clear</button>
            </div>
          )}
          {!llmEnabled && <p className={css.note}>Add an AI key in Settings to scan bags and links.</p>}
          {scanned && (
            <div className={css.preview}>
              <Tile big coffee={{ notes: splitNotes(fields.notes), cc: originCode(fields.origin), roaster: fields.roaster }} />
              <span className={css.cardText}>
                <b>{fields.name || "Unnamed coffee"}</b>
                <small>{[fields.roaster, fields.origin, fields.process].filter(Boolean).join(" · ")}</small>
              </span>
            </div>
          )}
          {scanned && <p className={css.note}>Read from {from}. Tap anything that’s wrong.</p>}
          <BagFieldList
            key={round}
            fields={fields}
            set={(patch) => setFields((f) => ({ ...f, ...patch }))}
            coffees={coffees}
            missing={scanned || fields.needsRoastDate ? missing : []}
            compact={scanned}
            dateHint={`Not on ${from}. Set your roast date.`}
            gramsLabel="Bag size"
            gramsStep={25}
          />
          <Button className={css.save} disabled={missing.length > 0} onClick={add}>
            {missing.length ? `${missing.length} to fill in` : "Add to shelf"}
          </Button>
          {!scanned && <div className={css.stack}>{importButton}</div>}
        </>
      )}

      {importing && <ImportSheet open={importing} onClose={() => setImporting(false)} />}
    </Page>
  );
}
