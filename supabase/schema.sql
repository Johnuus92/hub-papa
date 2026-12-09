-- Stato dell'hub per utente (impostazioni, riquadri, link, promemoria, appunti)
create table if not exists public.hub_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.hub_state enable row level security;

create policy "Ognuno legge il proprio stato"
  on public.hub_state for select
  using (auth.uid() = user_id);

create policy "Ognuno inserisce il proprio stato"
  on public.hub_state for insert
  with check (auth.uid() = user_id);

create policy "Ognuno aggiorna il proprio stato"
  on public.hub_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
