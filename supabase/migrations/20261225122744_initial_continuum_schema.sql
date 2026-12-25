-- Continuum Core — initial schema
-- All exposed public tables have RLS enabled. No service-role key is used by the API.
create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.workspace_role as enum ('editor', 'viewer');
create type public.decision_status as enum ('proposed', 'confirmed', 'rejected', 'superseded');
create type public.drift_category as enum ('direct_contradiction', 'scope_drift', 'constraint_violation', 'decision_regression', 'potentially_outdated');
create type public.drift_status as enum ('open', 'kept_existing', 'approved_change', 'dismissed', 'deferred');
create type public.candidate_status as enum ('pending', 'accepted', 'dismissed');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '',
  goal text not null default '',
  state_version bigint not null default 1 check (state_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'viewer',
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 240),
  description text not null default '',
  category text not null default 'general',
  status public.decision_status not null default 'proposed',
  source_platform text not null default 'user' check (source_platform in ('chatgpt','claude','gemini','user','other')),
  source_conversation text,
  created_by uuid not null references auth.users(id),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  reason text not null default '',
  previous_decision_id uuid references public.decisions(id) on delete set null,
  version integer not null default 1 check (version > 0),
  confidence numeric(4,3) check (confidence between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint confirmed_metadata_consistent check (
    (status <> 'confirmed') or (confirmed_by is not null and confirmed_at is not null)
  )
);

create table public.decision_versions (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.decisions(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  version integer not null,
  snapshot jsonb not null,
  change_type text not null check (change_type in ('created','updated','confirmed','rejected','superseded')),
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now(),
  unique (decision_id, version)
);

create table public.constraints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'general',
  is_hard boolean not null default true,
  source_platform text not null default 'user',
  source_reference text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rejected_options (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  description text not null default '',
  reason text not null default '',
  source_platform text not null default 'user',
  source_reference text,
  rejected_by uuid not null references auth.users(id),
  rejected_at timestamptz not null default now()
);

create table public.open_questions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  question text not null,
  context text not null default '',
  status text not null default 'open' check (status in ('open','resolved','deferred')),
  resolution text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.implementation_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'not_started' check (status in ('not_started','in_progress','blocked','completed')),
  source_reference text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Raw transcript text is deliberately not stored. Keep only hashes, source metadata and extraction output.
create table public.ingestion_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  source_platform text not null check (source_platform in ('chatgpt','claude','gemini','user','other')),
  source_conversation text,
  content_sha256 text not null,
  idempotency_key_hash text,
  extraction_status text not null default 'received' check (extraction_status in ('received','processed','failed','skipped')),
  extraction_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key_hash)
);

