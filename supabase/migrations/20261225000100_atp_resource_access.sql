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
