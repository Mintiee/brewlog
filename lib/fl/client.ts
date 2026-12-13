/**
 * Server-side calls to FL's `/ingest/brewlog` (a `brewlog-post` key).
 *
 * There is one FL, so its address is fixed here rather than typed by the user:
 * FL_URL overrides it (e.g. http://localhost:8799 for a local `wrangler dev`).
 * Redirects are refused, so the key only ever goes to that origin.
 */
export const FL_ORIGIN = (process.env.FL_URL || "https://fl.mintiebom.workers.dev").replace(/\/+$/, "");

export interface FlJournal { id: string; name: string; emoji: string | null }

export class FlError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Ratings go to your journal named "coffee" (any case). */
export function coffeeJournal(journals: FlJournal[]): FlJournal | null {
  return journals.find((j) => j.name.trim().toLowerCase() === "coffee") ?? null;
}

async function call<T>(token: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${FL_ORIGIN}/ingest/brewlog`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new FlError("Couldn't reach FL", 502);
  }
  if (res.status === 401) throw new FlError("FL refused the key — create a new one in FL → Settings → Reflect → brewlog", 401);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new FlError(String(data.error ?? `FL answered ${res.status}`), res.status >= 500 ? 502 : 422);
  return data as T;
}

export async function flJournals(token: string): Promise<FlJournal[]> {
  const out = await call<{ journals?: FlJournal[] }>(token, { method: "GET" });
  return Array.isArray(out.journals) ? out.journals : [];
}

export async function flPost(
  token: string,
  post: { today: string; date: string; journalId: string; text: string },
): Promise<{ id: string; date: string }> {
  return call(token, { method: "POST", body: post });
}
