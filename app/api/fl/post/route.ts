/**
 * POST /api/fl/post — post a rating to my FL journal.
 * Body: { today, date, text } — the client formats the text (lib/fl/formatBrew)
 * and states both days in its own timezone; FL never guesses a day.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser, parseJsonBody } from "@/lib/api/guards";
import { FlError, flPost } from "@/lib/fl/client";
import { getFlLink } from "@/lib/fl/link";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 4000; // FL's post cap (worker/claude-post.ts CLAUDE_POST_TEXT_CAP)

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user.ok) return user.response;
  const body = await parseJsonBody(req);
  if (!body.ok) return body.response;
  const { today, date, text } = body.value;
  if (typeof today !== "string" || !DAY.test(today) || typeof date !== "string" || !DAY.test(date))
    return NextResponse.json({ error: "today and date must be YYYY-MM-DD" }, { status: 400 });
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT)
    return NextResponse.json({ error: "Nothing to post" }, { status: 400 });

  const link = await getFlLink(user.value.id);
  if (!link) return NextResponse.json({ error: "FL isn't linked" }, { status: 404 });
  if (!link.journalId) return NextResponse.json({ error: "Pick an FL journal in Settings" }, { status: 409 });
  try {
    const out = await flPost(link.baseUrl, link.token, { today, date: date > today ? today : date, journalId: link.journalId, text });
    return NextResponse.json({ posted: true, ...out, journalName: link.journalName });
  } catch (e) {
    if (e instanceof FlError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "Couldn't post to FL" }, { status: 500 });
  }
}
