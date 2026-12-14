begin;

create table if not exists public.support_submissions (
  id uuid primary key,
  kind text not null check (kind in ('feedback', 'help', 'report')),
  name text not null check (char_length(name) between 1 and 100),
  email text check (char_length(email) between 3 and 254),
  rating smallint check (rating between 1 and 5),
  message text not null check (char_length(message) between 1 and 3000),
  expected text check (char_length(expected) between 1 and 1000),
  steps text check (char_length(steps) between 1 and 1000),
  attachment_path text unique,
  app_version text,
  browser text,
  status text not null default 'new' check (status in ('new', 'in_review', 'resolved')),
  created_at timestamptz not null default now(),
  check ((kind = 'feedback') = (rating is not null)),
  check (kind <> 'help' or email is not null)
);

create index if not exists support_submissions_created_idx
  on public.support_submissions (created_at desc, id desc);

alter table public.support_submissions enable row level security;
revoke all on table public.support_submissions from public, anon, authenticated, service_role;
grant select, update (status) on table public.support_submissions to authenticated;
grant select, insert on table public.support_submissions to service_role;

drop policy if exists support_admin_read on public.support_submissions;
create policy support_admin_read on public.support_submissions
  for select to authenticated using ((select public.is_superadmin()));

drop policy if exists support_admin_update on public.support_submissions;
create policy support_admin_update on public.support_submissions
  for update to authenticated using ((select public.is_superadmin()))
  with check ((select public.is_superadmin()));

create table if not exists public.support_rate_limits (
  client_key text primary key,
  window_start timestamptz not null,
  attempts integer not null
);

create index if not exists support_rate_limits_window_idx on public.support_rate_limits (window_start);
alter table public.support_rate_limits enable row level security;
revoke all on table public.support_rate_limits from public, anon, authenticated, service_role;

create or replace function public.reserve_support_attempt(p_client_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
  current_hour timestamptz := date_trunc('hour', statement_timestamp());
begin
  delete from public.support_rate_limits where window_start < current_hour - interval '1 day';

  insert into public.support_rate_limits as limits (client_key, window_start, attempts)
  values (p_client_key, current_hour, 1)
  on conflict (client_key) do update
    set attempts = case when limits.window_start = excluded.window_start then limits.attempts + 1 else 1 end,
        window_start = excluded.window_start
    where limits.window_start < excluded.window_start
       or (limits.window_start = excluded.window_start and limits.attempts < 5)
  returning true into allowed;

  return coalesce(allowed, false);
end;
$$;

revoke all on function public.reserve_support_attempt(text) from public, anon, authenticated, service_role;
grant execute on function public.reserve_support_attempt(text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-attachments', 'support-attachments', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Restrict the support bucket even if another policy gives broad Storage access.
drop policy if exists support_attachments_private on storage.objects;
create policy support_attachments_private on storage.objects as restrictive
  for select to authenticated using (bucket_id <> 'support-attachments' or (select public.is_superadmin()));

drop policy if exists support_attachments_no_anon on storage.objects;
create policy support_attachments_no_anon on storage.objects as restrictive
  for select to anon using (bucket_id <> 'support-attachments');

drop policy if exists support_attachments_admin_read on storage.objects;
create policy support_attachments_admin_read on storage.objects
  for select to authenticated using (bucket_id = 'support-attachments' and (select public.is_superadmin()));

drop policy if exists support_attachments_staff_upload on storage.objects;
create policy support_attachments_staff_upload on storage.objects as restrictive
  for insert to anon, authenticated with check (bucket_id <> 'support-attachments');

drop policy if exists support_attachments_staff_update on storage.objects;
create policy support_attachments_staff_update on storage.objects as restrictive
  for update to anon, authenticated using (bucket_id <> 'support-attachments')
  with check (bucket_id <> 'support-attachments');

drop policy if exists support_attachments_staff_delete on storage.objects;
create policy support_attachments_staff_delete on storage.objects as restrictive
  for delete to anon, authenticated using (bucket_id <> 'support-attachments');

notify pgrst, 'reload schema';

commit;
