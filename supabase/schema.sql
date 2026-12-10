-- Si può rieseguire quante volte si vuole: non cancella dati.
-- Stato dell'hub per utente (impostazioni, riquadri, link, promemoria, appunti)
create table if not exists public.hub_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.hub_state enable row level security;

drop policy if exists "Ognuno legge il proprio stato" on public.hub_state;
create policy "Ognuno legge il proprio stato"
  on public.hub_state for select
  using (auth.uid() = user_id);

drop policy if exists "Ognuno inserisce il proprio stato" on public.hub_state;
create policy "Ognuno inserisce il proprio stato"
  on public.hub_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "Ognuno aggiorna il proprio stato" on public.hub_state;
create policy "Ognuno aggiorna il proprio stato"
  on public.hub_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Calendario in abbonamento (.ics): restituisce lo stato dell'utente che possiede il token segreto.
-- Usata dal server per generare il calendario da aggiungere a Google Calendar o Apple Calendario.
create or replace function public.hub_calendar(p_token text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select state from public.hub_state
  where length(p_token) >= 24 and state->'calendar'->>'token' = p_token
  limit 1;
$$;
revoke all on function public.hub_calendar(text) from public;
grant execute on function public.hub_calendar(text) to anon, authenticated;

-- Collegamento Google (Gmail e Google Calendar): token di aggiornamento cifrato dal server.
create table if not exists public.google_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  refresh_token_enc text not null,
  scopes text,
  hub_calendar_id text,
  updated_at timestamptz not null default now()
);

alter table public.google_links enable row level security;

drop policy if exists "Ognuno legge il proprio collegamento" on public.google_links;
create policy "Ognuno legge il proprio collegamento" on public.google_links for select using (auth.uid() = user_id);
drop policy if exists "Ognuno crea il proprio collegamento" on public.google_links;
create policy "Ognuno crea il proprio collegamento" on public.google_links for insert with check (auth.uid() = user_id);
drop policy if exists "Ognuno aggiorna il proprio collegamento" on public.google_links;
create policy "Ognuno aggiorna il proprio collegamento" on public.google_links for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Ognuno elimina il proprio collegamento" on public.google_links;
create policy "Ognuno elimina il proprio collegamento" on public.google_links for delete using (auth.uid() = user_id);
