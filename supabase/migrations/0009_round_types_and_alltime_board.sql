-- 0009_round_types_and_alltime_board.sql
--
-- Three things, all safe to run on the live database and safe to re-run:
--
--  1. ROUND LENGTHS. Every pool is now a Speed (8), Regular (15) or Advanced
--     (20) round. Existing pools and older app builds keep working: they get
--     the Speed default, which is the 8-question game that has always existed.
--
--  2. LOBBY HOUSEKEEPING for automatic pool pairing (no more pool codes).
--     Players in a lobby "ping" every few seconds; anyone who closes the tab
--     drops out after 20 seconds, so nobody is matched with a ghost.
--
--  3. THE ALL-TIME BOARD for solo play, one board per round length.
--     It goes live at the moment stored in app_settings (key
--     'alltime_launch_at', currently 14 Jan 2027, 12:00 AM Mountain Time).
--     Only solo games that finish at or after that moment are counted.
--
-- NOTE: the repo has no 0004 file (pool sizes and the open_pools view were
-- added by hand earlier). The first statement below is a harmless
-- "add it if it isn't there" so a fresh database also works.

-- ---------- 1. Round lengths ------------------------------------------

alter table pools add column if not exists max_players int not null default 6;

alter table pools add column if not exists round_type text not null default 'speed';
alter table pools add column if not exists total_rounds int not null default 8;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pools_round_type_check') then
    alter table pools add constraint pools_round_type_check check (
      (round_type = 'speed'    and total_rounds = 8) or
      (round_type = 'regular'  and total_rounds = 15) or
      (round_type = 'advanced' and total_rounds = 20)
    );
  end if;
end $$;

-- ---------- 2. Lobby housekeeping -------------------------------------

alter table players add column if not exists last_seen timestamptz not null default now();

-- Pools someone can still join: waiting, has room, and has at least one
-- player who is actually still there. Includes the round length so pairing
-- only ever puts people in the same kind of round.
drop view if exists open_pools;
create view open_pools as
  select
    p.id,
    p.code,
    p.max_players,
    p.created_at,
    p.round_type,
    p.total_rounds,
    count(pl.id)::int as player_count
  from pools p
  join players pl
    on pl.pool_id = p.id
   and pl.last_seen > now() - interval '20 seconds'
  where p.status = 'waiting'
    and p.max_players > 1
    and p.created_at > now() - interval '1 hour'
  group by p.id
  having count(pl.id) < p.max_players;

grant select on open_pools to anon, authenticated;

-- "I'm still in the lobby." Also sweeps out players who went quiet, and
-- closes a lobby that ends up empty.
create or replace function lobby_ping(p_pool_id uuid, p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update players set last_seen = now()
   where id = p_player_id and pool_id = p_pool_id;

  if exists (select 1 from pools where id = p_pool_id and status = 'waiting') then
    delete from players
     where pool_id = p_pool_id
       and id <> p_player_id
       and last_seen < now() - interval '20 seconds';

    if not exists (select 1 from players where pool_id = p_pool_id) then
      update pools set status = 'finished' where id = p_pool_id;
    end if;
  end if;
end;
$$;

-- Back out of a lobby. Refused once the game has started.
create or replace function leave_lobby(p_pool_id uuid, p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from pools where id = p_pool_id and status = 'waiting') then
    return;
  end if;

  delete from players where id = p_player_id and pool_id = p_pool_id;

  if not exists (select 1 from players where pool_id = p_pool_id) then
    update pools set status = 'finished' where id = p_pool_id;
  end if;
end;
$$;

grant execute on function lobby_ping(uuid, uuid) to anon, authenticated;
grant execute on function leave_lobby(uuid, uuid) to anon, authenticated;

-- ---------- 3. All-time board -----------------------------------------

create table if not exists app_settings (
  key   text primary key,
  value text not null
);
alter table app_settings enable row level security;   -- no policies: the app can't read or change it directly

-- To move the launch, edit this value in Supabase > Table Editor > app_settings.
insert into app_settings (key, value)
values ('alltime_launch_at', '2027-01-14 00:00:00-07')   -- 12:00 AM Mountain (MST)
on conflict (key) do nothing;

create or replace function alltime_launch()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select value::timestamptz from app_settings where key = 'alltime_launch_at'),
                  '2027-01-14 00:00:00-07'::timestamptz);
$$;

-- One row per finished solo game. Players can't write here: rows are only
-- created by record_solo_score() below, which works the score out itself.
create table if not exists alltime_scores (
  id           uuid primary key default gen_random_uuid(),
  pool_id      uuid not null unique,
  display_name text not null,
  round_type   text not null check (round_type in ('speed', 'regular', 'advanced')),
  total_rounds int  not null,
  score        int  not null,
  correct      int  not null,
  played_at    timestamptz not null default now(),
  hidden       boolean not null default false   -- tick this in the Table Editor to remove an entry (e.g. a rude name)
);
alter table alltime_scores enable row level security;

create index if not exists alltime_scores_rank_idx
  on alltime_scores (round_type, score desc, correct desc, played_at);

