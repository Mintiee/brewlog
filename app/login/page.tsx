"use client";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/browser";
import { Button, Icon } from "@/components/kit";
import css from "./login.module.css";

// No-auth test mode: pick who you are, no email/password. Auth returns later.
const PEOPLE = ["Min-Taec", "Kris"];
const REMEMBER_KEY = "brew_identity";

export default function LoginPage() {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [remembered, setRemembered] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is only readable after mount
    try { setRemembered(localStorage.getItem(REMEMBER_KEY)); } catch { /* ignore */ }
  }, []);

  async function enterAs(name: string) {
    setLoading(name); setError("");
    try {
      const sb = createClient();
      // Reuse an existing anonymous session if we have one; otherwise create it.
      const { data: { session } } = await sb.auth.getSession();
      if (!session) {
        const { error: signInErr } = await sb.auth.signInAnonymously();
        if (signInErr) throw signInErr;
      }
      // Join (or create + seed) the shared household under this name.
      const res = await fetch("/api/household", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error ?? "Could not set up your household.");
      }
      try { localStorage.setItem(REMEMBER_KEY, name); } catch { /* ignore */ }
      // Full navigation so the server picks up the new session cookie.
      // eslint-disable-next-line react-hooks/immutability -- a navigation, not a render-time write
      window.location.href = "/";
    } catch (e) {
      setLoading(null);
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    }
  }

  // Show the remembered person first, if any.
  const ordered = remembered
    ? [remembered, ...PEOPLE.filter((p) => p !== remembered)]
    : PEOPLE;

  return (
    <main className={css.page}>
      <div className={css.column}>
        <div className={css.mark}>
          <Icon name="brew" size={48} stroke={1.4} />
          <h1>brewlog</h1>
        </div>

        <h2>Who’s brewing?</h2>
        <div className={css.people}>
          {ordered.map((name, i) => (
            <Button key={name} look={i === 0 ? "primary" : "quiet"} disabled={!!loading} onClick={() => enterAs(name)}>
              {loading === name ? "Setting up…" : name}
              {remembered === name && loading == null && <small>last used</small>}
            </Button>
          ))}
        </div>
        {error && <p className={css.error} role="alert">{error}</p>}
        <p className={css.note}>You share one shelf and brew log, and each rates and logs as yourself.</p>
      </div>
    </main>
  );
}
