begin;

create schema if not exists admin_internal;
revoke all on schema admin_internal from public, anon, authenticated;

create table if not exists admin_internal.activity (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  target_id uuid not null,
  action text not null,
  label text not null,
  created_at timestamptz not null default now()
);

create or replace function admin_internal.actor()
returns uuid
language plpgsql stable
set search_path = ''
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Superadmin access is required.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- Supabase Auth provisions the test login. Its profile and activity record are
-- created in the same database transaction as the Auth user.
create or replace function admin_internal.initialize_test_account()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid;
  test_name text;
begin
  if new.raw_app_meta_data -> 'tiny_home_test_account' is distinct from 'true'::jsonb then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb then
    return new;
  end if;

  staff_id := (new.raw_app_meta_data ->> 'test_created_by')::uuid;
  test_name := trim(new.raw_user_meta_data ->> 'display_name');
  if staff_id is null or not exists (select 1 from public.superadmins where user_id = staff_id) then
    raise exception 'Superadmin access is required.' using errcode = '42501';
  end if;
  if new.email is null or new.email !~* '^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.test$'
     or test_name is null or char_length(test_name) not between 1 and 80 then
    raise exception 'A test account needs a display name and a .test email.' using errcode = '22023';
  end if;

  insert into public.profiles (id, display_name) values (new.id, test_name)
    on conflict (id) do update set display_name = excluded.display_name;
  insert into admin_internal.activity (actor_id, target_id, action, label)
    values (staff_id, new.id, 'test_account_created', test_name);
  return new;
end;
$$;

drop trigger if exists initialize_tiny_home_test_account on auth.users;
create trigger initialize_tiny_home_test_account
after insert or update of raw_app_meta_data on auth.users
for each row execute function admin_internal.initialize_test_account();

create or replace function public.admin_test_account_actor()
returns uuid
language sql stable security definer
set search_path = ''
as $$ select admin_internal.actor(); $$;

create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform admin_internal.actor();
  return jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'test_accounts', (select count(*) from auth.users where raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb),
    'couples', (select count(*) from public.couples),
    'open_support', (select count(*) from public.support_submissions where status in ('new', 'in_review')),
    'activity', coalesce((
      select jsonb_agg(to_jsonb(event) order by event.id desc)
      from (select id, action, label, created_at from admin_internal.activity order by id desc limit 10) as event
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_list_accounts(p_search text, p_offset integer, p_tests_only boolean)
returns table (
  id uuid, email text, display_name text, provider text, email_confirmed boolean,
  test_account boolean, created_at timestamptz, last_sign_in_at timestamptz, couple_id uuid, couple_name text
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  term text := lower(left(trim(coalesce(p_search, '')), 254));
begin
  perform admin_internal.actor();
  return query
  select account.id, account.email::text, profile.display_name, account.raw_app_meta_data ->> 'provider',
         account.email_confirmed_at is not null, coalesce(account.raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb, false),
         account.created_at, account.last_sign_in_at, membership.id, membership.name
    from auth.users account
    left join public.profiles profile on profile.id = account.id
    left join lateral (
      select couple.id, couple.name from public.couple_members member
      join public.couples couple on couple.id = member.couple_id
      where member.user_id = account.id order by member.joined_at, couple.id limit 1
    ) membership on true
   where (not coalesce(p_tests_only, false) or account.raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb)
     and (term = '' or strpos(lower(account.email), term) > 0
          or strpos(lower(profile.display_name), term) > 0 or account.id::text = term)
   order by account.created_at desc nulls last, account.id desc
   limit 21 offset greatest(0, coalesce(p_offset, 0));
end;
$$;

create or replace function public.admin_list_couples(p_search text, p_offset integer)
returns table (id uuid, name text, created_at timestamptz, house_id uuid, members jsonb)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  term text := lower(left(trim(coalesce(p_search, '')), 254));
begin
  perform admin_internal.actor();
  return query
  select couple.id, couple.name, couple.created_at, house.id, coalesce(people.members, '[]'::jsonb)
    from public.couples couple
    left join public.house_worlds house on house.couple_id = couple.id
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'id', account.id, 'email', account.email, 'display_name', profile.display_name,
        'test_account', coalesce(account.raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb, false)
      ) order by member.joined_at, account.id) as members,
      bool_or(strpos(lower(account.email), term) > 0 or strpos(lower(profile.display_name), term) > 0) as matches
      from public.couple_members member
      join auth.users account on account.id = member.user_id
      left join public.profiles profile on profile.id = account.id
      where member.couple_id = couple.id
    ) people on true
   where term = '' or strpos(lower(couple.name), term) > 0 or couple.id::text = term or people.matches
   order by couple.created_at desc, couple.id desc
   limit 21 offset greatest(0, coalesce(p_offset, 0));
