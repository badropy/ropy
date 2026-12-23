-- Run once in the SQL editor of a dedicated ROPCADE Supabase project.
-- Browser clients may only call two small RPCs; the table itself is not writable/readable by visitors.
begin;
create table if not exists public.ropcade_scores (
  name_key text primary key,
  nickname text not null check (char_length(nickname) between 1 and 20),
  best_score integer not null check (best_score between 1 and 10000000),
  achieved_at timestamptz not null default now()
);
alter table public.ropcade_scores enable row level security;
revoke all on table public.ropcade_scores from public, anon, authenticated;
create or replace function public.ropcade_leaderboard()
returns table(nickname text, score integer)
language sql stable security definer set search_path = '' as $$
  select s.nickname, s.best_score from public.ropcade_scores as s
  order by s.best_score desc, s.achieved_at asc, s.name_key asc limit 50;
$$;
create or replace function public.ropcade_submit_score(p_nickname text, p_score integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n text := normalize(btrim(p_nickname), NFC);
begin
  if n is null or char_length(n) not between 1 and 20 or n ~ '[[:cntrl:]]'
     or p_score is null or p_score not between 1 and 10000000 then
    raise exception 'Invalid nickname or score' using errcode = '22023';
  end if;
  insert into public.ropcade_scores as s(name_key,nickname,best_score)
  values (lower(n),n,p_score)
  on conflict (name_key) do update set
    nickname=excluded.nickname,
    best_score=excluded.best_score,
    achieved_at=pg_catalog.now()
  where excluded.best_score > s.best_score;
end;
$$;
revoke all on function public.ropcade_leaderboard() from public, anon, authenticated;
revoke all on function public.ropcade_submit_score(text,integer) from public, anon, authenticated;
grant execute on function public.ropcade_leaderboard() to anon, authenticated;
grant execute on function public.ropcade_submit_score(text,integer) to anon, authenticated;
commit;
