"use client";
import { useRef, useState } from "react";
import { Icon } from "@/components/kit";
import { downscaleImage } from "@/lib/image/downscale";
import css from "./bags.module.css";

const ACCEPT = ["image/png", "image/jpeg", "image/webp", "image/avif"];

/** Picking (or dropping) a photo of the bag is the scan: nothing to confirm in between. */
export function PhotoPicker({ onPhoto, preview }: { onPhoto: (dataUrl: string) => void; preview?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ingest(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!ACCEPT.includes(file.type)) { setError("Use a PNG, JPEG, WebP or AVIF image."); return; }
    setBusy(true);
    try {
      // Downscaled first: a phone photo is several megabytes before base64 inflates it.
      onPhoto((await downscaleImage(file)).dataUrl);
    } catch {
      setError("Couldn’t read that image. Try another photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={`${css.photo} ${over ? css.over : ""}`}
        onClick={() => input.current?.click()}
        onDragEnter={(e) => { e.preventDefault(); setOver(true); }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void ingest(e.dataTransfer.files[0]); }}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local data URL
          <img src={preview} alt="The bag you photographed" />
        ) : (
          <>
            <Icon name="camera" />
            <b>{busy ? "Preparing…" : "Photograph the bag"}</b>
            <span>or choose a picture</span>
          </>
        )}
      </button>
      {error && <p className={`${css.note} ${css.bad}`} role="alert">{error}</p>}
      <input ref={input} type="file" accept={ACCEPT.join(",")} hidden onChange={(e) => { void ingest(e.target.files?.[0]); e.target.value = ""; }} />
    </>
  );
}
