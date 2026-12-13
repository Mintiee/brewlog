/**
 * GET    /api/fl — is FL linked for me, and to which journal
 * PUT    /api/fl — link: { baseUrl, token } — checked against FL before storing
 * PATCH  /api/fl — choose the journal: { journalId }
 * DELETE /api/fl — unlink
 *
 * Per person (FL is a personal journal). The key is encrypted at rest and never
 * returned to the client (migration 025).
 */
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { encryptKey } from "@/lib/llm/encrypt";
import { requireUser, parseJsonBody } from "@/lib/api/guards";
import { FlError, flJournals, flOrigin } from "@/lib/fl/client";
import { getFlLink } from "@/lib/fl/link";

const flFail = (e: unknown) =>
  e instanceof FlError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : NextResponse.json({ error: "Something went wrong talking to FL" }, { status: 500 });

export async function GET() {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const link = await getFlLink(user.value.id).catch(() => null);
  if (!link) return NextResponse.json({ linked: false });
  return NextResponse.json({ linked: true, baseUrl: link.baseUrl, journalId: link.journalId, journalName: link.journalName });
}

export async function PUT(req: NextRequest) {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const token = typeof body.value.token === "string" ? body.value.token.trim() : "";
  if (!token) return NextResponse.json({ error: "Paste the key from FL" }, { status: 400 });
  try {
    const origin = await flOrigin(String(body.value.baseUrl ?? ""));
    const journals = await flJournals(origin, token); // proves the key works before it's kept
    const { ciphertext, iv } = await encryptKey(token);
    const { error } = await createServiceClient().from("fl_links").upsert({
      profile_id: user.value.id,
      base_url: origin,
      journal_id: null,
      journal_name: null,
      token_ciphertext: ciphertext,
      token_iv: iv,
      set_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: "Couldn't save the link" }, { status: 500 });
    return NextResponse.json({ linked: true, baseUrl: origin, journalId: null, journalName: null, journals });
  } catch (e) {
    return flFail(e);
  }
}

export async function PATCH(req: NextRequest) {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const link = await getFlLink(user.value.id);
  if (!link) return NextResponse.json({ error: "FL isn't linked" }, { status: 404 });
  try {
    // Resolve the name from FL itself rather than trusting the client's copy.
    const journal = (await flJournals(link.baseUrl, link.token)).find((j) => j.id === body.value.journalId);
    if (!journal) return NextResponse.json({ error: "No such journal in FL" }, { status: 422 });
    await createServiceClient().from("fl_links")
      .update({ journal_id: journal.id, journal_name: journal.name })
      .eq("profile_id", user.value.id);
    return NextResponse.json({ linked: true, baseUrl: link.baseUrl, journalId: journal.id, journalName: journal.name });
  } catch (e) {
    return flFail(e);
  }
}

export async function DELETE() {
  const user = await requireUser();
  if (!user.ok) return user.response;
  await createServiceClient().from("fl_links").delete().eq("profile_id", user.value.id);
  return NextResponse.json({ linked: false });
}
