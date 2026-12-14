begin;

create table if not exists admin_internal.test_account_deletions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  actor_id uuid not null,
  requested_at timestamptz not null default statement_timestamp()
);

create or replace function public.admin_prepare_test_account_delete(p_user_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid := admin_internal.actor();
begin
  perform 1 from auth.users where id = p_user_id for update;
  if not found then return false; end if;
  if not public.admin_check_test_account_delete(p_user_id) then return false; end if;

  insert into admin_internal.test_account_deletions as pending (user_id, actor_id)
    values (p_user_id, staff_id)
    on conflict (user_id) do update
      set actor_id = excluded.actor_id, requested_at = excluded.requested_at
      where pending.actor_id = staff_id or pending.requested_at < statement_timestamp() - interval '1 minute';
  if not found then
    raise exception 'Another superadmin started deleting this test account. Try again shortly.' using errcode = '55000';
  end if;
  return true;
end;
$$;

-- Attribute the Auth deletion to the admin who requested it. The audit entry
-- commits with the account deletion and survives the cleanup of the request.
create or replace function admin_internal.cleanup_deleted_test_account()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid;
  display_name text;
begin
  select actor_id into staff_id from admin_internal.test_account_deletions where user_id = old.id;
  if old.raw_app_meta_data -> 'tiny_home_test_account' is distinct from 'true'::jsonb
     or old.email is null or old.email !~* '@[^@]+\.test$' then
    if staff_id is not null then
      raise exception 'Only test accounts can be deleted through the dashboard.' using errcode = '42501';
    end if;
    return old;
  end if;
  if exists (select 1 from public.superadmins where user_id = old.id) then
    raise exception 'Superadmin accounts cannot be deleted with test account cleanup.' using errcode = '42501';
  end if;

  if staff_id is not null then
    if not exists (select 1 from public.superadmins where user_id = staff_id) then
      raise exception 'Superadmin access is required.' using errcode = '42501';
    end if;
    select profile.display_name into display_name from public.profiles profile where profile.id = old.id;
    insert into admin_internal.activity (actor_id, target_id, action, label)
      values (staff_id, old.id, 'test_account_deleted', coalesce(display_name, old.email));
  end if;

  delete from public.messages where sender_id = old.id;
  delete from public.invitations where created_by = old.id;
  update public.invitations set used_by = null where used_by = old.id;
  return old;
end;
$$;

create or replace function public.admin_list_support_audit(p_offset integer)
returns table (id bigint, action text, label text, target_id uuid, actor_email text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform admin_internal.actor();
  return query
    select event.id, event.action, event.label, event.target_id, actor.email::text, event.created_at
    from admin_internal.activity event
    left join auth.users actor on actor.id = event.actor_id
    where event.action in (
      'support_resolved', 'support_deleted', 'support_restored', 'support_in_review', 'support_reopened', 'support_purged',
      'test_account_created', 'test_account_deleted'
    )
    order by event.id desc limit 21 offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke all on function public.admin_prepare_test_account_delete(uuid) from public, anon, authenticated;
grant execute on function public.admin_prepare_test_account_delete(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
