-- Quiz de party de Noël 2026 : la base de données des parties jouées avec les téléphones (Supabase, Postgres).
--
-- La partie vit ici, pas dans le navigateur qui l'affiche : n'importe quel navigateur qui a le lien de
-- l'animateur peut servir d'écran ou de télécommande, et les téléphones des joueurs y envoient leurs réponses.
--
-- Rien n'est lisible ni modifiable directement : les tables sont fermées (RLS sans aucune règle), et tout
-- passe par les fonctions ci-dessous, appelées avec la clé publique.
--   animateur : quiz_open, quiz_save, quiz_load, quiz_host_state (il faut la clé secrète de la salle)
--   joueur    : quiz_join, quiz_answer, quiz_peek (il faut le secret du joueur, gardé dans son téléphone)
--
-- Ce fichier est la copie de référence de ce qui est installé dans le projet Supabase ; l'appliquer
-- deux fois ne casse rien.

create table if not exists public.quiz_rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  view jsonb not null default '{}'::jsonb,          -- ce que les téléphones affichent (jamais la bonne réponse avant la révélation)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.quiz_room_secrets (
  code text primary key references public.quiz_rooms (code) on delete cascade,
  key_hash text not null,                           -- empreinte de la clé de l'animateur
  game jsonb not null default '{}'::jsonb           -- la partie complète : paquet de cartes, position, pointage
);
create table if not exists public.quiz_players (
  room text not null references public.quiz_rooms (code) on delete cascade,
  id text not null,                                 -- empreinte du secret du joueur : son identifiant public
  name text not null,
  avatar text not null,
  joined_at timestamptz not null default now(),
  primary key (room, id)
);
create table if not exists public.quiz_answers (
  room text not null,
  qkey text not null,                               -- « manche-question », par exemple 0-3
  player text not null,
  k smallint not null check (k between 0 and 3),    -- le choix affiché : 0 = A … 3 = D
  at timestamptz not null default now(),
  primary key (room, qkey, player),
  foreign key (room, player) references public.quiz_players (room, id) on delete cascade
);

alter table public.quiz_rooms enable row level security;
alter table public.quiz_room_secrets enable row level security;
alter table public.quiz_players enable row level security;
alter table public.quiz_answers enable row level security;
revoke all on public.quiz_rooms, public.quiz_room_secrets, public.quiz_players, public.quiz_answers from anon, authenticated;

