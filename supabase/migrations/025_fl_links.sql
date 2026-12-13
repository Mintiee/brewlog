-- ============================================================================
-- 025: FL link (post your own ratings to your FL journal)
--
-- One row per person, not per household: FL is a personal journal, and only a
-- rating you made yourself is posted to it. The FL key is stored encrypted
-- (lib/llm/encrypt, same as household_ai) and is never selectable by clients:
-- like 017, the table SELECT is revoked and only the non-sensitive columns are
-- granted. Writes are service-role only (app/api/fl), so there is no
-- insert/update/delete policy.
--
-- Apply BEFORE deploying the matching app code; until then Settings → FL shows
-- the link as unavailable and nothing else changes.
-- ============================================================================

create table if not exists public.fl_links (
  profile_id       uuid primary key references public.profiles on delete cascade,
  base_url         text not null,
  journal_id       text,
  journal_name     text,
  token_ciphertext text not null,
  token_iv         text not null,
  set_at           timestamptz not null default now()
);

alter table public.fl_links enable row level security;

drop policy if exists "fl_links_select" on public.fl_links;
create policy "fl_links_select" on public.fl_links for select
  using (profile_id = auth.uid());

revoke select on public.fl_links from authenticated, anon;
grant  select (profile_id, base_url, journal_id, journal_name, set_at) on public.fl_links to authenticated;
