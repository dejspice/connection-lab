# Connection Lab

Mobile-first, offline-first PWA for logging connection, mood, and rituals. Data is stored locally (IndexedDB) and synced to Supabase when online. Deploy on Vercel.

## Features

- **Offline-first**: Log entries to IndexedDB immediately; sync to Supabase in the background
- **Cross-device sync**: After login, entries sync across devices (last-write-wins by `updated_at`)
- **Privacy**: Supabase RLS so users only access their own data
- **PWA**: Installable, works offline (app shell + static assets cached)
- **Export/Import**: JSON (full) and CSV; import merges by `entryDate`
- **Optional app lock**: Local passcode (salted hash in localStorage)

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
   - In the SQL Editor, run the following.

   **Table and RLS (paste into Supabase SQL editor):**

   ```sql
   -- Enable required extension for gen_random_uuid if needed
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

3. **Environment variables**

   Create `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

   Get these from Supabase: Project Settings → API (Project URL and anon/public key).

4. **Run dev**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Sign up or log in, then use Log, Trends, Entries, Export, and Settings.

## Deploy on Vercel

1. Push the repo to GitHub.
2. In Vercel, import the repository.
3. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy. The app will use the same Supabase project for auth and data.

## Optional: Email confirmations

In Supabase Dashboard → Authentication → Providers → Email, you can:

- Enable "Confirm email" so users must click the confirmation link before signing in.
- Adjust "Secure email change" and other auth settings as needed.

## PWA icons

Replace `public/icons/icon-192.png` and `public/icons/icon-512.png` with your own 192×192 and 512×512 PNG icons for a proper install experience. The manifest is at `public/manifest.json`.

## Routes

- `/`, `/log` – Log entry (date, sliders, minutes, checkboxes, rituals, notes)
- `/trends` – Filters (7/30/90 days), weekly averages, line charts, consistency metrics
- `/entries` – List by week, search notes, tap to edit, delete (tombstone when offline)
- `/export` – Export JSON/CSV, import JSON (merge by `entryDate`)
- `/settings` – Rituals list, optional passcode lock, sign out
- `/lock` – Unlock screen when passcode is enabled
- `/login`, `/signup` – Auth (email/password + optional magic link)

## Sync behavior

- **Reads**: Always from local Dexie (fast, works offline).
- **On app start / focus / every 60s**: If online and logged in, pull cloud entries for the user and merge into Dexie (last-write-wins by `updated_at`), then push pending local entries (upsert on `user_id`, `entry_date`).
- **On save**: Entry is written to Dexie with `syncStatus: "pending"`; background sync pushes when online.
- **Delete**: When online, delete from cloud and local; when offline, mark `deleted: true` and `syncStatus: "pending"` (tombstone), then delete on server when sync runs.

## License

MIT
