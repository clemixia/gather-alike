begin;

create table if not exists public.tooly_call_rooms (
  couple_id uuid primary key references public.couples(id) on delete cascade,
  member_ids uuid[] not null,
  room_code text not null unique check (room_code ~ '^[a-f0-9]{32}$')
);

alter table public.tooly_call_rooms enable row level security;
revoke all on public.tooly_call_rooms from public, anon, authenticated;

create or replace function public.get_tooly_call_room(p_couple_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  members uuid[];
  code text;
begin
  select array_agg(user_id order by user_id)
  into members
  from public.couple_members
  where couple_id = p_couple_id;

  if caller_id is null or members is null or cardinality(members) <> 2
    or not (caller_id = any(members)) then
    raise exception 'Only members of a paired home can open this call' using errcode = '42501';
  end if;

  insert into public.tooly_call_rooms as room (couple_id, member_ids, room_code)
  values (p_couple_id, members, replace(gen_random_uuid()::text, '-', ''))
  on conflict (couple_id) do update
    set member_ids = excluded.member_ids,
        room_code = case when room.member_ids = excluded.member_ids
          then room.room_code else excluded.room_code end
  returning room.room_code into code;

  return code;
end;
$$;

revoke all on function public.get_tooly_call_room(uuid) from public, anon, authenticated;
grant execute on function public.get_tooly_call_room(uuid) to authenticated;

commit;
