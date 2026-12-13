/** GET /api/fl/journals — the linked FL's journals, for the Settings picker. */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/guards";
import { FlError, flJournals } from "@/lib/fl/client";
import { getFlLink } from "@/lib/fl/link";

export async function GET() {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const link = await getFlLink(user.value.id);
  if (!link) return NextResponse.json({ error: "FL isn't linked" }, { status: 404 });
  try {
    return NextResponse.json({ journals: await flJournals(link.baseUrl, link.token) });
  } catch (e) {
    const status = e instanceof FlError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "FL failed" }, { status });
  }
}
