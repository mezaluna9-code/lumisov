-- Secure admin-only access to teacher analytics.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
grant select on public.platform_admins to authenticated;

drop policy if exists "Admins can verify their own admin status" on public.platform_admins;
create policy "Admins can verify their own admin status"
  on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

-- Register the existing Lumisov owner account as the first admin.
insert into public.platform_admins (user_id)
select id from auth.users
where lower(email) = lower('mezaluna9@gmail.com')
on conflict (user_id) do nothing;

drop policy if exists "Admins can view all teacher profiles" on public.teacher_profiles;
create policy "Admins can view all teacher profiles"
  on public.teacher_profiles for select to authenticated
  using (exists (select 1 from public.platform_admins a where a.user_id = auth.uid()));

drop policy if exists "Admins can view all resource activity" on public.resource_access_events;
create policy "Admins can view all resource activity"
  on public.resource_access_events for select to authenticated
  using (exists (select 1 from public.platform_admins a where a.user_id = auth.uid()));

grant select on public.teacher_profiles to authenticated;
grant select on public.resource_access_events to authenticated;
