begin;

create table if not exists public.room_lights (
  house_id uuid not null references public.house_worlds(id) on delete cascade,
  room_id text not null check (char_length(room_id) between 1 and 64),
  is_on boolean not null default true,
  revision bigint not null default 1,
  primary key (house_id, room_id)
);

alter table public.room_lights enable row level security;

revoke all on table public.room_lights from public, anon, authenticated;
grant select on table public.room_lights to authenticated;

drop policy if exists room_lights_select_member on public.room_lights;
create policy room_lights_select_member
on public.room_lights
for select
to authenticated
using (public.is_house_member(house_id));

create or replace function public.set_room_light(
  p_house_id uuid,
  p_room_id text,
  p_is_on boolean
)
returns setof public.room_lights
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_house_member(p_house_id) then
    raise exception 'Only house members can change its lights.' using errcode = '42501';
  end if;

  return query
  insert into public.room_lights as light (house_id, room_id, is_on)
  values (p_house_id, p_room_id, p_is_on)
  on conflict (house_id, room_id) do update
  set is_on = excluded.is_on,
      revision = light.revision + 1
  returning light.*;
end;
$$;

revoke all on function public.set_room_light(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.set_room_light(uuid, text, boolean) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_lights'
  ) then
    alter publication supabase_realtime add table public.room_lights;
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