-- Called when a solo game ends (safe to call again: it only counts once).
-- The score is added up here from the stored answers, never taken from the
-- browser, and a game only counts if it really was a complete, normal game.
create or replace function record_solo_score(p_pool_id uuid, p_player_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  po pools;
  pl players;
  v_rounds int;
  v_distinct int;
  v_longest numeric;
  v_last_end timestamptz;
  v_last_answered boolean;
  v_score int;
  v_correct int;
begin
  select * into po from pools where id = p_pool_id;
  if not found then return jsonb_build_object('recorded', false, 'reason', 'no_pool'); end if;
  if po.max_players <> 1 then return jsonb_build_object('recorded', false, 'reason', 'not_solo'); end if;

  select * into pl from players where id = p_player_id and pool_id = p_pool_id;
  if not found then return jsonb_build_object('recorded', false, 'reason', 'no_player'); end if;

  if now() < alltime_launch() then return jsonb_build_object('recorded', false, 'reason', 'not_live'); end if;

  if exists (select 1 from alltime_scores where pool_id = p_pool_id) then
    return jsonb_build_object('recorded', true, 'reason', 'already');
  end if;

  -- a complete game: every round exists, each with a different question and a normal-length clock
  select count(*), count(distinct question_id), max(extract(epoch from (ends_at - started_at)))
    into v_rounds, v_distinct, v_longest
    from rounds where pool_id = p_pool_id;

  if v_rounds <> po.total_rounds or v_distinct <> v_rounds then
    return jsonb_build_object('recorded', false, 'reason', 'incomplete');
  end if;
  if v_longest > 21 then
    return jsonb_build_object('recorded', false, 'reason', 'invalid');
  end if;

  -- ... and the last question is finished (answered, or its clock has run out)
  select r.ends_at,
         exists (select 1 from answers a where a.round_id = r.id and a.player_id = p_player_id)
    into v_last_end, v_last_answered
    from rounds r
   where r.pool_id = p_pool_id and r.round_number = po.total_rounds;

  if not (v_last_answered or now() >= v_last_end) then
    return jsonb_build_object('recorded', false, 'reason', 'incomplete');
  end if;

  select coalesce(sum(a.points_awarded), 0), count(*) filter (where a.is_correct)
    into v_score, v_correct
    from answers a
    join rounds r on r.id = a.round_id
   where r.pool_id = p_pool_id and a.player_id = p_player_id;

  insert into alltime_scores (pool_id, display_name, round_type, total_rounds, score, correct)
  values (p_pool_id, left(pl.display_name, 24), po.round_type, po.total_rounds, v_score, v_correct)
  on conflict (pool_id) do nothing;

  return jsonb_build_object('recorded', true, 'reason', 'ok');
end;
$$;

-- What the board screen shows, for one round length:
--   live        false until launch (then the screen shows the opening date)
--   rounds_played / rounds_played_all / top_score / average_score
--   top         the best scores, rank 1 first
--   me          this player's rank, score and how many others are ranked
-- Ranking: higher score first; ties go to more correct answers, then to
-- whoever got there first.
create or replace function alltime_board(
  p_round_type text,
  p_pool_id uuid default null,
  p_limit int default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_launch timestamptz := alltime_launch();
  v_limit int := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_played int;
  v_played_all int;
  v_top int;
  v_avg int;
  v_ranked int;
  v_list jsonb;
  v_me jsonb;
begin
  if p_round_type not in ('speed', 'regular', 'advanced') then
    raise exception 'Unknown round type';
  end if;

  if now() < v_launch then
    return jsonb_build_object('live', false, 'launch_at', v_launch, 'round_type', p_round_type);
  end if;

  select count(*) into v_played from alltime_scores where round_type = p_round_type;
  select count(*) into v_played_all from alltime_scores;
  select max(score), round(avg(score))::int, count(*)
    into v_top, v_avg, v_ranked
    from alltime_scores where round_type = p_round_type and not hidden;

  with ranked as (
    select s.*, row_number() over (order by s.score desc, s.correct desc, s.played_at, s.id) as rn
      from alltime_scores s
     where s.round_type = p_round_type and not s.hidden
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object(
                'rank', rn, 'name', display_name, 'score', score, 'correct', correct,
                'played_at', played_at, 'me', pool_id is not distinct from p_pool_id) order by rn)
                from ranked where rn <= v_limit), '[]'::jsonb),
    (select jsonb_build_object('rank', rn, 'name', display_name, 'score', score, 'correct', correct,
                               'total_rounds', total_rounds, 'ranked', v_ranked)
       from ranked where pool_id = p_pool_id)
    into v_list, v_me;

  return jsonb_build_object(
    'live', true,
    'launch_at', v_launch,
    'round_type', p_round_type,
    'rounds_played', v_played,
    'rounds_played_all', v_played_all,
    'top_score', coalesce(v_top, 0),
    'average_score', coalesce(v_avg, 0),
    'ranked', v_ranked,
    'top', v_list,
    'me', v_me
  );
end;
$$;

grant execute on function record_solo_score(uuid, uuid) to anon, authenticated;
grant execute on function alltime_board(text, uuid, int) to anon, authenticated;
