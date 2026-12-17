-- Notifiche push dell'app iPhone (anche ad app chiusa). Si può rieseguire: non cancella dati.
-- Ogni minuto pg_cron chiama /api/push/tick dell'app iPhone con un segreto che resta nel database:
-- l'app legge, con quel segreto, iscrizioni e dati, calcola cosa avvisare e spedisce le notifiche.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  url text not null default 'https://hub-papa-mobile.vercel.app/api/push/tick',
  enabled boolean not null default false,
  vapid_public text,
  vapid_private text,
  subject text not null default 'https://hub-papa-mobile.vercel.app',
  chat_cursor bigint not null default 0,
  chess_cursor timestamptz not null default now(),
  list_cursor timestamptz not null default now(),
  live jsonb not null default '{}',
  media_at timestamptz
);
insert into public.push_config (id) values (1) on conflict do nothing;
update public.push_config set chat_cursor = coalesce((select max(id) from public.chat_messages), 0) where chat_cursor = 0;
alter table public.push_config enable row level security; -- nessuna regola: solo le funzioni qui sotto la leggono
revoke all on public.push_config from anon, authenticated;

-- Un iPhone (o un altro dispositivo) iscritto alle notifiche, con le categorie scelte
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  prefs jsonb not null default '{}',
  device text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_ok timestamptz,
  fails int not null default 0
);
alter table public.push_subs enable row level security;
drop policy if exists "Le mie iscrizioni" on public.push_subs;
create policy "Le mie iscrizioni" on public.push_subs for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Notifiche già spedite (per non mandarle due volte)
create table if not exists public.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- Lista della spesa: chi ha aggiunto l'articolo (per avvisare gli altri)
alter table public.hub_list_items add column if not exists added_uid uuid default auth.uid();

-- Iscrive questo dispositivo (se era di un altro utente, passa a chi è connesso ora)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  insert into push_subs (endpoint, user_id, p256dh, auth, prefs, device)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, coalesce(p_prefs, '{}'), coalesce(p_device, ''))
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
    prefs = excluded.prefs, device = excluded.device, updated_at = now(), fails = 0;
end $$;
revoke all on function public.push_subscribe(text, text, text, jsonb, text) from public;
grant execute on function public.push_subscribe(text, text, text, jsonb, text) to authenticated;

-- Chiave pubblica per iscriversi (la crea l'app al primo giro)
create or replace function public.push_public_key()
returns text language sql security definer stable set search_path = public as $$
  select vapid_public from push_config where id = 1;
$$;
grant execute on function public.push_public_key() to anon, authenticated;

-- Chiama l'app iPhone (dal cron ogni minuto, o subito per una prova)
create or replace function public.push_fire(p_body jsonb default '{}')
returns void language plpgsql security definer set search_path = public, extensions as $$
declare c push_config;
begin
  select * into c from push_config where id = 1;
  if not found or (not c.enabled and p_body = '{}'::jsonb) then return; end if;
  perform net.http_post(
    url := c.url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
    timeout_milliseconds := 55000
  );
end $$;
revoke all on function public.push_fire(jsonb) from public, anon, authenticated;

-- «Manda una notifica di prova» dall'app
create or replace function public.push_test()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  perform push_fire(jsonb_build_object('test', auth.uid()));
end $$;
revoke all on function public.push_test() from public;
grant execute on function public.push_test() to authenticated;

-- Tutto ciò che serve all'app per decidere cosa avvisare
create or replace function public.push_tick(p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c push_config;
begin
  select * into c from push_config where id = 1;
  if c.secret is distinct from p_secret then raise exception 'non autorizzato'; end if;
  return jsonb_build_object(
    'now', now(),
    'vapid', jsonb_build_object('public', c.vapid_public, 'private', c.vapid_private, 'subject', c.subject),
    'live', c.live,
    'media_at', c.media_at,
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'user_id', s.user_id, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'fails', s.fails)), '[]') from push_subs s),
    'states', (select coalesce(jsonb_object_agg(h.user_id, h.state), '{}') from hub_state h where h.user_id in (select user_id from push_subs)),
    'sent', (select coalesce(jsonb_agg(p.user_id::text || '|' || p.key), '[]') from push_sent p where p.sent_at > now() - interval '45 days' and p.user_id in (select user_id from push_subs)),
    'names', (select coalesce(jsonb_object_agg(p.user_id, p.name), '{}') from hub_profiles p),
    'chat', (select coalesce(jsonb_agg(m order by m.id), '[]') from (
      select id, room, user_id, name, body from chat_messages
      where id > c.chat_cursor and created_at > now() - interval '15 minutes' order by id limit 100) m),
    'chat_max', (select coalesce(max(id), c.chat_cursor) from chat_messages),
    'chess', (select coalesce(jsonb_agg(g), '[]') from (
      select id, white, black, created_by, status, fen, cardinality(moves) as n, result from chess_games
      where updated_at > c.chess_cursor and updated_at > now() - interval '15 minutes' limit 100) g),
    'items', (select coalesce(jsonb_agg(i), '[]') from (
      select it.id, it.text, it.qty, it.added_by, it.added_uid, l.title, l.owner, l.members from hub_list_items it join hub_lists l on l.id = it.list_id
      where it.created_at > c.list_cursor and it.created_at > now() - interval '15 minutes' and it.bring_uuid is null and it.added_uid is not null limit 200) i)
  );
end $$;
revoke all on function public.push_tick(text) from public;
grant execute on function public.push_tick(text) to anon, authenticated;

-- Esito del giro: notifiche spedite, dispositivi non più validi, segnalibri aggiornati
create or replace function public.push_done(p_secret text, p_sent jsonb, p_ok text[], p_dead text[], p_failed text[], p_state jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare c push_config;
begin
  select * into c from push_config where id = 1;
  if c.secret is distinct from p_secret then raise exception 'non autorizzato'; end if;
  insert into push_sent (user_id, key)
    select (x->>'u')::uuid, x->>'k' from jsonb_array_elements(coalesce(p_sent, '[]')) x
    on conflict do nothing;
  update push_subs set last_ok = now(), fails = 0 where endpoint = any (coalesce(p_ok, '{}'));
  update push_subs set fails = fails + 1 where endpoint = any (coalesce(p_failed, '{}'));
  delete from push_subs where endpoint = any (coalesce(p_dead, '{}')) or fails > 50;
  delete from push_sent where sent_at < now() - interval '60 days';
  update push_config set
    chat_cursor = coalesce((p_state->>'chat_cursor')::bigint, chat_cursor),
    chess_cursor = coalesce((p_state->>'chess_cursor')::timestamptz, chess_cursor),
    list_cursor = coalesce((p_state->>'list_cursor')::timestamptz, list_cursor),
    live = coalesce(p_state->'live', live),
    media_at = coalesce((p_state->>'media_at')::timestamptz, media_at),
    vapid_public = coalesce(vapid_public, p_state->>'vapid_public'),
    vapid_private = coalesce(vapid_private, p_state->>'vapid_private')
  where id = 1;
end $$;
revoke all on function public.push_done(text, jsonb, text[], text[], text[], jsonb) from public;
grant execute on function public.push_done(text, jsonb, text[], text[], text[], jsonb) to anon, authenticated;

-- Ogni minuto (parte davvero solo con push_config.enabled = true)
do $$ begin
  perform cron.unschedule('hub-push') where exists (select 1 from cron.job where jobname = 'hub-push');
  perform cron.schedule('hub-push', '* * * * *', 'select public.push_fire()');
end $$;

notify pgrst, 'reload schema';
