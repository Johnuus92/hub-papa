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

-- Aggiornamenti dal vivo tra sito e iPhone: chi ha l'hub aperto riceve subito le modifiche fatte altrove
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hub_state') then
    alter publication supabase_realtime add table public.hub_state;
  end if;
end $$;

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

-- Collegamento YouTube separato (Google non accetta drive.file e youtube.readonly nella stessa richiesta)
create table if not exists public.youtube_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  refresh_token_enc text not null,
  updated_at timestamptz not null default now()
);
alter table public.youtube_links enable row level security;
drop policy if exists "Ognuno gestisce il proprio collegamento YouTube" on public.youtube_links;
create policy "Ognuno gestisce il proprio collegamento YouTube" on public.youtube_links for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Giochi del giorno: punteggi visibili a tutti gli utenti dell'hub, per le classifiche settimanali.
create table if not exists public.game_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  day date not null,
  name text not null default '',
  points smallint not null check (points between 0 and 6),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, game, day)
);
create index if not exists game_scores_day on public.game_scores (day);

alter table public.game_scores enable row level security;

drop policy if exists "Chi è dentro vede le classifiche" on public.game_scores;
create policy "Chi è dentro vede le classifiche" on public.game_scores for select to authenticated using (true);
drop policy if exists "Ognuno salva i propri punteggi" on public.game_scores;
create policy "Ognuno salva i propri punteggi" on public.game_scores for insert with check (auth.uid() = user_id);
drop policy if exists "Ognuno aggiorna i propri punteggi" on public.game_scores;
create policy "Ognuno aggiorna i propri punteggi" on public.game_scores for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Ognuno cancella i propri punteggi" on public.game_scores;
create policy "Ognuno cancella i propri punteggi" on public.game_scores for delete using (auth.uid() = user_id);

-- Chat interna: profili (nome e foto) visibili agli altri utenti dell'hub, e messaggi.
create table if not exists public.hub_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  avatar_url text,
  updated_at timestamptz not null default now()
);
alter table public.hub_profiles enable row level security;
drop policy if exists "Chi è dentro vede i profili" on public.hub_profiles;
create policy "Chi è dentro vede i profili" on public.hub_profiles for select to authenticated using (true);
drop policy if exists "Ognuno crea il proprio profilo" on public.hub_profiles;
create policy "Ognuno crea il proprio profilo" on public.hub_profiles for insert with check (auth.uid() = user_id);
drop policy if exists "Ognuno aggiorna il proprio profilo" on public.hub_profiles;
create policy "Ognuno aggiorna il proprio profilo" on public.hub_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- Ultima volta che l'utente aveva l'hub aperto (stato «visto alle…» in chat).
alter table public.hub_profiles add column if not exists last_seen timestamptz;

-- Stanze: "tutti" (chat di gruppo) oppure "dm:<id1>:<id2>" (conversazione privata tra due utenti).
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room on public.chat_messages (room, created_at desc);
alter table public.chat_messages enable row level security;

drop policy if exists "Leggo le mie stanze" on public.chat_messages;
create policy "Leggo le mie stanze" on public.chat_messages for select to authenticated
  using (room = 'tutti' or (room like 'dm:%' and auth.uid()::text = any (string_to_array(substr(room, 4), ':'))));
drop policy if exists "Scrivo nelle mie stanze" on public.chat_messages;
create policy "Scrivo nelle mie stanze" on public.chat_messages for insert to authenticated
  with check (auth.uid() = user_id and (room = 'tutti' or (room like 'dm:%' and auth.uid()::text = any (string_to_array(substr(room, 4), ':')))));
drop policy if exists "Cancello i miei messaggi" on public.chat_messages;
create policy "Cancello i miei messaggi" on public.chat_messages for delete using (auth.uid() = user_id);

-- Messaggi in tempo reale (Supabase Realtime)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