create table public.decision_candidates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  ingestion_event_id uuid not null references public.ingestion_events(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'general',
  reason text not null default '',
  source_platform text not null,
  confidence numeric(4,3) check (confidence between 0 and 1),
  status public.candidate_status not null default 'pending',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.drift_alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category public.drift_category not null,
  severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  existing_decision_id uuid references public.decisions(id) on delete set null,
  candidate_id uuid references public.decision_candidates(id) on delete set null,
  title text not null,
  explanation text not null,
  source_platform text not null default 'user',
  status public.drift_status not null default 'open',
  resolution_note text,
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.context_packs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  target_platform text not null default 'generic',
  task text not null,
  state_version bigint not null,
  content jsonb not null,
  token_estimate integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.history_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.connected_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null,
  platform text not null check (platform in ('chrome','android','web','other')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.connected_platforms (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null check (platform in ('chatgpt','claude','gemini')),
  enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (workspace_id, platform)
);

create index decisions_workspace_status_idx on public.decisions(workspace_id, status);
create index decisions_previous_idx on public.decisions(previous_decision_id);
create index decision_versions_workspace_time_idx on public.decision_versions(workspace_id, changed_at desc);
create index history_events_workspace_time_idx on public.history_events(workspace_id, created_at desc);
create index drift_alerts_workspace_status_idx on public.drift_alerts(workspace_id, status);
create index ingestion_events_workspace_time_idx on public.ingestion_events(workspace_id, created_at desc);
create index candidates_workspace_status_idx on public.decision_candidates(workspace_id, status);
create index context_packs_workspace_time_idx on public.context_packs(workspace_id, created_at desc);

create or replace function private.is_workspace_owner(target_workspace uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = target_workspace and w.owner_id = (select auth.uid())
  );
$$;

create or replace function private.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_workspace_owner(target_workspace) or exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_edit_workspace(target_workspace uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_workspace_owner(target_workspace) or exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = 'editor'::public.workspace_role
  );
$$;

revoke all on function private.is_workspace_owner(uuid) from public;
revoke all on function private.is_workspace_member(uuid) from public;
revoke all on function private.can_edit_workspace(uuid) from public;
grant execute on function private.is_workspace_owner(uuid) to authenticated;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.can_edit_workspace(uuid) to authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

create or replace function private.bump_workspace_version()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.workspaces set state_version = state_version + 1, updated_at = now()
    where id = old.workspace_id;
    return old;
  else
    update public.workspaces set state_version = state_version + 1, updated_at = now()
    where id = new.workspace_id;
    return new;
  end if;
end;
$$;

create or replace function private.bump_decision_version()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

create or replace function private.audit_decision_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  next_version integer;
  event_kind text;
begin
  if tg_op = 'INSERT' then
    next_version := 1;
    event_kind := 'created';
  else
    next_version := new.version;
    if old.status <> new.status then event_kind := new.status::text; else event_kind := 'updated'; end if;
  end if;

  insert into public.decision_versions(decision_id, workspace_id, version, snapshot, change_type, changed_by)
  values (
    new.id, new.workspace_id, next_version, to_jsonb(new), event_kind,
    coalesce((select auth.uid()), new.confirmed_by, new.created_by)
  );

  insert into public.history_events(workspace_id, actor_id, event_type, entity_type, entity_id, summary, details)
  values (
    new.workspace_id,
    coalesce((select auth.uid()), new.confirmed_by, new.created_by),
    'decision.' || event_kind, 'decision', new.id, new.title,
    jsonb_build_object('status', new.status, 'version', next_version, 'previous_decision_id', new.previous_decision_id)
  );
  return new;
end;
$$;
revoke all on function private.audit_decision_change() from public;
revoke all on function private.bump_workspace_version() from public;
revoke all on function private.bump_decision_version() from public;
revoke all on function private.set_updated_at() from public;

create or replace function private.guard_confirmed_decision()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status = 'confirmed' and new.status not in ('confirmed','superseded') then
    raise exception 'A confirmed decision can only remain confirmed or be superseded'
      using errcode = '23514';
  end if;
  if old.status = 'confirmed' and new.status = 'confirmed' and (
    new.title is distinct from old.title
    or new.description is distinct from old.description
    or new.category is distinct from old.category
    or new.source_platform is distinct from old.source_platform
    or new.reason is distinct from old.reason
    or new.previous_decision_id is distinct from old.previous_decision_id
  ) then
    raise exception 'Confirmed decisions are immutable; create a superseding decision instead'
      using errcode = '23514';
  end if;
  if old.status = 'superseded' then
    raise exception 'Superseded decisions are immutable';
  end if;
  if new.status = 'superseded' and not exists (
    select 1 from public.decisions successor where successor.previous_decision_id = old.id
  ) then
    raise exception 'A confirmed decision can only be superseded by a linked successor';
  end if;
  if new.status = 'confirmed' and old.status <> 'confirmed' then
    new.confirmed_by := (select auth.uid());
    new.confirmed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.guard_confirmed_decision() from public;

create trigger workspaces_updated_at before update on public.workspaces for each row execute function private.set_updated_at();
create trigger decisions_updated_at before update on public.decisions for each row execute function private.set_updated_at();
create trigger constraints_updated_at before update on public.constraints for each row execute function private.set_updated_at();
create trigger open_questions_updated_at before update on public.open_questions for each row execute function private.set_updated_at();
create trigger implementation_items_updated_at before update on public.implementation_items for each row execute function private.set_updated_at();
create trigger decisions_version before update on public.decisions for each row execute function private.bump_decision_version();
create trigger decisions_guard before update on public.decisions for each row execute function private.guard_confirmed_decision();
create trigger decisions_audit after insert or update on public.decisions for each row execute function private.audit_decision_change();

-- Increment the canonical workspace version whenever project state changes.
create trigger decisions_workspace_version after insert or update or delete on public.decisions for each row execute function private.bump_workspace_version();
create trigger constraints_workspace_version after insert or update or delete on public.constraints for each row execute function private.bump_workspace_version();
create trigger rejected_workspace_version after insert or update or delete on public.rejected_options for each row execute function private.bump_workspace_version();
create trigger questions_workspace_version after insert or update or delete on public.open_questions for each row execute function private.bump_workspace_version();
create trigger implementation_workspace_version after insert or update or delete on public.implementation_items for each row execute function private.bump_workspace_version();
create trigger ingestion_workspace_version after insert or update or delete on public.ingestion_events for each row execute function private.bump_workspace_version();
create trigger candidates_workspace_version after insert or update or delete on public.decision_candidates for each row execute function private.bump_workspace_version();
create trigger drift_workspace_version after insert or update or delete on public.drift_alerts for each row execute function private.bump_workspace_version();
create trigger context_workspace_version after insert or update or delete on public.context_packs for each row execute function private.bump_workspace_version();
create trigger platforms_workspace_version after insert or update or delete on public.connected_platforms for each row execute function private.bump_workspace_version();
create trigger members_workspace_version after insert or update or delete on public.workspace_members for each row execute function private.bump_workspace_version();

-- RLS on every exposed table.
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.decisions enable row level security;
alter table public.decision_versions enable row level security;
alter table public.constraints enable row level security;
alter table public.rejected_options enable row level security;
alter table public.open_questions enable row level security;
alter table public.implementation_items enable row level security;
alter table public.ingestion_events enable row level security;
alter table public.decision_candidates enable row level security;
alter table public.drift_alerts enable row level security;
alter table public.context_packs enable row level security;
alter table public.history_events enable row level security;
alter table public.connected_devices enable row level security;
alter table public.connected_platforms enable row level security;

create policy workspaces_select on public.workspaces for select to authenticated using (private.is_workspace_member(id));
create policy workspaces_insert on public.workspaces for insert to authenticated with check (owner_id = (select auth.uid()));
create policy workspaces_update on public.workspaces for update to authenticated using (private.is_workspace_owner(id)) with check (private.is_workspace_owner(id));
create policy workspaces_delete on public.workspaces for delete to authenticated using (private.is_workspace_owner(id));

create policy members_select on public.workspace_members for select to authenticated using (user_id = (select auth.uid()) or private.is_workspace_owner(workspace_id));
create policy members_insert on public.workspace_members for insert to authenticated with check (private.is_workspace_owner(workspace_id));
create policy members_update on public.workspace_members for update to authenticated using (private.is_workspace_owner(workspace_id)) with check (private.is_workspace_owner(workspace_id));
create policy members_delete on public.workspace_members for delete to authenticated using (private.is_workspace_owner(workspace_id));

-- Workspace-scoped records: members can read; owners/editors can write.
do $$
declare t text;
begin
  foreach t in array array['constraints','rejected_options','open_questions','implementation_items','ingestion_events','decision_candidates','drift_alerts','context_packs','connected_platforms'] loop
    execute format('create policy %I on public.%I for select to authenticated using (private.is_workspace_member(workspace_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.can_edit_workspace(workspace_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.can_edit_workspace(workspace_id)) with check (private.can_edit_workspace(workspace_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.can_edit_workspace(workspace_id))', t || '_delete', t);
  end loop;
end $$;

create policy decisions_select on public.decisions for select to authenticated using (private.is_workspace_member(workspace_id));
create policy decisions_insert on public.decisions for insert to authenticated with check (private.can_edit_workspace(workspace_id));
create policy decisions_update on public.decisions for update to authenticated using (private.can_edit_workspace(workspace_id)) with check (private.can_edit_workspace(workspace_id));
-- No DELETE policy for decisions: the lifecycle is append/supersede, not destructive deletion.

create policy history_events_select on public.history_events for select to authenticated using (private.is_workspace_member(workspace_id));
create policy history_events_insert on public.history_events for insert to authenticated
  with check (private.can_edit_workspace(workspace_id) and actor_id = (select auth.uid()));
-- No UPDATE or DELETE policies for the append-only project history.

create policy decision_versions_select on public.decision_versions for select to authenticated using (private.is_workspace_member(workspace_id));
-- No direct INSERT/UPDATE/DELETE policy: audit rows are written only by the protected trigger.

create policy devices_select on public.connected_devices for select to authenticated using (user_id = (select auth.uid()));
create policy devices_insert on public.connected_devices for insert to authenticated with check (user_id = (select auth.uid()));
create policy devices_update on public.connected_devices for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy devices_delete on public.connected_devices for delete to authenticated using (user_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- Supersession is one atomic transaction. The new confirmed decision points to its predecessor.
create or replace function public.supersede_decision(
  old_decision_id uuid,
  new_title text,
  new_description text,
  new_category text,
  new_reason text,
  new_source_platform text default 'user'
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare old_row public.decisions%rowtype;
declare new_id uuid;
begin
  select * into old_row from public.decisions where id = old_decision_id for update;
  if not found then raise exception 'Decision not found' using errcode = 'P0002'; end if;
  if not private.can_edit_workspace(old_row.workspace_id) then
    raise exception 'Not permitted to edit this workspace' using errcode = '42501';
  end if;
  if old_row.status <> 'confirmed' then
    raise exception 'Only a confirmed decision can be superseded' using errcode = '23514';
  end if;

  insert into public.decisions(
    workspace_id, title, description, category, status, source_platform,
    created_by, confirmed_by, confirmed_at, reason, previous_decision_id, confidence
  ) values (
    old_row.workspace_id, new_title, coalesce(new_description,''), coalesce(new_category,'general'),
    'confirmed', coalesce(new_source_platform,'user'), (select auth.uid()),
    (select auth.uid()), now(), coalesce(new_reason,''), old_row.id, 1
  ) returning id into new_id;

  update public.decisions set status = 'superseded' where id = old_row.id;
  return new_id;
end;
$$;
revoke all on function public.supersede_decision(uuid,text,text,text,text,text) from public;
grant execute on function public.supersede_decision(uuid,text,text,text,text,text) to authenticated;

-- Keep Data API exposure explicit and least-privilege; RLS remains the row boundary.


-- Accepting an extracted candidate and creating its proposed decision is atomic.
create or replace function public.accept_decision_candidate(target_candidate_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare candidate_row public.decision_candidates%rowtype;
declare created_decision_id uuid;
begin
  select * into candidate_row from public.decision_candidates
  where id = target_candidate_id for update;
  if not found then raise exception 'Candidate not found' using errcode = 'P0002'; end if;
  if not private.can_edit_workspace(candidate_row.workspace_id) then
    raise exception 'Not permitted to edit this workspace' using errcode = '42501';
  end if;
  if candidate_row.status <> 'pending' then
    raise exception 'Candidate has already been reviewed' using errcode = '23514';
  end if;

  insert into public.decisions(
    workspace_id, title, description, category, status, source_platform,
    created_by, reason, confidence
  ) values (
    candidate_row.workspace_id, candidate_row.title, candidate_row.description,
    candidate_row.category, 'proposed', candidate_row.source_platform,
    (select auth.uid()), candidate_row.reason, candidate_row.confidence
  ) returning id into created_decision_id;

  update public.decision_candidates
  set status = 'accepted', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = candidate_row.id;
  return created_decision_id;
end;
$$;
revoke all on function public.accept_decision_candidate(uuid) from public;
grant execute on function public.accept_decision_candidate(uuid) to authenticated;
