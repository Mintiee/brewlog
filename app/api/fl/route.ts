/**
 * GET    /api/fl — is FL linked for me, and which journal ratings go to
 * PUT    /api/fl — link: { token } — checked against FL, which must have a
 *                  journal named "coffee"; that's where ratings are posted
 * DELETE /api/fl — unlink
 *
 * Per person (FL is a personal journal). FL's address is fixed (lib/fl/client).
 * The key is encrypted at rest and never returned to the client (migration 025).
 */
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { encryptKey } from "@/lib/llm/encrypt";
import { requireUser, parseJsonBody } from "@/lib/api/guards";
import { FL_ORIGIN, FlError, coffeeJournal, flJournals } from "@/lib/fl/client";
import { getFlLink } from "@/lib/fl/link";

export async function GET() {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const link = await getFlLink(user.value.id).catch(() => null);
  if (!link) return NextResponse.json({ linked: false });
  return NextResponse.json({ linked: true, journalId: link.journalId, journalName: link.journalName });
}

export async function PUT(req: NextRequest) {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const token = typeof body.value.token === "string" ? body.value.token.trim() : "";
  if (!token) return NextResponse.json({ error: "Paste the key from FL" }, { status: 400 });
  try {
    // Listing journals proves the key works before it's kept, and finds the target.
    const journal = coffeeJournal(await flJournals(token));
    if (!journal) return NextResponse.json({ error: "There's no journal called \"coffee\" in FL" }, { status: 422 });
    const { ciphertext, iv } = await encryptKey(token);
    const { error } = await createServiceClient().from("fl_links").upsert({
      profile_id: user.value.id,
      base_url: FL_ORIGIN,
      journal_id: journal.id,
      journal_name: journal.name,
      token_ciphertext: ciphertext,
      token_iv: iv,
      set_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: "Couldn't save the link" }, { status: 500 });
    return NextResponse.json({ linked: true, journalId: journal.id, journalName: journal.name });
  } catch (e) {
    return e instanceof FlError
      ? NextResponse.json({ error: e.message }, { status: e.status })
      : NextResponse.json({ error: "Something went wrong talking to FL" }, { status: 500 });
  }
}

export async function DELETE() {
  const user = await requireUser();
  if (!user.ok) return user.response;
  await createServiceClient().from("fl_links").delete().eq("profile_id", user.value.id);
  return NextResponse.json({ linked: false });
}
