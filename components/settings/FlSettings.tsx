"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { SSection, SText } from "./controls";
import { setFlStatus, useFlStatus, type FlStatus } from "@/lib/fl/useFlLink";
import { useApp } from "@/lib/store/AppContext";

interface Journal { id: string; name: string; emoji: string | null }

/**
 * Settings → FL: link your FL journal so a coffee you rate can be posted to it.
 * The key comes from FL → Settings → Reflect → brewlog, and is kept on the
 * server (app/api/fl); this screen only ever sees whether it's set.
 */
export function FlSettings() {
  const { authed } = useApp();
  const status = useFlStatus(authed);
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [journals, setJournals] = useState<Journal[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Linked already: fetch the journal list for the picker.
  useEffect(() => {
    if (!status?.linked || journals) return;
    let alive = true;
    void fetch("/api/fl/journals").then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!alive) return;
      if (r.ok) setJournals(data.journals ?? []);
      else setMsg(data.error ?? "Couldn't load your FL journals");
    });
    return () => { alive = false; };
  }, [status?.linked, journals]);

  async function send(method: string, body?: unknown): Promise<(FlStatus & { journals?: Journal[] }) | null> {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/fl", {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(data.error ?? `Failed (${res.status})`); return null; }
      setFlStatus({ linked: data.linked, baseUrl: data.baseUrl, journalId: data.journalId, journalName: data.journalName });
      return data;
    } catch {
      setMsg("Couldn't reach brewlog's server");
      return null;
    } finally {
      setBusy(false);
    }
  }

  if (!authed) return null;

  return (
    <SSection label="FL journal">
      <div className="card" style={{ padding: "12px 16px" }}>
        {!status ? (
          <div style={{ fontSize: 13.5, color: "var(--ink-faint)" }}>Checking…</div>
        ) : status.linked ? (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontSize: 14.5, fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                Linked ✓ <span className="mono" style={{ fontSize: 12, color: "var(--ink-faint)" }}>{status.baseUrl?.replace(/^https?:\/\//, "")}</span>
              </span>
              <button className="btn btn-ghost" disabled={busy} style={{ fontSize: 13, padding: "6px 14px", height: "auto", width: "auto" }}
                onClick={async () => { if (await send("DELETE")) setJournals(null); }}>
                Unlink
              </button>
            </div>
            <div className="label" style={{ marginTop: 14, marginBottom: 8 }}>Post ratings to</div>
            {!journals ? (
              <div style={{ fontSize: 13.5, color: "var(--ink-faint)" }}>Loading journals…</div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {journals.map((j) => {
                  const on = j.id === status.journalId;
                  return (
                    <button key={j.id} disabled={busy} onClick={() => void send("PATCH", { journalId: j.id })} style={{
                      padding: "7px 12px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600,
                      fontFamily: "var(--font-ui)",
                      background: on ? "var(--ink)" : "var(--surface-2)", color: on ? "var(--bg)" : "var(--ink-dim)",
                      border: `1px solid ${on ? "var(--ink)" : "var(--line)"}`,
                    }}>
                      {j.emoji ? `${j.emoji} ` : ""}{j.name}
                    </button>
                  );
                })}
                {journals.length === 0 && <div style={{ fontSize: 13.5, color: "var(--ink-faint)" }}>No journals in FL yet.</div>}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <SText value={baseUrl} onChange={setBaseUrl} placeholder="https://your-fl.example" />
            <SText value={token} onChange={setToken} placeholder="brewlog key from FL" type="password" mono />
            <button className="btn btn-accent" disabled={!baseUrl.trim() || !token.trim() || busy}
              onClick={async () => {
                const out = await send("PUT", { baseUrl, token });
                if (out) { setToken(""); setJournals(out.journals ?? []); }
              }}>
              <Icon name="key" size={18} stroke={1.7} /> {busy ? "Checking…" : "Link FL"}
            </button>
          </div>
        )}
        {msg && <div style={{ fontSize: 12.5, color: "var(--bad, #b65f4f)", marginTop: 9, lineHeight: 1.45 }}>{msg}</div>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--ink-faint)", marginTop: 8, lineHeight: 1.5 }}>
        When you rate a coffee yourself, brewlog can post it to this journal. Get a key in FL → Settings → Reflect → brewlog. Just for you, not your household.
      </div>
    </SSection>
  );
}
