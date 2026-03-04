-- Migration: Add relationship-science fields to entries + weekly_reviews table
-- Run in Supabase SQL Editor or via supabase db push

-- 1. Add new columns to entries table
alter table public.entries
  add column if not exists note_trigger text not null default '',
  add column if not exists note_impact text not null default '',
  add column if not exists note_request text not null default '',
  add column if not exists note_freeform text not null default '',
  add column if not exists bids_observed smallint not null default 0,
  add column if not exists bids_turned_toward_pct smallint not null default 0,
  add column if not exists repair_checklist jsonb default null;

-- 2. Create weekly_reviews table
create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start_date date not null,
  appreciations jsonb not null default '[]'::jsonb,
  wins_summary text not null default '',
  incident_trigger text not null default '',
  incident_impact text not null default '',
  incident_request text not null default '',
  next_week_need text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start_date)
);

-- 3. RLS for weekly_reviews
alter table public.weekly_reviews enable row level security;

create policy "weekly_reviews_select_own"
on public.weekly_reviews for select using (auth.uid() = user_id);

create policy "weekly_reviews_insert_own"
on public.weekly_reviews for insert with check (auth.uid() = user_id);

create policy "weekly_reviews_update_own"
on public.weekly_reviews for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "weekly_reviews_delete_own"
on public.weekly_reviews for delete using (auth.uid() = user_id);

-- 4. updated_at trigger for weekly_reviews
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_set_updated_at_weekly on public.weekly_reviews;
create trigger trg_set_updated_at_weekly
before update on public.weekly_reviews
for each row execute function public.set_updated_at();
