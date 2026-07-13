create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

create type public.workspace_role as enum ('admin', 'analyst', 'viewer');
create type public.subscription_plan as enum ('free', 'starter', 'growth', 'enterprise');
create type public.integration_status as enum ('pending', 'connected', 'error', 'paused');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  owner_id uuid not null references auth.users(id) on delete restrict,
  plan public.subscription_plan not null default 'free',
  event_limit integer not null default 1000 check (event_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'viewer',
  invited_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  timezone text not null default 'UTC',
  currency char(3) not null default 'USD',
  api_key_hash text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null check (provider in ('stripe', 'shopify', 'google_analytics', 'facebook_ads', 'csv')),
  name text not null,
  status public.integration_status not null default 'pending',
  config jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_error text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.events (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  external_id text,
  event_name text not null,
  user_key text,
  properties jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  received_at timestamptz not null default now(),
  unique nulls not distinct (project_id, external_id)
);

create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  hypothesis text not null default '',
  status text not null default 'draft' check (status in ('draft', 'running', 'paused', 'completed')),
  variants jsonb not null default '[]'::jsonb,
  primary_metric text not null default 'conversion',
  started_at timestamptz,
  ended_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saved_queries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  query_text text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'error')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan public.subscription_plan not null default 'free',
  status text not null default 'inactive',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

create index events_project_occurred_idx on public.events(project_id, occurred_at desc);
create index events_project_name_idx on public.events(project_id, event_name, occurred_at desc);
create index projects_workspace_idx on public.projects(workspace_id);
create index data_sources_project_idx on public.data_sources(project_id);
create index experiments_project_idx on public.experiments(project_id);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace and user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(
  target_workspace uuid,
  allowed_roles public.workspace_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace
      and user_id = (select auth.uid())
      and role = any(allowed_roles)
  );
$$;

create or replace function public.project_workspace(target_project uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select workspace_id from public.projects where id = target_project;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  workspace_uuid uuid := gen_random_uuid();
  project_uuid uuid := gen_random_uuid();
  display_name text := coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1));
  workspace_slug text := 'workspace-' || substr(replace(new.id::text, '-', ''), 1, 12);
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, display_name, new.raw_user_meta_data ->> 'avatar_url');

  insert into public.workspaces (id, name, slug, owner_id)
  values (workspace_uuid, display_name || '''s Workspace', workspace_slug, new.id);

  insert into public.workspace_members (workspace_id, user_id, role)
  values (workspace_uuid, new.id, 'admin');

  insert into public.projects (id, workspace_id, name, slug, created_by)
  values (project_uuid, workspace_uuid, 'My First Project', 'first-project', new.id);

  insert into public.subscriptions (workspace_id) values (workspace_uuid);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.projects enable row level security;
alter table public.data_sources enable row level security;
alter table public.events enable row level security;
alter table public.experiments enable row level security;
alter table public.saved_queries enable row level security;
alter table public.notifications enable row level security;
alter table public.subscriptions enable row level security;

create policy "profiles_read_own_or_teammates" on public.profiles
for select to authenticated
using (
  id = (select auth.uid()) or exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
  )
);
create policy "profiles_update_own" on public.profiles
for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "workspaces_read_member" on public.workspaces
for select to authenticated using (public.is_workspace_member(id));
create policy "workspaces_update_admin" on public.workspaces
for update to authenticated
using (public.has_workspace_role(id, array['admin']::public.workspace_role[]))
with check (public.has_workspace_role(id, array['admin']::public.workspace_role[]));

create policy "members_read_workspace" on public.workspace_members
for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "members_manage_admin" on public.workspace_members
for all to authenticated
using (public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[]));

create policy "projects_read_member" on public.projects
for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "projects_create_analyst" on public.projects
for insert to authenticated
with check (
  created_by = (select auth.uid()) and
  public.has_workspace_role(workspace_id, array['admin','analyst']::public.workspace_role[])
);
create policy "projects_update_analyst" on public.projects
for update to authenticated
using (public.has_workspace_role(workspace_id, array['admin','analyst']::public.workspace_role[]))
with check (public.has_workspace_role(workspace_id, array['admin','analyst']::public.workspace_role[]));
create policy "projects_delete_admin" on public.projects
for delete to authenticated
using (public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[]));

create policy "sources_read_member" on public.data_sources
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));
create policy "sources_manage_analyst" on public.data_sources
for all to authenticated
using (public.has_workspace_role(public.project_workspace(project_id), array['admin','analyst']::public.workspace_role[]))
with check (
  created_by = (select auth.uid()) and
  public.has_workspace_role(public.project_workspace(project_id), array['admin','analyst']::public.workspace_role[])
);

create policy "events_read_member" on public.events
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));

create policy "experiments_read_member" on public.experiments
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));
create policy "experiments_manage_analyst" on public.experiments
for all to authenticated
using (public.has_workspace_role(public.project_workspace(project_id), array['admin','analyst']::public.workspace_role[]))
with check (
  created_by = (select auth.uid()) and
  public.has_workspace_role(public.project_workspace(project_id), array['admin','analyst']::public.workspace_role[])
);

create policy "queries_read_member" on public.saved_queries
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));
create policy "queries_manage_own" on public.saved_queries
for all to authenticated
using (created_by = (select auth.uid()))
with check (
  created_by = (select auth.uid()) and
  public.has_workspace_role(public.project_workspace(project_id), array['admin','analyst']::public.workspace_role[])
);

create policy "notifications_read_own" on public.notifications
for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications_update_own" on public.notifications
for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "subscriptions_read_admin" on public.subscriptions
for select to authenticated
using (public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[]));

grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated;
grant execute on function public.project_workspace(uuid) to authenticated;
