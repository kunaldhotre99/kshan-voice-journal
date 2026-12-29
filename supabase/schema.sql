-- Kshan journal storage.
-- In the Supabase dashboard, open the SQL Editor, paste this whole file, and run it.
-- Safe to run more than once.

create table if not exists public.journal_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null default now(),
  body text not null,
  source text not null,
  duration_sec integer,
  mood text not null,
  mood_source text not null,
  verse_id text not null,
  explanation text not null,
  takeaway text not null,
  themes jsonb not null default '[]'::jsonb,
  reflection_source text not null,
  retrieval_engine text,
  rate_limited boolean,
  alternates jsonb not null default '[]'::jsonb,
  widget_cluster jsonb not null default '[]'::jsonb,
  primary key (user_id, id)
);

alter table public.journal_entries drop constraint if exists journal_entries_id_check;
alter table public.journal_entries add constraint journal_entries_id_check
  check (char_length(btrim(id)) > 0);

alter table public.journal_entries drop constraint if exists journal_entries_body_check;
alter table public.journal_entries add constraint journal_entries_body_check
  check (char_length(btrim(body)) > 0);

alter table public.journal_entries drop constraint if exists journal_entries_verse_check;
alter table public.journal_entries add constraint journal_entries_verse_check
  check (char_length(btrim(verse_id)) > 0);

alter table public.journal_entries drop constraint if exists journal_entries_source_check;
alter table public.journal_entries add constraint journal_entries_source_check
  check (source in ('voice', 'text', 'sample'));

alter table public.journal_entries drop constraint if exists journal_entries_mood_check;
alter table public.journal_entries add constraint journal_entries_mood_check
  check (mood in (
    'Calm',
    'Stressed',
    'Anxious',
    'Grateful',
    'Frustrated',
    'Hopeful',
    'Overwhelmed',
    'Energised',
    'Sad',
    'Peaceful'
  ));

alter table public.journal_entries drop constraint if exists journal_entries_mood_source_check;
alter table public.journal_entries add constraint journal_entries_mood_source_check
  check (mood_source in ('auto', 'user'));

alter table public.journal_entries drop constraint if exists journal_entries_reflection_check;
alter table public.journal_entries add constraint journal_entries_reflection_check
  check (reflection_source in ('local', 'model'));

alter table public.journal_entries drop constraint if exists journal_entries_retrieval_check;
alter table public.journal_entries add constraint journal_entries_retrieval_check
  check (retrieval_engine is null or retrieval_engine in ('openai-embeddings', 'tfidf'));

alter table public.journal_entries drop constraint if exists journal_entries_duration_check;
alter table public.journal_entries add constraint journal_entries_duration_check
  check (duration_sec is null or duration_sec >= 0);

create index if not exists journal_entries_user_created_idx
  on public.journal_entries (user_id, created_at desc);

create or replace function public.set_journal_entry_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists journal_entries_set_updated_at on public.journal_entries;
create trigger journal_entries_set_updated_at
  before update on public.journal_entries
  for each row
  execute function public.set_journal_entry_updated_at();

alter table public.journal_entries enable row level security;

drop policy if exists journal_entries_select_own on public.journal_entries;
create policy journal_entries_select_own
  on public.journal_entries
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists journal_entries_insert_own on public.journal_entries;
create policy journal_entries_insert_own
  on public.journal_entries
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists journal_entries_update_own on public.journal_entries;
create policy journal_entries_update_own
  on public.journal_entries
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists journal_entries_delete_own on public.journal_entries;
create policy journal_entries_delete_own
  on public.journal_entries
  for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.journal_entries from anon;
grant select, insert, update, delete on table public.journal_entries to authenticated;

-- Kshan Plus subscription state. Users read only their own row.
-- Writes go through the service role from the Stripe webhook.

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  status text not null default 'none',
  price_id text,
  currency text,
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  trial_will_end_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions drop constraint if exists subscriptions_status_check;
alter table public.subscriptions add constraint subscriptions_status_check
  check (status in (
    'none',
    'incomplete',
    'incomplete_expired',
    'trialing',
    'active',
    'past_due',
    'canceled',
    'unpaid',
    'paused'
  ));

alter table public.subscriptions drop constraint if exists subscriptions_currency_check;
alter table public.subscriptions add constraint subscriptions_currency_check
  check (currency is null or currency in ('usd', 'inr'));

create unique index if not exists subscriptions_stripe_customer_id_uidx
  on public.subscriptions (stripe_customer_id)
  where stripe_customer_id is not null;

create unique index if not exists subscriptions_stripe_subscription_id_uidx
  on public.subscriptions (stripe_subscription_id)
  where stripe_subscription_id is not null;

create or replace function public.set_subscription_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row
  execute function public.set_subscription_updated_at();

alter table public.subscriptions enable row level security;

drop policy if exists subscriptions_select_own on public.subscriptions;
create policy subscriptions_select_own
  on public.subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.subscriptions from anon;
revoke all on table public.subscriptions from authenticated;
grant select on table public.subscriptions to authenticated;
