create table if not exists public.provider_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'github', 'microsoft')),
  provider_user_id text not null,
  account_label text not null,
  access_token_encrypted text not null,
  refresh_token_encrypted text,
  scopes text[] not null default '{}',
  token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id, provider)
);

create index if not exists provider_connections_workspace_idx
  on public.provider_connections (workspace_id, user_id);

alter table public.provider_connections enable row level security;
revoke all on table public.provider_connections from anon, authenticated;
grant select, insert, update, delete on table public.provider_connections to authenticated;

create policy "Members can view their own provider connections"
  on public.provider_connections for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_workspace_member(workspace_id))
  );

create policy "Editors can create their own provider connections"
  on public.provider_connections for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.can_edit_workspace(workspace_id))
  );

create policy "Editors can update their own provider connections"
  on public.provider_connections for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.can_edit_workspace(workspace_id))
  )
  with check (
    user_id = (select auth.uid())
    and (select private.can_edit_workspace(workspace_id))
  );

create policy "Editors can delete their own provider connections"
  on public.provider_connections for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.can_edit_workspace(workspace_id))
  );

comment on table public.provider_connections is
  'Encrypted third-party OAuth credentials scoped to a workspace and the user who authorized them. Tokens are never returned through the application API.';
