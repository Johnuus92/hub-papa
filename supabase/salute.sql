-- Sezione Salute (sito e app iPhone). Si può rieseguire: non cancella dati.
-- Ognuno vede solo i propri dati. Le fonti:
--  • Whoop e Garmin: il server li legge con il collegamento dell'utente (chiavi cifrate con HUB_SECRET);
--  • Apple Salute (Comando Rapido) e Android (Health Connect): il telefono li manda con un codice personale.

-- Un valore di salute: di norma uno al giorno per misura e fonte (es. passi del 17/12 da Garmin).
-- «k» distingue più valori nello stesso giorno (allenamenti, misurazioni della pressione).
create table if not exists public.health_samples (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('apple', 'android', 'whoop', 'garmin', 'manuale')),
  metric text not null check (length(metric) between 1 and 40),
  day date not null,
  k text not null default '',
  value double precision,
  at timestamptz,
  meta jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, source, metric, day, k)
);
create index if not exists health_samples_day on public.health_samples (user_id, day desc);
alter table public.health_samples enable row level security;
drop policy if exists "I miei dati di salute" on public.health_samples;
create policy "I miei dati di salute" on public.health_samples for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Collegamenti Whoop e Garmin (segreti cifrati dal server) e stato dell'ultimo aggiornamento.
create table if not exists public.health_links (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null check (provider in ('whoop', 'garmin')),
  secret_enc text,
  oauth_state text unique,
  state_expires timestamptz,
  label text,
  synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  primary key (user_id, provider)
);
alter table public.health_links enable row level security;
drop policy if exists "I miei collegamenti salute" on public.health_links;
create policy "I miei collegamenti salute" on public.health_links for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Fine del collegamento Whoop: il ritorno da Whoop porta lo «state» (casuale, valido 20 minuti) che indica l'utente.
-- Serve perché sull'iPhone il ritorno si apre in Safari, dove l'utente può non essere connesso.
create or replace function public.health_oauth_finish(p_state text, p_secret_enc text, p_label text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if length(coalesce(p_state, '')) < 32 or length(coalesce(p_secret_enc, '')) < 20 then return false; end if;
  update public.health_links
     set secret_enc = p_secret_enc, label = left(p_label, 120), oauth_state = null, state_expires = null, last_error = null, synced_at = null
   where oauth_state = p_state and state_expires > now();
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.health_oauth_finish(text, text, text) from public;
grant execute on function public.health_oauth_finish(text, text, text) to anon, authenticated;

-- Codice personale per i telefoni (Comando Rapido su iPhone, app Android). Si salva solo l'impronta.
create table if not exists public.health_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used timestamptz,
  last_report jsonb
);
alter table public.health_codes enable row level security;
drop policy if exists "Il mio codice salute" on public.health_codes;
create policy "Il mio codice salute" on public.health_codes for select to authenticated using (auth.uid() = user_id);

-- Crea (o cambia) il codice: lo restituisce una volta sola, in chiaro.
create or replace function public.health_new_code()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  -- niente lettere che si confondono (0/O, 1/l/I)
  select string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz', 1 + (get_byte(b, i) % 31), 1), '')
    into c from (select extensions.gen_random_bytes(20) b) x, generate_series(0, 19) i;
  insert into public.health_codes (user_id, code_hash) values (auth.uid(), encode(extensions.digest(c, 'sha256'), 'hex'))
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now(), last_used = null, last_report = null;
  return c;
end $$;
revoke all on function public.health_new_code() from public;
grant execute on function public.health_new_code() to authenticated;

-- Riceve i dati da un telefono. p_rows: [{metric, day, k?, value, at?, meta?}], al massimo 3000 righe.
-- p_report: riepilogo dell'invio (righe lette, tipi non riconosciuti) da mostrare nella pagina Salute.
create or replace function public.health_ingest(p_code text, p_source text, p_rows jsonb, p_report jsonb default null)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid; n int;
begin
  if p_source not in ('apple', 'android') then raise exception 'Fonte non valida'; end if;
  select user_id into uid from public.health_codes where code_hash = encode(extensions.digest(lower(trim(coalesce(p_code, ''))), 'sha256'), 'hex');
  if uid is null then raise exception 'Codice non valido'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 3000 then raise exception 'Dati non validi'; end if;
  insert into public.health_samples (user_id, source, metric, day, k, value, at, meta, updated_at)
  select distinct on (r->>'metric', (r->>'day')::date, coalesce(r->>'k', ''))
         uid, p_source, left(r->>'metric', 40), (r->>'day')::date, left(coalesce(r->>'k', ''), 80),
         (r->>'value')::double precision, (r->>'at')::timestamptz, r->'meta', now()
    from jsonb_array_elements(p_rows) r
   where r->>'metric' is not null and r->>'day' is not null
  on conflict (user_id, source, metric, day, k) do update
    set value = excluded.value, at = excluded.at, meta = excluded.meta, updated_at = now();
  get diagnostics n = row_count;
  update public.health_codes set last_used = now(), last_report = coalesce(p_report, '{}'::jsonb) || jsonb_build_object('source', p_source, 'saved', n, 'at', now())
   where user_id = uid;
  return n;
end $$;
revoke all on function public.health_ingest(text, text, jsonb, jsonb) from public;
grant execute on function public.health_ingest(text, text, jsonb, jsonb) to anon, authenticated;
