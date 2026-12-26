create table if not exists public.github_app_installations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  installation_id bigint not null,
  account_login text not null,
  account_type text not null default 'User',
  repository_selection text not null default 'selected' check (repository_selection in ('all','selected')),
  installed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id,user_id),
  unique(installation_id)
);
alter table public.github_app_installations enable row level security;
revoke all on table public.github_app_installations from anon, authenticated;
grant select,insert,update,delete on public.github_app_installations to authenticated;
drop policy if exists "Users can view own GitHub App installations" on public.github_app_installations;
drop policy if exists "Editors can manage own GitHub App installations" on public.github_app_installations;
create policy "Users can view own GitHub App installations" on public.github_app_installations
 for select to authenticated using(user_id=(select auth.uid()) and (select private.is_workspace_member(workspace_id)));
create policy "Editors can manage own GitHub App installations" on public.github_app_installations
 for all to authenticated using(user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)))
 with check(user_id=(select auth.uid()) and (select private.can_edit_workspace(workspace_id)));
comment on table public.github_app_installations is 'GitHub App installation references for explicitly selected repository read access. No installation access tokens are persisted.';
