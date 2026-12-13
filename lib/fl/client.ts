/**
 * Server-side calls to the user's FL (`/ingest/brewlog`, a `brewlog-post` key).
 *
 * The base URL is user-supplied, so every call is checked by the same SSRF
 * guard /api/extract uses (https, no private or metadata addresses), and
 * redirects are refused outright: the request carries the FL key, which must
 * only ever go to the origin the user typed. FL_ALLOW_INSECURE=1 allows an
 * http://localhost FL for local development and nothing else.
 */
import { validateExtractUrl } from "@/lib/api/ssrf";

export interface FlJournal { id: string; name: string; emoji: string | null }

export class FlError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Normalise what the user typed to an origin, or throw an FlError. */
export async function flOrigin(input: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new FlError("That isn't a valid FL address", 400);
  }
  const devLocal =
    process.env.FL_ALLOW_INSECURE === "1" && url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (!devLocal) {
    const check = await validateExtractUrl(url.origin);
    if (!check.ok) throw new FlError(check.error ?? "FL address rejected", 400);
  }
  return url.origin;
}

async function call<T>(origin: string, token: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${origin}/ingest/brewlog`, {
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

export async function flJournals(origin: string, token: string): Promise<FlJournal[]> {
  const out = await call<{ journals?: FlJournal[] }>(origin, token, { method: "GET" });
  return Array.isArray(out.journals) ? out.journals : [];
}

export async function flPost(
  origin: string,
  token: string,
  post: { today: string; date: string; journalId: string; text: string },
): Promise<{ id: string; date: string }> {
  return call(origin, token, { method: "POST", body: post });
}
