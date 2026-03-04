# Connection Lab

Mobile-first, offline-first PWA for logging connection, mood, and rituals. Data is stored locally (IndexedDB) and synced to Supabase when online. Deploy on Vercel.

## Features

- **Offline-first**: Log entries to IndexedDB immediately; sync to Supabase in the background
- **Cross-device sync**: After login, entries sync across devices (last-write-wins by `updated_at`)
- **Privacy**: Supabase RLS so users only access their own data
- **PWA**: Installable, works offline (app shell + static assets cached)
- **Export/Import**: JSON (full) and CSV; import merges by `entryDate`
- **Optional app lock**: Local passcode (salted hash in localStorage)
- **Relationship-science optimizations**: Evidence-based features from Gottman research (see changelog)

## Tech stack

- Next.js 14 (App Router) + TypeScript
- TailwindCSS
- Zustand (state)
- Dexie (IndexedDB)
- Supabase (Auth + Postgres + RLS)
- Chart.js (trends)
- next-pwa (service worker)

## Local setup

1. **Clone and install**

   ```bash
   cd connection-lab
   npm install
   ```

2. **Supabase project**

   - Create a project at [supabase.com](https://supabase.com).
   - In the SQL Editor, run the initial schema (see below), then the v2 migration.

   **Initial table and RLS (paste into Supabase SQL editor):**

   ```sql
   create extension if not exists pgcrypto;

   create table if not exists public.entries (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null references auth.users(id) on delete cascade,
     entry_date date not null,
     loneliness smallint not null,
     connection smallint not null,
     mood smallint not null,
     affection smallint not null,
     phone_free_minutes smallint not null default 0,
     meaningful_talk_minutes smallint not null default 0,
     partner_initiated boolean not null default false,
     you_initiated boolean not null default false,
     conflict_happened boolean not null default false,
     repaired_within_24h boolean not null default false,
     rituals_done jsonb not null default '[]'::jsonb,
     notes text not null default '',
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now(),
     unique (user_id, entry_date)
   );

   alter table public.entries enable row level security;

   create policy "entries_select_own"
   on public.entries for select using (auth.uid() = user_id);

   create policy "entries_insert_own"
   on public.entries for insert with check (auth.uid() = user_id);

   create policy "entries_update_own"
   on public.entries for update
   using (auth.uid() = user_id)
   with check (auth.uid() = user_id);

   create policy "entries_delete_own"
   on public.entries for delete using (auth.uid() = user_id);

   create or replace function public.set_updated_at()
   returns trigger language plpgsql as $$
   begin
     new.updated_at = now();
     return new;
   end;
   $$;

   drop trigger if exists trg_set_updated_at on public.entries;
   create trigger trg_set_updated_at
   before update on public.entries
   for each row execute function public.set_updated_at();
   ```

   **v2 migration** (relationship-science fields): Run `supabase/migrations/002_relationship_science.sql` in the SQL Editor.

3. **Environment variables**

   Create `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

4. **Run dev**

   ```bash
   npm run dev
   ```

## Routes

- `/log` – Daily log (sliders with rubrics, structured notes, bids, rituals, repair helper)
- `/trends` – Moving-average trendlines, outcome dashboard, 30% improvement indicator
- `/entries` – "Moments & trendline" list with T-I-R note format
- `/state-of-the-union` – Weekly review (appreciations, wins, incident processing, needs)
- `/export` – Export JSON/CSV (includes all fields + weekly reviews), import JSON
- `/settings` – Rituals of Connection (Gottman Magic Six Hours), passcode lock, sign out
- `/lock` – Unlock screen
- `/login`, `/signup` – Auth

## Weekly flow (State of the Union)

1. Navigate to the **Weekly** tab each week.
2. **Appreciations**: Write 5 things you noticed and valued.
3. **What went right**: Auto-generated from your trendline data; edit as needed.
4. **One incident to process**: Use Trigger → Impact → Request format. Not accusatory.
5. **Need for next week**: An attachment-style request ("What can I do to help you feel loved?").
6. Save. Previous reviews are viewable for reference.

## How baselines work

- The first 14 logged days are automatically stored as your **baseline period**.
- The Trends page compares current 7-day averages against baseline values.
- "Pass" criteria (any one): loneliness down ≥2, connection up ≥1.5, or phone-free ≥20 min on ≥4 days/week.
- Baseline dates are stored in local settings and persist across sessions.

## Sync behavior

- **Reads**: Always from local Dexie (fast, works offline).
- **On app start / focus / every 60s**: If online and logged in, pull cloud entries and weekly reviews for the user and merge into Dexie (last-write-wins by `updated_at`), then push pending local data.
- **On save**: Data is written to Dexie with `syncStatus: "pending"`; background sync pushes when online.
- **Delete**: When online, delete from cloud and local; when offline, mark `deleted: true` and `syncStatus: "pending"` (tombstone).

## Migration from v1

If you already have a Supabase project with the v1 schema:

1. Run `supabase/migrations/002_relationship_science.sql` in the Supabase SQL Editor.
2. The local IndexedDB auto-migrates via Dexie version upgrade (v1 → v2).
3. Existing entries are fully backward-compatible — new fields default to empty/zero.
4. Old ritual names (`phone_free_20`, `tea_talk`, etc.) still work; new Gottman defaults are added for new users.

## Changelog

### v0.2.0 — Relationship Science Optimizations

**A) Slider Rubrics**
- Info icon (?) next to each slider opens a bottom sheet with clinically-consistent descriptions for ranges 1–3, 4–6, 7–8, 9–10.
- Loneliness is inverse (10 = highly lonely). Connection/Mood/Affection are direct.
- Tooltip: "Log primary emotion rather than secondary."

**B) Structured Notes (Trigger → Impact → Request)**
- Three guided fields replace freeform notes: Trigger (facts), Impact (I felt…), Request (positive need).
- Microcopy examples under each field.
- Optional "Add more context" freeform field (500 chars).
- Gentle nudge if "always/never" detected — no hard block.

**C) Bids & Turning Toward**
- "Partner initiated" / "You initiated" renamed to "Partner made a bid" / "I made a bid."
- New fields: Bids I noticed (0–10), Turned toward % (segmented 0/25/50/75/100).
- Helper panel explains turn toward / away / against.
- Framed as your awareness, not judging partner.

**D) Rituals of Connection + Weekly State of the Union**
- Default rituals updated to Gottman "Magic Six Hours" categories.
- Settings shows ritual descriptions and allows customization.
- New `/state-of-the-union` route for weekly reviews: appreciations (5), auto-summarized wins, structured incident processing, attachment-style need for next week.
- Weekly reviews stored locally (IndexedDB) and synced to Supabase.

**E) Repair Helper**
- When conflict is checked, a "Repair helper" button opens a guided checklist: Feelings, Realities, Triggers, Responsibility, Constructive plan.
- Gentle nudge if repair is marked but <2 checklist steps completed.
- Repair checklist stored per entry.

**F) Trends Upgrades**
- Default view: 7-day moving averages for Loneliness and Connection.
- Toggle between 7d / 30d / 90d moving average smoothing.
- Outcome dashboard: Loneliness/Connection 7d avg vs prior 7d, phone-free ≥20 %, bids turned toward ≥75 %, conflicts repaired %.
- 30% improvement indicator vs baseline (first 14 days).
- Copy uses "trendline" and "shared climate."

**G) Microcopy & Framing**
- Entries subtitle: "Moments & trendline."
- Trends banner: "This is for clarity, not evidence."
- "We/us" language throughout. No scorekeeping, no gamification.

**H) Data & Sync**
- New Entry fields: `noteTrigger`, `noteImpact`, `noteRequest`, `noteFreeform`, `bidsObserved`, `bidsTurnedTowardPct`, `repairChecklist`.
- New `weekly_reviews` table (local + cloud).
- Dexie schema v2 (auto-migrates). Supabase migration: `supabase/migrations/002_relationship_science.sql`.
- Export/import includes all new fields and weekly reviews.

**I) Backward Compatibility**
- All new fields are optional with sensible defaults.
- Older entries load and display correctly with empty defaults.
- Charts handle missing data gracefully.

## License

MIT