create or replace function public.quiz__hash(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

create or replace function public.quiz__is_host(p_code text, p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quiz_room_secrets s where s.code = p_code and s.key_hash = public.quiz__hash(p_key))
$$;

-- Ouvre une salle. Retourne 'ok', ou 'taken' si le code appartient déjà à une autre partie.
create or replace function public.quiz_open(p_code text, p_key text, p_game jsonb, p_view jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_code !~ '^[A-Z]{4}$' or length(coalesce(p_key, '')) < 16 then raise exception 'bad request'; end if;
  if octet_length(p_game::text) > 400000 or octet_length(p_view::text) > 40000 then raise exception 'too big'; end if;
  delete from public.quiz_rooms where updated_at < now() - interval '3 days';   -- le ménage des vieilles parties
  if exists (select 1 from public.quiz_rooms where code = p_code) then
    if not public.quiz__is_host(p_code, p_key) then return 'taken'; end if;
    update public.quiz_rooms set view = p_view, updated_at = now() where code = p_code;
    update public.quiz_room_secrets set game = p_game where code = p_code;
    return 'ok';
  end if;
  insert into public.quiz_rooms (code, view) values (p_code, p_view);
  insert into public.quiz_room_secrets (code, key_hash, game) values (p_code, public.quiz__hash(p_key), p_game);
  return 'ok';
end $$;

-- Enregistre la partie et ce que voient les téléphones. Faux si la clé n'est pas la bonne.
create or replace function public.quiz_save(p_code text, p_key text, p_game jsonb, p_view jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if octet_length(p_game::text) > 400000 or octet_length(p_view::text) > 40000 then raise exception 'too big'; end if;
  if not public.quiz__is_host(p_code, p_key) then return false; end if;
  update public.quiz_rooms set view = p_view, updated_at = now() where code = p_code;
  update public.quiz_room_secrets set game = p_game where code = p_code;
  return true;
end $$;

-- La partie complète, pour la reprendre sur un autre appareil.
create or replace function public.quiz_load(p_code text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select s.game from public.quiz_room_secrets s where s.code = p_code and s.key_hash = public.quiz__hash(p_key)
$$;

-- Les joueurs et toutes leurs réponses, pour l'animateur.
create or replace function public.quiz_host_state(p_code text, p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.quiz__is_host(p_code, p_key) then return null; end if;
  return jsonb_build_object(
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar) order by p.joined_at, p.id)
                         from public.quiz_players p where p.room = p_code), '[]'::jsonb),
    'answers', coalesce((select jsonb_object_agg(x.qkey, x.picks)
                         from (select a.qkey, jsonb_object_agg(a.player, a.k) as picks from public.quiz_answers a where a.room = p_code group by a.qkey) x), '{}'::jsonb)
  );
end $$;

-- Un joueur entre dans la salle, ou change de nom et d'avatar. Nul si la salle n'existe pas.
create or replace function public.quiz_join(p_code text, p_pid text, p_name text, p_avatar text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := public.quiz__hash(p_pid);
  v_name text := left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 16);
  v_view jsonb;
begin
  if length(coalesce(p_pid, '')) < 16 or length(coalesce(p_avatar, '')) not between 1 and 8 then raise exception 'bad request'; end if;
  select view into v_view from public.quiz_rooms where code = p_code;
  if not found then return null; end if;
  if v_name = '' then v_name := 'Joueur'; end if;
  if not exists (select 1 from public.quiz_players where room = p_code and id = v_id)
     and (select count(*) from public.quiz_players where room = p_code) >= 40 then
    return jsonb_build_object('error', 'full');
  end if;
  insert into public.quiz_players (room, id, name, avatar) values (p_code, v_id, v_name, p_avatar)
    on conflict (room, id) do update set name = excluded.name, avatar = excluded.avatar;
  return jsonb_build_object('id', v_id, 'name', v_name, 'view', v_view);
end $$;

-- Un joueur répond à la question en cours. La première réponse compte ; retourne celle qui est retenue.
create or replace function public.quiz_answer(p_code text, p_pid text, p_qkey text, p_k int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := public.quiz__hash(p_pid);
  v_view jsonb;
  v_k int;
begin
  if p_k is null or p_k not between 0 and 3 then raise exception 'bad request'; end if;
  select view into v_view from public.quiz_rooms where code = p_code;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  if not exists (select 1 from public.quiz_players where room = p_code and id = v_id) then return jsonb_build_object('error', 'unknown'); end if;
  select k into v_k from public.quiz_answers where room = p_code and qkey = p_qkey and player = v_id;
  if found then return jsonb_build_object('k', v_k); end if;
  if v_view ->> 'phase' is distinct from 'question' or v_view ->> 'key' is distinct from p_qkey or coalesce((v_view ->> 'locked')::boolean, false) then
    return jsonb_build_object('error', 'closed');
  end if;
  insert into public.quiz_answers (room, qkey, player, k) values (p_code, p_qkey, v_id, p_k) on conflict do nothing;
  select k into v_k from public.quiz_answers where room = p_code and qkey = p_qkey and player = v_id;
  return jsonb_build_object('k', v_k);
end $$;

-- Ce que le téléphone doit afficher, et sa réponse à la question en cours s'il en a donné une.
create or replace function public.quiz_peek(p_code text, p_pid text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id text := public.quiz__hash(p_pid);
  v_view jsonb;
begin
  select view into v_view from public.quiz_rooms where code = p_code;
  if not found then return null; end if;
  return jsonb_build_object(
    'view', v_view,
    'known', exists (select 1 from public.quiz_players where room = p_code and id = v_id),
    'pick', (select a.k from public.quiz_answers a where a.room = p_code and a.player = v_id and a.qkey = v_view ->> 'key')
  );
end $$;

revoke all on function public.quiz__hash(text), public.quiz__is_host(text, text) from public, anon, authenticated;
revoke all on function public.quiz_open(text, text, jsonb, jsonb), public.quiz_save(text, text, jsonb, jsonb), public.quiz_load(text, text),
  public.quiz_host_state(text, text), public.quiz_join(text, text, text, text), public.quiz_answer(text, text, text, int), public.quiz_peek(text, text) from public;
grant execute on function public.quiz_open(text, text, jsonb, jsonb), public.quiz_save(text, text, jsonb, jsonb), public.quiz_load(text, text),
  public.quiz_host_state(text, text), public.quiz_join(text, text, text, text), public.quiz_answer(text, text, text, int), public.quiz_peek(text, text) to anon, authenticated;
