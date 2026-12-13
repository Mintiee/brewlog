# Posting ratings to FL

Every coffee you rate yourself is posted to your **coffee** journal in FL. The post is just the coffee and the overall rating, for example `☕ Test Roasters Kiambu AA — 4.5★`. A second taster's stars are added by name: `(Kris 4★)`.

## Setup
1. Apply `supabase/migrations/025_fl_links.sql`. It's already applied on production.
2. In FL: **Settings → Reflect → brewlog → Create key**.
3. In brewlog: **Settings → FL**: paste the key and choose **Link FL**. FL must have a journal named "coffee".

## Behaviour
- Linked means on; unlink in Settings to stop. There's no switch on the rate screen.
- A post goes out after the rating saves, never for guest cups. The link is per person.
- A failed post leaves the rating alone and shows in the banner with a Retry button.
- The post is yours in FL, with no Claude mark. The text comes from `lib/fl/formatBrew.ts`.

## Config and security
- FL's address is fixed in `lib/fl/client.ts` (`https://fl.mintiebom.workers.dev`). `FL_URL` overrides it, e.g. `http://localhost:8799` for a local `wrangler dev`.
- Redirects are refused, so the key only goes to that origin.
- The key is encrypted at rest in `fl_links`, and clients can't select it.
- FL's `brewlog-post` scope can list journal names and add posts, and nothing else.
