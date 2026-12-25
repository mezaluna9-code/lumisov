-- Fix table privileges for the browser's authenticated Supabase client.
-- RLS policies still restrict each teacher to their own profile and activity.
grant usage on schema public to authenticated;
grant select, insert, update on public.teacher_profiles to authenticated;
grant select on public.learning_resources to authenticated;
grant select, insert on public.resource_access_events to authenticated;

-- Backfill teacher profiles for accounts created before the signup trigger existed.
insert into public.teacher_profiles (id, full_name, school_name, school_type, province, city)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'Teacher'),
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'school_name'), ''), 'School not provided'),
  nullif(trim(u.raw_user_meta_data ->> 'school_type'), ''),
  nullif(trim(u.raw_user_meta_data ->> 'province'), ''),
  nullif(trim(u.raw_user_meta_data ->> 'city'), '')
from auth.users u
where not exists (
  select 1 from public.teacher_profiles p where p.id = u.id
)
on conflict (id) do nothing;
