create table if not exists public.connected_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid not null references public.provider_connections(id) on delete cascade,
  provider text not null check (provider in ('google','github')),
  external_id text not null,
  display_name text not null,
  mime_type text,
  sync_enabled boolean not null default true,
  sync_state jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id,user_id,provider,external_id)
);
create index if not exists connected_sources_due_idx on public.connected_sources(sync_enabled,last_synced_at);
create index if not exists connected_sources_workspace_idx on public.connected_sources(workspace_id,user_id);
alter table public.connected_sources enable row level security;
revoke all on table public.connected_sources from anon, authenticated;
grant select,insert,update,delete on public.connected_sources to authenticated;
drop policy if exists "Members can view their own connected sources" on public.connected_sources;
drop policy if exists "Editors can add their own connected sources" on public.connected_sources;
drop policy if exists "Editors can update their own connected sources" on public.connected_sources;
drop policy if exists "Editors can delete their own connected sources" on public.connected_sources;
create policy "Members can view their own connected sources" on public.connected_sources
  for select to authenticated using (user_id=(select auth.uid()) and (select private.is_workspace_member(workspace_id)));
create policy "Editors can add their own connected sources" on public.connected_sources
  for insert to authenticated with check (user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)));
create policy "Editors can update their own connected sources" on public.connected_sources
  for update to authenticated using (user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)))
  with check (user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)));
create policy "Editors can delete their own connected sources" on public.connected_sources
  for delete to authenticated using (user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)));
comment on table public.connected_sources is 'Explicitly selected Google Drive files and GitHub repositories authorized for read-only Continuum synchronization. Raw source content is not retained.';