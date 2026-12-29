create table if not exists public.projects (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null,
 project_data jsonb not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,name)
);
alter table public.projects enable row level security;
drop policy if exists "Users can read their own projects" on public.projects;
drop policy if exists "Users can insert their own projects" on public.projects;
drop policy if exists "Users can update their own projects" on public.projects;
drop policy if exists "Users can delete their own projects" on public.projects;
create policy "Users can read their own projects" on public.projects for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert their own projects" on public.projects for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own projects" on public.projects for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own projects" on public.projects for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists projects_user_updated_idx on public.projects(user_id,updated_at desc);
