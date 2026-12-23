-- Create teacher profile automatically after Supabase Auth signup.
-- This supports projects that require email confirmation (no browser session yet).
create or replace function public.handle_new_teacher_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.teacher_profiles (
    id, full_name, school_name, school_type, province, city
  )
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Teacher'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'school_name'), ''), 'School not provided'),
    nullif(trim(new.raw_user_meta_data ->> 'school_type'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'province'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'city'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_teacher_created on auth.users;
create trigger on_auth_teacher_created
  after insert on auth.users
  for each row execute function public.handle_new_teacher_user();

