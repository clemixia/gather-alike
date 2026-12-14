begin;

alter table public.support_submissions add column if not exists purge_started_at timestamptz;

create unique index if not exists support_purged_reference_idx
  on admin_internal.activity (target_id) where action = 'support_purged';

-- A delayed retry of the original form must not recreate a deleted submission.
create or replace function admin_internal.prevent_purged_support_submission()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('support-submission:' || new.id::text, 0));
  if exists (select 1 from admin_internal.activity where target_id = new.id and action = 'support_purged') then
    raise exception 'This submission reference was already used.' using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_purged_support_submission on public.support_submissions;
create trigger prevent_purged_support_submission before insert on public.support_submissions
for each row execute function admin_internal.prevent_purged_support_submission();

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
      where id = p_id and trashed_at is not null and purge_started_at is null;
  else
    raise exception 'Unknown support action.' using errcode = '22023';
  end if;

  if not found then
    if exists (select 1 from public.support_submissions where id = p_id and purge_started_at is not null) then
      raise exception 'Permanent deletion has already started.' using errcode = '55000';
    elsif not exists (select 1 from public.support_submissions where id = p_id) then
      raise exception 'Submission not found.' using errcode = 'P0002';
    end if;
  end if;
end;
$$;

-- Reserve the archived row before the server removes its attachment through Storage.
create or replace function public.prepare_support_purge(p_id uuid, p_actor_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  submission public.support_submissions%rowtype;
begin
  if not exists (select 1 from public.superadmins where user_id = p_actor_id) then
    raise exception 'Superadmin access is required.' using errcode = '42501';
  end if;

  select * into submission from public.support_submissions where id = p_id for update;
  if not found then
    if exists (select 1 from admin_internal.activity where target_id = p_id and action = 'support_purged') then
      return jsonb_build_object('already_purged', true);
    end if;
    raise exception 'Submission not found.' using errcode = 'P0002';
  end if;
  if submission.trashed_at is null then
    raise exception 'Move the submission to the recycle bin first.' using errcode = '55000';
  end if;

  if submission.purge_started_at is null then
    update public.support_submissions set purge_started_at = statement_timestamp() where id = p_id;
  end if;
  return jsonb_build_object('attachment_path', submission.attachment_path);
end;
$$;

create or replace function public.finish_support_purge(p_id uuid, p_actor_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  submitter text;
begin
  if not exists (select 1 from public.superadmins where user_id = p_actor_id) then
    raise exception 'Superadmin access is required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('support-submission:' || p_id::text, 0));
  delete from public.support_submissions
    where id = p_id and trashed_at is not null and purge_started_at is not null
    returning name into submitter;

  if found then
    insert into admin_internal.activity (actor_id, target_id, action, label)
      values (p_actor_id, p_id, 'support_purged', submitter);
  elsif not exists (select 1 from admin_internal.activity where target_id = p_id and action = 'support_purged') then
    raise exception 'Permanent deletion has not been prepared.' using errcode = '55000';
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
    where event.action in (
      'support_resolved', 'support_deleted', 'support_restored', 'support_in_review', 'support_reopened', 'support_purged'
    )
    order by event.id desc limit 21 offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke all on function public.prepare_support_purge(uuid, uuid), public.finish_support_purge(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.prepare_support_purge(uuid, uuid), public.finish_support_purge(uuid, uuid)
  to service_role;

notify pgrst, 'reload schema';

commit;
