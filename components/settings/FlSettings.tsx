"use client";
import { useState } from "react";
import { Icon } from "@/components/ui";
import { SSection, SText } from "./controls";
import { setFlStatus, useFlStatus } from "@/lib/fl/useFlLink";
import { useApp } from "@/lib/store/AppContext";

/**
 * Settings → FL: link your FL so every coffee you rate is posted to your
 * "coffee" journal there. FL's address is fixed on the server (lib/fl/client);
 * the key comes from FL → Settings → Reflect → brewlog and stays on the server.
 */
export function FlSettings() {
  const { authed } = useApp();
  const status = useFlStatus(authed);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send(method: "PUT" | "DELETE", body?: unknown) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/fl", {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(data.error ?? `Failed (${res.status})`); return; }
      setFlStatus({ linked: data.linked, journalId: data.journalId, journalName: data.journalName });
      setToken("");
    } catch {
      setMsg("Couldn't reach brewlog's server");
    } finally {
      setBusy(false);
    }
  }

  if (!authed) return null;

  return (
    <SSection label="FL">
      <div className="card" style={{ padding: "12px 16px" }}>
        {!status ? (
          <div style={{ fontSize: 13.5, color: "var(--ink-faint)" }}>Checking…</div>
        ) : status.linked ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 14.5, fontWeight: 500 }}>
              Linked ✓ <span style={{ color: "var(--ink-faint)", fontWeight: 400 }}>· posts to ☕ {status.journalName ?? "coffee"}</span>
            </span>
            <button className="btn btn-ghost" disabled={busy} onClick={() => void send("DELETE")}
              style={{ fontSize: 13, padding: "6px 14px", height: "auto", width: "auto" }}>
              Unlink
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <SText value={token} onChange={setToken} placeholder="Paste the brewlog key from FL" type="password" mono />
            <button className="btn btn-accent" disabled={!token.trim() || busy} onClick={() => void send("PUT", { token })}>
              <Icon name="key" size={18} stroke={1.7} /> {busy ? "Linking…" : "Link FL"}
            </button>
          </div>
        )}
        {msg && <div style={{ fontSize: 12.5, color: "var(--bad, #b65f4f)", marginTop: 9, lineHeight: 1.45 }}>{msg}</div>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--ink-faint)", marginTop: 8, lineHeight: 1.5 }}>
        Every coffee you rate yourself is posted to your coffee journal in FL. Get the key in FL → Settings → Reflect → brewlog.
      </div>
    </SSection>
  );
}
