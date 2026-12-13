# Posting ratings to FL

When you rate a coffee yourself, brewlog can post it to one of your FL journals.

## Setup
1. Apply `supabase/migrations/025_fl_links.sql` (`node scripts/db-push.mjs`) before deploying.
2. FL must be deployed with the `/ingest/brewlog` route (FL branch `feat/brewlog-ingest`).
3. In FL: **Settings → Reflect → brewlog → Create key**.
4. In brewlog: **Settings → FL journal**: paste FL's address and the key, choose **Link FL**, then pick a journal.

## Behaviour
- A **Post to FL** switch shows on the rate screen once a journal is chosen. It is on by default and remembered per device.
- Posts go out only for your own rating, after the rating has saved, and never for guest cups. The link is per person, not per household.
- A failed post leaves the rating alone and shows in the banner with a Retry button.
- The post is yours in FL, with no Claude mark. Its text comes from `lib/fl/formatBrew.ts`: coffee and stars, origin, recipe, sensory scores, and your note.

## Security
- The key is encrypted at rest (`fl_links`, same scheme as the AI key), and clients can't select it.
- The FL address passes the SSRF guard used by `/api/extract`. Redirects are refused, so the key only goes to the origin you typed.
- The FL scope `brewlog-post` can list journal names and add posts, and nothing else.
- `FL_ALLOW_INSECURE=1` permits an `http://localhost` FL for local development only.
