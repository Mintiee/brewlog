"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Section, Switch, TextInput } from "@/components/kit";
import { useAppActions, useAppSelector } from "@/lib/store/AppContext";
import { detectProvider } from "@/lib/llm/detect";
import { setFlStatus, useFlStatus } from "@/lib/fl/useFlLink";
import { disablePush, enablePush, fetchState, isSubscribed, permission, pushSupported, setNudgePref, type NudgeState } from "@/lib/notify/client";
import { Item } from "./Item";
import css from "./setup.module.css";

export function Connections() {
  const authed = useAppSelector((s) => s.authed);
  return (
    <Section title="Connections">
      <AiKey />
      {authed && <Fl />}
      <Reminders />
    </Section>
  );
}

const PROVIDERS: Record<string, string> = { openai: "OpenAI", anthropic: "Anthropic" };

function AiKey() {
  const on = useAppSelector((s) => s.llmEnabled);
  const provider = useAppSelector((s) => s.aiProvider);
  const { setAiKey, removeAiKey } = useAppActions();
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const name = provider ? PROVIDERS[provider] ?? provider : null;

  const save = async () => {
    const k = key.trim();
    if (!k) return;
    setSaving(true);
    setError("");
    try {
      await setAiKey(k);
      setKey("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save the key");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Item id="ai" title="AI key" value={on ? name ?? "Set" : "Not set"}>
      {on ? (
        <Button look="quiet" onClick={() => void removeAiKey()}>Remove key</Button>
      ) : (
        <form className={css.stack} onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <TextInput type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste your API key" aria-label="API key" />
          <p className={css.hint}>{key.trim() ? `Looks like ${PROVIDERS[detectProvider(key)]}.` : "The provider is detected from the key."}</p>
          <Button type="submit" disabled={!key.trim() || saving}>{saving ? "Saving…" : "Save key"}</Button>
        </form>
      )}
      {error && <p className={css.error} role="alert">{error}</p>}
      <p className={css.hint}>Powers bag and link scanning, the taste insight and note sorting. Stored encrypted and shared across your household.</p>
    </Item>
  );
}

/** Link FL so every coffee you rate is posted to your coffee journal there. FL's
 *  address is fixed on the server (lib/fl/client) and the key stays there. */
function Fl() {
  const status = useFlStatus(true);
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
      setMsg("Couldn’t reach brewlog’s server");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Item id="fl" title="FL" value={!status ? "Checking…" : status.linked ? "Linked" : "Not linked"}>
      {status?.linked && (
        <>
          <p className={css.hint}>Posts to ☕ {status.journalName ?? "coffee"}</p>
          <Button look="quiet" disabled={busy} onClick={() => void send("DELETE")}>Unlink</Button>
        </>
      )}
      {status && !status.linked && (
        <form className={css.stack} onSubmit={(e) => { e.preventDefault(); if (token.trim()) void send("PUT", { token }); }}>
          <TextInput type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste the brewlog key from FL" aria-label="FL key" />
          <Button type="submit" disabled={!token.trim() || busy}>{busy ? "Linking…" : "Link FL"}</Button>
        </form>
      )}
      {msg && <p className={css.error} role="alert">{msg}</p>}
      <p className={css.hint}>Every coffee you rate yourself is posted to your coffee journal in FL. Get the key in FL → Settings → Reflect → brewlog.</p>
    </Item>
  );
}

/** Is this an installed PWA? iOS only allows Web Push from the home-screen app. */
function installed(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Two push nudges, both about the record rather than about brewing. The learned
 * times are read only: the app doesn't take instructions about when to have coffee.
 */
function Reminders() {
  const [state, setState] = useState<NudgeState | null>(null);
  // Settings only mounts on the client, so the live permission can be read at once.
  const [perm, setPerm] = useState(permission);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const supported = pushSupported();

  useEffect(() => { void fetchState().then(setState); void isSubscribed().then(setOn); }, []);

  const toggle = useCallback((want: boolean) => {
    if (busy) return;
    setBusy(true);
    if (!want) {
      void disablePush().then(async () => { setOn(await isSubscribed()); setBusy(false); });
      return;
    }
    // Must stay inside the tap: iOS rejects a permission prompt that isn't.
    const key = state?.vapidPublicKey;
    if (!key) { setBusy(false); return; }
    void enablePush(key).then(async (r) => {
      setPerm(permission());
      setOn(await isSubscribed());
      if (r === "granted") setState(await fetchState());
      setBusy(false);
    });
  }, [busy, state?.vapidPublicKey]);

  const flip = (patch: { logNudge?: boolean; rateNudge?: boolean }) => {
    setState((s) => (s ? { ...s, ...patch } : s));
    void setNudgePref(patch);
  };

  const value = !supported ? "Unavailable" : on ? "On" : perm === "denied" ? "Blocked" : "Off";

  return (
    <Item id="reminders" title="Reminders" value={value}>
      {!supported ? (
        <p className={css.hint}>{installed() ? "This browser can’t show notifications." : "Add brewlog to your Home Screen to get reminders. iOS only allows notifications from an installed app."}</p>
      ) : (
        <>
          <div className={css.line}><span>Send me reminders</span><Switch on={on} onChange={toggle} label="Send me reminders" /></div>
          {perm === "denied" && <p className={css.hint}>Notifications are blocked for brewlog. Turn them back on in your browser or system settings.</p>}
          {!state?.vapidPublicKey && perm !== "denied" && <p className={css.hint}>Push isn’t configured on the server yet.</p>}
          {on && state && (
            <>
              <div className={css.line}><span>Rate a brew afterwards</span><Switch on={state.rateNudge} onChange={(v) => flip({ rateNudge: v })} label="Rate a brew afterwards" /></div>
              <p className={css.hint}>About 25 minutes after you log a cup, if it’s still unrated.</p>
              <div className={css.line}><span>Ask if a coffee needs logging</span><Switch on={state.logNudge} onChange={(v) => flip({ logNudge: v })} label="Ask if a coffee needs logging" /></div>
              <p className={css.hint}>
                {state.morning || state.arvo
                  ? `Around ${[state.morning, state.arvo].filter(Boolean).join(" and ")}, learned from when you brew, and only if nothing’s logged by then.`
                  : "Not enough of a pattern yet. This stays quiet until your brewing has a regular time."}
              </p>
            </>
          )}
        </>
      )}
    </Item>
  );
}