-- Eventi e attività condivisi: chi crea un evento può taggare altri utenti, che lo vedono nel proprio calendario.
create table if not exists public.hub_shared (
  id text primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  owner_name text not null default '',
  members uuid[] not null default '{}',
  kind text not null default 'evento',
  title text not null,
  date date not null,
  time text not null default '',
  repeat text not null default 'no',
  note text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.hub_shared enable row level security;
drop policy if exists "Vedo ciò che condivido o che mi è condiviso" on public.hub_shared;
create policy "Vedo ciò che condivido o che mi è condiviso" on public.hub_shared for select to authenticated using (auth.uid() = owner or auth.uid() = any (members));
drop policy if exists "Condivido i miei eventi" on public.hub_shared;
create policy "Condivido i miei eventi" on public.hub_shared for insert with check (auth.uid() = owner);
drop policy if exists "Aggiorno i miei eventi condivisi" on public.hub_shared;
create policy "Aggiorno i miei eventi condivisi" on public.hub_shared for update using (auth.uid() = owner) with check (auth.uid() = owner);
drop policy if exists "Cancello i miei eventi condivisi" on public.hub_shared;
create policy "Cancello i miei eventi condivisi" on public.hub_shared for delete using (auth.uid() = owner);

-- Liste della spesa condivise
create table if not exists public.hub_lists (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  members uuid[] not null default '{}',
  title text not null default 'Spesa',
  created_at timestamptz not null default now()
);
alter table public.hub_lists enable row level security;
drop policy if exists "Vedo le mie liste" on public.hub_lists;
create policy "Vedo le mie liste" on public.hub_lists for select to authenticated using (auth.uid() = owner or auth.uid() = any (members));
drop policy if exists "Creo le mie liste" on public.hub_lists;
create policy "Creo le mie liste" on public.hub_lists for insert with check (auth.uid() = owner);
drop policy if exists "Chi la crea la rinomina e la condivide" on public.hub_lists;
create policy "Chi la crea la rinomina e la condivide" on public.hub_lists for update using (auth.uid() = owner) with check (auth.uid() = owner);
drop policy if exists "Cancello le mie liste" on public.hub_lists;
create policy "Cancello le mie liste" on public.hub_lists for delete using (auth.uid() = owner);

create or replace function public.hub_list_member(p_list uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.hub_lists l where l.id = p_list and (l.owner = auth.uid() or auth.uid() = any (l.members)));
$$;
revoke all on function public.hub_list_member(uuid) from public;
grant execute on function public.hub_list_member(uuid) to authenticated;

create table if not exists public.hub_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.hub_lists (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  qty text not null default '',
  category text not null default 'Altro',
  done boolean not null default false,
  added_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists hub_list_items_list on public.hub_list_items (list_id);
alter table public.hub_list_items enable row level security;
drop policy if exists "Articoli delle mie liste" on public.hub_list_items;
create policy "Articoli delle mie liste" on public.hub_list_items for all to authenticated using (public.hub_list_member(list_id)) with check (public.hub_list_member(list_id));

-- In tempo reale anche liste ed eventi condivisi
do $$
declare t text;
begin
  foreach t in array array['hub_shared', 'hub_lists', 'hub_list_items'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Fa rileggere subito le tabelle nuove all'API di Supabase (evita l'errore «schema cache»)
notify pgrst, 'reload schema';

-- Collegamento iCloud (Calendario via CalDAV): password per app cifrata dal server con HUB_SECRET.
create table if not exists public.icloud_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  apple_id text not null,
  password_enc text not null,
  home_url text not null,
  hub_calendar_url text,
  read_calendars jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.icloud_links enable row level security;
drop policy if exists "Ognuno legge il proprio iCloud" on public.icloud_links;
create policy "Ognuno legge il proprio iCloud" on public.icloud_links for select using (auth.uid() = user_id);
drop policy if exists "Ognuno crea il proprio iCloud" on public.icloud_links;
create policy "Ognuno crea il proprio iCloud" on public.icloud_links for insert with check (auth.uid() = user_id);
drop policy if exists "Ognuno aggiorna il proprio iCloud" on public.icloud_links;
create policy "Ognuno aggiorna il proprio iCloud" on public.icloud_links for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Ognuno elimina il proprio iCloud" on public.icloud_links;
create policy "Ognuno elimina il proprio iCloud" on public.icloud_links for delete using (auth.uid() = user_id);

-- Backup automatico (Comandi Apple su iCloud Drive): dati dell'utente che possiede il token segreto di esportazione.
create or replace function public.hub_export(p_token text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'state', s.state,
    'lists', coalesce((select jsonb_agg(to_jsonb(l)) from public.hub_lists l where l.owner = s.user_id or s.user_id = any (l.members)), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i)) from public.hub_list_items i join public.hub_lists l on l.id = i.list_id where l.owner = s.user_id or s.user_id = any (l.members)), '[]'::jsonb)
  )
  from public.hub_state s
  where length(p_token) >= 32 and s.state->'settings'->>'exportToken' = p_token
  limit 1;
$$;
revoke all on function public.hub_export(text) from public;
grant execute on function public.hub_export(text) to anon, authenticated;

-- Giochi: contenuto del giorno condiviso (es. le 5 foto di «Dove e quando», scelte una volta sola per tutti).
create table if not exists public.game_days (
  game text not null,
  day date not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (game, day)
);
alter table public.game_days enable row level security;
drop policy if exists "Chi è dentro legge i giochi del giorno" on public.game_days;
create policy "Chi è dentro legge i giochi del giorno" on public.game_days for select to authenticated using (true);
drop policy if exists "Chi è dentro salva i giochi del giorno" on public.game_days;
create policy "Chi è dentro salva i giochi del giorno" on public.game_days for insert to authenticated with check (true);

