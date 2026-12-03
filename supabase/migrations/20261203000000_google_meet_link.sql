begin;

-- The existing couples SELECT and UPDATE policies limit this setting to the two members.
alter table public.couples
  add column if not exists google_meet_code text
  check (google_meet_code is null or google_meet_code ~ '^[a-z]{3}-[a-z]{4}-[a-z]{3}$');

notify pgrst, 'reload schema';

commit;
