begin;

create table if not exists public.superadmins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.superadmins enable row level security;
revoke all on table public.superadmins from public, anon, authenticated, service_role;

-- Supabase verifies the caller's JWT. The caller can only check their own role.
create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.superadmins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_superadmin() from public, anon, authenticated;
grant execute on function public.is_superadmin() to authenticated;

notify pgrst, 'reload schema';

commit;
