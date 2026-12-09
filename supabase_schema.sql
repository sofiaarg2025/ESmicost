-- Ejecuta este archivo una sola vez en Supabase: SQL Editor > New query > Run.
-- Cada usuario autenticado puede leer y modificar solo su propia copia de ESfp.

create table if not exists public.esfp_snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snapshot jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.esfp_snapshots enable row level security;

drop policy if exists "Users can read their own ESfp snapshot" on public.esfp_snapshots;
create policy "Users can read their own ESfp snapshot"
  on public.esfp_snapshots for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own ESfp snapshot" on public.esfp_snapshots;
create policy "Users can insert their own ESfp snapshot"
  on public.esfp_snapshots for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own ESfp snapshot" on public.esfp_snapshots;
create policy "Users can update their own ESfp snapshot"
  on public.esfp_snapshots for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.esfp_snapshots to authenticated;