-- ——— Scacchi tra utenti dell'hub ———
create table if not exists public.chess_games (
  id uuid primary key default gen_random_uuid(),
  white uuid not null references auth.users on delete cascade,
  black uuid not null references auth.users on delete cascade,
  created_by uuid not null default auth.uid(),
  status text not null default 'invito' check (status in ('invito','in-corso','finita','rifiutata')),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves text[] not null default '{}',
  result text,
  reason text,
  draw_offer uuid,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (white <> black)
);
create index if not exists chess_games_white on public.chess_games (white, updated_at desc);
create index if not exists chess_games_black on public.chess_games (black, updated_at desc);
alter table public.chess_games enable row level security;
drop policy if exists "scacchi: lettura giocatori" on public.chess_games;
create policy "scacchi: lettura giocatori" on public.chess_games for select to authenticated using ((select auth.uid()) in (white, black));
drop policy if exists "scacchi: nuova sfida" on public.chess_games;
create policy "scacchi: nuova sfida" on public.chess_games for insert to authenticated
  with check (created_by = (select auth.uid()) and (select auth.uid()) in (white, black) and status = 'invito');
drop policy if exists "scacchi: mosse giocatori" on public.chess_games;
create policy "scacchi: mosse giocatori" on public.chess_games for update to authenticated
  using ((select auth.uid()) in (white, black)) with check ((select auth.uid()) in (white, black));
drop policy if exists "scacchi: elimina" on public.chess_games;
create policy "scacchi: elimina" on public.chess_games for delete to authenticated
  using ((select auth.uid()) in (white, black) and (status in ('finita','rifiutata') or (status = 'invito' and created_by = (select auth.uid()))));
do $$ begin
  alter publication supabase_realtime add table public.chess_games;
exception when duplicate_object then null; end $$;

