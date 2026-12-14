begin;

alter table public.support_submissions add column if not exists trashed_at timestamptz;

-- Resolved submissions from before this migration belong in the recycle bin, too.
update public.support_submissions set trashed_at = statement_timestamp()
where status = 'resolved' and trashed_at is null;

drop policy if exists support_admin_update on public.support_submissions;
create policy support_admin_update on public.support_submissions
  for update to authenticated
  using (trashed_at is null and (select public.is_superadmin()))
  with check ((select public.is_superadmin()));

create or replace function admin_internal.track_support_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  staff_id uuid := auth.uid();
  event text;
begin
  if old.status <> new.status and new.status = 'resolved' then
    new.trashed_at := statement_timestamp();
    event := 'support_resolved';
  elsif old.trashed_at is null and new.trashed_at is not null then
    event := 'support_deleted';
  elsif old.trashed_at is not null and new.trashed_at is null then
    event := 'support_restored';
  elsif old.status <> new.status then
    event := case new.status when 'in_review' then 'support_in_review' else 'support_reopened' end;
  end if;

  if event is not null and staff_id is not null then
    insert into admin_internal.activity (actor_id, target_id, action, label)
      values (staff_id, new.id, event, new.name);
  end if;
  return new;
end;
$$;

drop trigger if exists track_support_change on public.support_submissions;
create trigger track_support_change before update of status, trashed_at on public.support_submissions
for each row execute function admin_internal.track_support_change();

create or replace function public.admin_move_support_submission(p_id uuid, p_action text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform admin_internal.actor();
  if p_action = 'delete' then
    update public.support_submissions set trashed_at = statement_timestamp()
      where id = p_id and trashed_at is null;
  elsif p_action = 'restore' then
    update public.support_submissions
      set trashed_at = null, status = case when status = 'resolved' then 'in_review' else status end
      where id = p_id and trashed_at is not null;
  else
    raise exception 'Unknown support action.' using errcode = '22023';
  end if;

  if not found and not exists (select 1 from public.support_submissions where id = p_id) then
    raise exception 'Submission not found.' using errcode = 'P0002';
  end if;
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
    where event.action in ('support_resolved', 'support_deleted', 'support_restored', 'support_in_review', 'support_reopened')
    order by event.id desc limit 21 offset greatest(0, coalesce(p_offset, 0));
end;
$$;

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
    'open_support', (select count(*) from public.support_submissions where trashed_at is null and status in ('new', 'in_review')),
    'activity', coalesce((
      select jsonb_agg(to_jsonb(event) order by event.id desc)
      from (select id, action, label, created_at from admin_internal.activity order by id desc limit 10) as event
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_check_test_account_delete(p_user_id uuid)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  staff_id uuid := admin_internal.actor();
  account auth.users%rowtype;
begin
  select * into account from auth.users where id = p_user_id;
  if not found then return false; end if;
  if account.id = staff_id or exists (select 1 from public.superadmins where user_id = account.id)
     or account.raw_app_meta_data -> 'tiny_home_test_account' is distinct from 'true'::jsonb
     or account.email is null or account.email !~* '@[^@]+\.test$' then
    raise exception 'Only test accounts without superadmin access can be deleted.' using errcode = '42501';
  end if;
  return true;
end;
$$;

-- Supabase Auth deletes the account and cascades its profile and membership.
-- Clear the remaining foreign keys in that same transaction.
create or replace function admin_internal.cleanup_deleted_test_account()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.raw_app_meta_data -> 'tiny_home_test_account' is distinct from 'true'::jsonb
     or old.email is null or old.email !~* '@[^@]+\.test$' then
    return old;
  end if;
  if exists (select 1 from public.superadmins where user_id = old.id) then
    raise exception 'Superadmin accounts cannot be deleted with test account cleanup.' using errcode = '42501';
  end if;
  delete from public.messages where sender_id = old.id;
  delete from public.invitations where created_by = old.id;
  update public.invitations set used_by = null where used_by = old.id;
  return old;
end;
$$;

drop trigger if exists cleanup_deleted_tiny_home_test_account on auth.users;
create trigger cleanup_deleted_tiny_home_test_account before delete on auth.users
for each row execute function admin_internal.cleanup_deleted_test_account();

revoke all on function public.admin_move_support_submission(uuid, text), public.admin_list_support_audit(integer),
  public.admin_check_test_account_delete(uuid) from public, anon, authenticated;
grant execute on function public.admin_move_support_submission(uuid, text), public.admin_list_support_audit(integer),
  public.admin_check_test_account_delete(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
