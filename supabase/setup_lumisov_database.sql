-- LUMISOV: one-time database setup
-- Paste this complete script into Supabase SQL Editor and click Run.
-- It is safe to re-run for the policies/triggers created below.

-- Lumisov Platform: initial teacher access schema
-- Safe to apply more than once where practical. All personal tables use RLS.

create extension if not exists pgcrypto;

create table if not exists public.teacher_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  school_name text not null check (char_length(trim(school_name)) between 2 and 180),
  school_type text,
  country text not null default 'Indonesia',
  province text,
  city text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teacher_profiles enable row level security;

drop policy if exists "Teachers can view their own profile" on public.teacher_profiles;
create policy "Teachers can view their own profile"
  on public.teacher_profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Teachers can create their own profile" on public.teacher_profiles;
create policy "Teachers can create their own profile"
  on public.teacher_profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Teachers can update their own profile" on public.teacher_profiles;
create policy "Teachers can update their own profile"
  on public.teacher_profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create table if not exists public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  program_code text not null check (program_code in ('ATP', 'AKL', 'DKV')),
  description text not null default '',
  page_count integer check (page_count is null or page_count > 0),
  preview_pages jsonb not null default '[]'::jsonb,
  storage_path text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.learning_resources enable row level security;

drop policy if exists "Published resources are visible to everyone" on public.learning_resources;
create policy "Published resources are visible to everyone"
  on public.learning_resources for select
  to anon, authenticated
  using (is_published = true);

create table if not exists public.download_events (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.learning_resources(id) on delete restrict,
  downloaded_at timestamptz not null default now()
);

create index if not exists download_events_teacher_id_idx
  on public.download_events (teacher_id);
create index if not exists download_events_resource_id_idx
  on public.download_events (resource_id);
create index if not exists download_events_downloaded_at_idx
  on public.download_events (downloaded_at desc);

alter table public.download_events enable row level security;

drop policy if exists "Teachers can record their own downloads" on public.download_events;
create policy "Teachers can record their own downloads"
  on public.download_events for insert
  to authenticated
  with check (auth.uid() = teacher_id);

drop policy if exists "Teachers can view their own download history" on public.download_events;
create policy "Teachers can view their own download history"
  on public.download_events for select
  to authenticated
  using (auth.uid() = teacher_id);

-- Private bucket: master PDFs must never be publicly accessible.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vocational-workbooks', 'vocational-workbooks', false, 52428800, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- No direct storage.objects read policy is intentionally created.
-- Downloads will be issued by a trusted server-side function after authentication,
-- watermarking the PDF and recording the download event.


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




-- ATP resource activity and authenticated signed-download access.
-- ATP workbook access: authenticated views and short-lived signed downloads.
create table if not exists public.resource_access_events (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.learning_resources(id) on delete restrict,
  event_type text not null check (event_type in ('view', 'download_requested')),
  created_at timestamptz not null default now()
);

create index if not exists resource_access_events_teacher_idx
  on public.resource_access_events (teacher_id);
create index if not exists resource_access_events_resource_idx
  on public.resource_access_events (resource_id);
create index if not exists resource_access_events_created_idx
  on public.resource_access_events (created_at desc);

alter table public.resource_access_events enable row level security;
drop policy if exists "Teachers can record their own resource activity" on public.resource_access_events;
create policy "Teachers can record their own resource activity"
  on public.resource_access_events for insert to authenticated
  with check (auth.uid() = teacher_id);
drop policy if exists "Teachers can view their own resource activity" on public.resource_access_events;
create policy "Teachers can view their own resource activity"
  on public.resource_access_events for select to authenticated
  using (auth.uid() = teacher_id);

-- Authenticated teachers may request signed URLs for files in this private bucket.
drop policy if exists "Authenticated teachers can read vocational workbooks" on storage.objects;
create policy "Authenticated teachers can read vocational workbooks"
  on storage.objects for select to authenticated
  using (bucket_id = 'vocational-workbooks');

insert into public.learning_resources
  (slug, title, program_code, description, page_count, storage_path, is_published)
values
  ('solving-simple-workplace-problems',
   'Solving Simple Workplace Problems',
   'ATP',
   'Student Workbook · Grade XI ATP · Phase F',
   47,
   'atp/solving-simple-workplace-problems.pdf',
   true)
on conflict (slug) do update set
  title = excluded.title,
  program_code = excluded.program_code,
  description = excluded.description,
  page_count = excluded.page_count,
  storage_path = excluded.storage_path,
  is_published = true,
  updated_at = now();


-- Fix authenticated table privileges and backfill earlier teacher accounts.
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