-- ——— Lista della spesa collegata a Bring! (interfaccia non ufficiale, come Home Assistant) ———
alter table public.hub_list_items add column if not exists bring_uuid text;
alter table public.hub_list_items add column if not exists bring_state text;
create unique index if not exists hub_list_items_bring on public.hub_list_items (list_id, bring_uuid);
create table if not exists public.bring_links (
  list_id uuid primary key references public.hub_lists (id) on delete cascade,
  bring_list text not null,
  bring_name text not null default '',
  email text not null,
  password_enc text not null,
  session_enc text,
  locale text,
  linked_by uuid references auth.users (id) on delete set null default auth.uid(),
  synced_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.bring_links enable row level security;
drop policy if exists "Bring: membri della lista" on public.bring_links;
create policy "Bring: membri della lista" on public.bring_links for all to authenticated
  using (public.hub_list_member(list_id)) with check (public.hub_list_member(list_id));
notify pgrst, 'reload schema';

-- ——— Note condivise tra utenti (modifica a più mani, in tempo reale) ———
create table if not exists public.hub_notes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  members uuid[] not null default '{}',
  title text not null default '',
  icon text not null default '📝',
  tags text[] not null default '{}',
  body text not null default '' check (char_length(body) <= 200000),
  rev integer not null default 0,
  updated_by uuid default auth.uid(),
  updated_name text not null default '',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists hub_notes_members on public.hub_notes using gin (members);
alter table public.hub_notes enable row level security;
drop policy if exists "Note: le vedo se mie o condivise" on public.hub_notes;
create policy "Note: le vedo se mie o condivise" on public.hub_notes for select to authenticated using ((select auth.uid()) = owner or (select auth.uid()) = any (members));
drop policy if exists "Note: le creo mie" on public.hub_notes;
create policy "Note: le creo mie" on public.hub_notes for insert to authenticated with check ((select auth.uid()) = owner);
drop policy if exists "Note: le modifica chi le condivide" on public.hub_notes;
create policy "Note: le modifica chi le condivide" on public.hub_notes for update to authenticated
  using ((select auth.uid()) = owner or (select auth.uid()) = any (members))
  with check (true);
drop policy if exists "Note: le elimina chi le ha create" on public.hub_notes;
create policy "Note: le elimina chi le ha create" on public.hub_notes for delete to authenticated using ((select auth.uid()) = owner);

-- chi non è il proprietario non cambia proprietario né partecipanti; può solo togliersi
create or replace function public.hub_notes_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is distinct from old.owner then
    new.owner := old.owner;
    if new.members is distinct from old.members then
      if new.members is distinct from array_remove(old.members, auth.uid()) then
        new.members := old.members;
      end if;
    end if;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists hub_notes_guard on public.hub_notes;
create trigger hub_notes_guard before update on public.hub_notes for each row execute function public.hub_notes_guard();
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hub_notes') then
    alter publication supabase_realtime add table public.hub_notes;
  end if;
end $$;
notify pgrst, 'reload schema';
-- chi partecipa a una nota condivisa può uscirne (dopo non la vede più, per questo serve una funzione)
create or replace function public.hub_note_leave(p_note uuid) returns void language sql security definer set search_path = public as $$
  update public.hub_notes set members = array_remove(members, auth.uid()) where id = p_note and auth.uid() = any (members);
$$;
revoke all on function public.hub_note_leave(uuid) from public;
grant execute on function public.hub_note_leave(uuid) to authenticated;

-- Le schede rimaste aperte con una versione vecchia dell'hub non devono sovrascrivere i dati salvati da quella nuova
-- (succedeva prima dell'unione a tre vie: una scheda vecchia riscriveva tutto e cancellava le novità).
create or replace function public.hub_state_guard() returns trigger language plpgsql as $$
begin
  if coalesce((old.state->>'sync')::int, 0) > coalesce((new.state->>'sync')::int, 0) then
    raise exception 'Versione vecchia dell''hub: ricarica la pagina' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists hub_state_guard on public.hub_state;
create trigger hub_state_guard before update on public.hub_state for each row execute function public.hub_state_guard();

-- Chi ha cambiato un articolo della spesa e come (per avvisi e pallino delle novità)
alter table public.hub_list_items add column if not exists changed_uid uuid;
alter table public.hub_list_items add column if not exists change_kind text;
create or replace function public.hub_list_items_changed() returns trigger language plpgsql set search_path = public as $$
begin
  new.changed_uid := auth.uid();
  new.change_kind := case
    when new.done is distinct from old.done then case when new.done then 'preso' else 'rimesso' end
    when new.text is distinct from old.text or new.qty is distinct from old.qty or new.category is distinct from old.category then 'modificato'
    else null end;
  return new;
end $$;
drop trigger if exists hub_list_items_changed on public.hub_list_items;
create trigger hub_list_items_changed before update on public.hub_list_items for each row execute function public.hub_list_items_changed();

-- Copie di sicurezza dello stato: prima di ogni modifica si conserva la versione precedente,
-- al massimo una ogni 15 minuti, e sempre quando un elenco importante perde 3 o più elementi.
-- Si tengono tutte per 2 giorni, poi l'ultima di ogni giorno per 60 giorni.
create table if not exists public.hub_state_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  state jsonb not null,
  state_at timestamptz not null,
  saved_at timestamptz not null default now(),
  reason text not null default 'periodica'
);
create index if not exists hub_state_history_user on public.hub_state_history (user_id, saved_at desc);
alter table public.hub_state_history enable row level security;
revoke all on public.hub_state_history from anon, authenticated;
grant select on public.hub_state_history to authenticated;
drop policy if exists "Ognuno legge le proprie copie" on public.hub_state_history;
create policy "Ognuno legge le proprie copie" on public.hub_state_history for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.hub_state_keep() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p text[];
  lost boolean := false;
begin
  if new.state is not distinct from old.state then return null; end if;
  foreach p slice 1 in array array[['budget','transactions'],['notifications','deadlines'],['work','tasks'],['work','notes'],['portfolios','trades'],['pages','list']] loop
    if jsonb_typeof(old.state #> p) = 'array' and
       jsonb_array_length(old.state #> p) - (case when jsonb_typeof(new.state #> p) = 'array' then jsonb_array_length(new.state #> p) else 0 end) >= 3 then
      lost := true;
    end if;
  end loop;
  if lost or not exists (select 1 from public.hub_state_history h where h.user_id = old.user_id and h.saved_at > now() - interval '15 minutes') then
    insert into public.hub_state_history (user_id, state, state_at, reason)
    values (old.user_id, old.state, old.updated_at, case when lost then 'elementi tolti' else 'periodica' end);
    delete from public.hub_state_history h
    where h.user_id = old.user_id and (
      h.saved_at < now() - interval '60 days'
      or (h.saved_at < now() - interval '2 days' and exists (
        select 1 from public.hub_state_history n
        where n.user_id = h.user_id and n.id > h.id and (n.saved_at at time zone 'UTC')::date = (h.saved_at at time zone 'UTC')::date)));
  end if;
  return null;
exception when others then
  raise warning 'hub_state_keep: %', sqlerrm; -- una copia mancata non deve bloccare il salvataggio
  return null;
end $$;
revoke all on function public.hub_state_keep() from public, anon, authenticated;
drop trigger if exists hub_state_keep on public.hub_state;
create trigger hub_state_keep after update on public.hub_state for each row execute function public.hub_state_keep();