end;
$$;

create or replace function public.admin_change_display_name(p_user_id uuid, p_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid := admin_internal.actor();
  next_name text := trim(p_name);
begin
  if next_name is null or char_length(next_name) not between 1 and 80 then
    raise exception 'Enter a display name of up to 80 characters.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;

  insert into public.profiles as profile (id, display_name) values (p_user_id, next_name)
    on conflict (id) do update set display_name = excluded.display_name
    where profile.display_name is distinct from excluded.display_name;
  if found then
    insert into admin_internal.activity (actor_id, target_id, action, label)
      values (staff_id, p_user_id, 'display_name_updated', next_name);
  end if;
end;
$$;

create or replace function public.admin_rename_couple(p_couple_id uuid, p_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid := admin_internal.actor();
  next_name text := trim(p_name);
begin
  if next_name is null or char_length(next_name) not between 1 and 80 then
    raise exception 'Enter a home name of up to 80 characters.' using errcode = '22023';
  end if;

  update public.couples set name = next_name where id = p_couple_id and name is distinct from next_name;
  if found then
    insert into admin_internal.activity (actor_id, target_id, action, label)
      values (staff_id, p_couple_id, 'couple_renamed', next_name);
  elsif not exists (select 1 from public.couples where id = p_couple_id) then
    raise exception 'Couple not found.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_create_test_couple(p_name text, p_first_email text, p_second_email text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid := admin_internal.actor();
  home_name text := trim(p_name);
  first_email text := lower(trim(p_first_email));
  second_email text := lower(trim(p_second_email));
  account_ids uuid[];
  new_couple_id uuid;
begin
  if home_name is null or char_length(home_name) not between 1 and 80 then
    raise exception 'Enter a home name of up to 80 characters.' using errcode = '22023';
  end if;
  if first_email is null or second_email is null or first_email = second_email then
    raise exception 'Enter two different test account emails.' using errcode = '22023';
  end if;

  -- Serialize with ordinary membership writes while checking and pairing both accounts.
  lock table public.couple_members in share row exclusive mode;
  select array_agg(id) into account_ids from auth.users
    where lower(email) in (first_email, second_email) and email_confirmed_at is not null
      and raw_app_meta_data -> 'tiny_home_test_account' = 'true'::jsonb
    having count(distinct lower(email)) = 2;
  if cardinality(account_ids) is distinct from 2 then
    raise exception 'Use two confirmed test accounts created in the Accounts tab.' using errcode = '22023';
  end if;
  if exists (select 1 from public.couple_members where user_id = any(account_ids)) then
    raise exception 'Both test accounts must be unpaired.' using errcode = '23505';
  end if;

  insert into public.couples (name) values (home_name) returning id into new_couple_id;
  insert into public.couple_members (couple_id, user_id) select new_couple_id, unnest(account_ids);
  insert into public.house_worlds (couple_id, layout_id) values (new_couple_id, 'cozy-house');
  insert into admin_internal.activity (actor_id, target_id, action, label)
    values (staff_id, new_couple_id, 'test_couple_created', home_name);
  return new_couple_id;
end;
$$;

revoke all on function public.admin_test_account_actor(), public.admin_overview(), public.admin_list_accounts(text, integer, boolean),
  public.admin_list_couples(text, integer), public.admin_change_display_name(uuid, text),
  public.admin_rename_couple(uuid, text), public.admin_create_test_couple(text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_test_account_actor(), public.admin_overview(), public.admin_list_accounts(text, integer, boolean),
  public.admin_list_couples(text, integer), public.admin_change_display_name(uuid, text),
  public.admin_rename_couple(uuid, text), public.admin_create_test_couple(text, text, text)
  to authenticated;

notify pgrst, 'reload schema';

commit;
