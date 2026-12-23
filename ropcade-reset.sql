-- Run in Supabase SQL Editor. This prepares (or rotates) a reset key without deleting scores.
begin;
create schema if not exists ropcade_private;
revoke all on schema ropcade_private from public, anon, authenticated;
create table if not exists ropcade_private.reset_access (
  id boolean primary key check (id),
  key_hash bytea not null
);
alter table ropcade_private.reset_access enable row level security;
revoke all on table ropcade_private.reset_access from public, anon, authenticated;

create or replace function public.ropcade_reset_scores(p_reset_key text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  deleted_count integer;
begin
  if p_reset_key is null or pg_catalog.octet_length(p_reset_key) <> 82
     or not exists (
       select 1 from ropcade_private.reset_access
       where id and key_hash = pg_catalog.sha256(pg_catalog.convert_to(p_reset_key, 'UTF8'))
     ) then
    raise exception 'Unauthorized reset' using errcode = '42501';
  end if;
  delete from public.ropcade_scores where name_key is not null;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function public.ropcade_reset_scores(text) from public, anon, authenticated;
grant execute on function public.ropcade_reset_scores(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;

-- Save only the returned reset_key privately. Running again rotates it.
with new_key as materialized (
  select 'rop_reset_' || pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text as secret
), saved as (
  insert into ropcade_private.reset_access(id,key_hash)
  select true, pg_catalog.sha256(pg_catalog.convert_to(secret,'UTF8')) from new_key
  on conflict (id) do update set key_hash=excluded.key_hash
  returning id
)
select secret as reset_key from new_key cross join saved;
