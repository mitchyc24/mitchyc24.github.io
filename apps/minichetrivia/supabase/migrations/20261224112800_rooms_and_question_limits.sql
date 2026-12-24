create table public.rooms (
  code text primary key,
  secret uuid not null default gen_random_uuid(),
  questions int not null default 0,
  created_at timestamptz not null default now()
);
create table public.daily_usage (
  day date primary key,
  rooms int not null default 0,
  questions int not null default 0
);
-- RLS on with no policies: only the server function (secret key) can touch these.
alter table public.rooms enable row level security;
alter table public.daily_usage enable row level security;
revoke all on public.rooms, public.daily_usage from anon, authenticated;
grant select, insert, update, delete on public.rooms, public.daily_usage to service_role;

create function public.open_room(p_code text) returns text
language plpgsql set search_path = '' as $$
declare s uuid; n int;
begin
  delete from public.rooms where created_at < now() - interval '2 days';
  insert into public.rooms(code) values (p_code) on conflict do nothing returning secret into s;
  if s is null then return 'taken'; end if;
  insert into public.daily_usage(day, rooms) values (current_date, 1)
    on conflict (day) do update set rooms = public.daily_usage.rooms + 1 returning rooms into n;
  if n > 300 then
    delete from public.rooms where code = p_code;
    return 'day_limit';
  end if;
  return s::text;
end $$;

-- Reserve p_n questions before any are written, so limits hold under parallel calls.
create function public.take_questions(p_code text, p_secret uuid, p_n int) returns text
language plpgsql set search_path = '' as $$
declare q int;
begin
  select questions into q from public.rooms where code = p_code and secret = p_secret for update;
  if q is null then return 'no_room'; end if;
  if q + p_n > 500 then return 'room_limit'; end if;
  insert into public.daily_usage(day) values (current_date) on conflict do nothing;
  update public.daily_usage set questions = questions + p_n
    where day = current_date and questions + p_n <= 1500;
  if not found then return 'day_limit'; end if;
  update public.rooms set questions = q + p_n where code = p_code;
  return 'ok';
end $$;
revoke all on function public.open_room(text), public.take_questions(text, uuid, int) from public, anon, authenticated;
grant execute on function public.open_room(text), public.take_questions(text, uuid, int) to service_role;;
