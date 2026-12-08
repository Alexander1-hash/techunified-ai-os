-- THI Phase 1: private, organization-scoped research metadata and explicit role assignment.
-- This migration creates metadata tables only. It does not create a signal bucket or enable file uploads.

create table if not exists public.thi_research_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  research_role text not null check (research_role in ('principal_investigator','researcher','reviewer','data_steward')),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (organization_id, user_id)
);

create table if not exists public.thi_participants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  participant_code text not null check (participant_code ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$'),
  status text not null default 'active' check (status in ('active','inactive','withdrawn')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, participant_code),
  unique (organization_id, id)
);

create table if not exists public.thi_consents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  participant_id uuid not null,
  purpose text not null check (char_length(trim(purpose)) between 10 and 500),
  protocol text not null check (char_length(trim(protocol)) between 1 and 160),
  notice_version text not null check (char_length(trim(notice_version)) between 1 and 80),
  status text not null default 'active' check (status in ('active','withdrawn')),
  consented_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id, participant_id, id),
  foreign key (organization_id, participant_id)
    references public.thi_participants (organization_id, id) on delete cascade,
  check ((status = 'active' and withdrawn_at is null) or (status = 'withdrawn' and withdrawn_at is not null))
);

create table if not exists public.thi_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  device_name text not null check (char_length(trim(device_name)) between 1 and 120),
  vendor text not null check (char_length(trim(vendor)) between 1 and 120),
  model text not null check (char_length(trim(model)) between 1 and 120),
  modality text not null check (modality in ('eeg','semg')),
  firmware_version text,
  adapter_version text,
  status text not null default 'registered' check (status in ('registered','validation_pending','validated','retired')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table if not exists public.thi_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  participant_id uuid not null,
  consent_id uuid not null,
  device_id uuid not null,
  protocol text not null check (char_length(trim(protocol)) between 1 and 160),
  purpose text not null check (char_length(trim(purpose)) between 10 and 500),
  status text not null default 'planned' check (status in ('planned','recording','completed','cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, participant_id)
    references public.thi_participants (organization_id, id) on delete cascade,
  foreign key (organization_id, participant_id, consent_id)
    references public.thi_consents (organization_id, participant_id, id) on delete restrict,
  foreign key (organization_id, device_id)
    references public.thi_devices (organization_id, id) on delete restrict,
  check (ended_at is null or started_at is not null),
  check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.thi_audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  event_type text not null check (event_type in (
    'membership.assigned','membership.revoked','participant.created',
    'consent.recorded','consent.withdrawn','device.registered',
    'session.created','session.status_changed'
  )),
  target_type text not null check (target_type in ('membership','participant','consent','device','session')),
  target_id uuid not null,
  purpose text check (purpose is null or char_length(purpose) <= 500),
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 4096),
  created_at timestamptz not null default now()
);

create index if not exists thi_memberships_user_org_idx on public.thi_research_memberships(user_id, organization_id) where revoked_at is null;
create index if not exists thi_participants_org_created_idx on public.thi_participants(organization_id, created_at desc);
create index if not exists thi_consents_org_participant_status_idx on public.thi_consents(organization_id, participant_id, status);
create index if not exists thi_devices_org_modality_idx on public.thi_devices(organization_id, modality, status);
create index if not exists thi_sessions_org_created_idx on public.thi_sessions(organization_id, created_at desc);
create index if not exists thi_sessions_org_participant_idx on public.thi_sessions(organization_id, participant_id, created_at desc);
create index if not exists thi_audit_org_created_idx on public.thi_audit_events(organization_id, created_at desc);

create or replace function public.thi_has_active_role(p_organization_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.thi_research_memberships m
    join public.profiles p on p.id = m.user_id
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.revoked_at is null
      and p.organization_id = p_organization_id
      and m.research_role = any(p_roles)
  );
$$;

create or replace function public.thi_is_organization_admin(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.organization_id = p_organization_id
      and p.role in ('Owner','Admin')
  );
$$;

revoke all on function public.thi_has_active_role(uuid,text[]) from public;
revoke all on function public.thi_is_organization_admin(uuid) from public;
grant execute on function public.thi_has_active_role(uuid,text[]) to authenticated;
grant execute on function public.thi_is_organization_admin(uuid) to authenticated;

create or replace function public.thi_set_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end; $$;
revoke all on function public.thi_set_updated_at() from public;

drop trigger if exists thi_participants_updated_at on public.thi_participants;
create trigger thi_participants_updated_at before update on public.thi_participants
for each row execute function public.thi_set_updated_at();
drop trigger if exists thi_devices_updated_at on public.thi_devices;
create trigger thi_devices_updated_at before update on public.thi_devices
for each row execute function public.thi_set_updated_at();
drop trigger if exists thi_sessions_updated_at on public.thi_sessions;
create trigger thi_sessions_updated_at before update on public.thi_sessions
for each row execute function public.thi_set_updated_at();

alter table public.thi_research_memberships enable row level security;
alter table public.thi_participants enable row level security;
alter table public.thi_consents enable row level security;
alter table public.thi_devices enable row level security;
alter table public.thi_sessions enable row level security;
alter table public.thi_audit_events enable row level security;

drop policy if exists thi_memberships_select on public.thi_research_memberships;
create policy thi_memberships_select on public.thi_research_memberships
for select to authenticated using (
  user_id = auth.uid() or public.thi_is_organization_admin(organization_id)
);
drop policy if exists thi_memberships_insert on public.thi_research_memberships;
create policy thi_memberships_insert on public.thi_research_memberships
for insert to authenticated with check (
  public.thi_is_organization_admin(organization_id)
  and exists (select 1 from public.profiles p where p.id = user_id and p.organization_id = thi_research_memberships.organization_id)
  and assigned_by = auth.uid()
);
drop policy if exists thi_memberships_update on public.thi_research_memberships;
create policy thi_memberships_update on public.thi_research_memberships
for update to authenticated using (public.thi_is_organization_admin(organization_id))
with check (public.thi_is_organization_admin(organization_id));
drop policy if exists thi_memberships_delete on public.thi_research_memberships;
create policy thi_memberships_delete on public.thi_research_memberships
for delete to authenticated using (public.thi_is_organization_admin(organization_id));

drop policy if exists thi_participants_select on public.thi_participants;
create policy thi_participants_select on public.thi_participants
for select to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','reviewer','data_steward'])
);
drop policy if exists thi_participants_insert on public.thi_participants;
create policy thi_participants_insert on public.thi_participants
for insert to authenticated with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
  and created_by = auth.uid()
);
drop policy if exists thi_participants_update on public.thi_participants;
create policy thi_participants_update on public.thi_participants
for update to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
) with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
);

drop policy if exists thi_consents_select on public.thi_consents;
create policy thi_consents_select on public.thi_consents
for select to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','reviewer','data_steward'])
);
drop policy if exists thi_consents_insert on public.thi_consents;
create policy thi_consents_insert on public.thi_consents
for insert to authenticated with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
  and created_by = auth.uid()
  and exists (
    select 1 from public.thi_participants p
    where p.id = thi_consents.participant_id and p.organization_id = thi_consents.organization_id and p.status = 'active'
  )
);
drop policy if exists thi_consents_withdraw on public.thi_consents;
create policy thi_consents_withdraw on public.thi_consents
for update to authenticated using (
  status = 'active'
  and public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
) with check (status = 'withdrawn' and withdrawn_at is not null);

drop policy if exists thi_devices_select on public.thi_devices;
create policy thi_devices_select on public.thi_devices
for select to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','reviewer','data_steward'])
);
drop policy if exists thi_devices_insert on public.thi_devices;
create policy thi_devices_insert on public.thi_devices
for insert to authenticated with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
  and created_by = auth.uid()
);
drop policy if exists thi_devices_update on public.thi_devices;
create policy thi_devices_update on public.thi_devices
for update to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
) with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
);

drop policy if exists thi_sessions_select on public.thi_sessions;
create policy thi_sessions_select on public.thi_sessions
for select to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','reviewer','data_steward'])
);
drop policy if exists thi_sessions_insert on public.thi_sessions;
create policy thi_sessions_insert on public.thi_sessions
for insert to authenticated with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
  and created_by = auth.uid()
  and exists (
    select 1 from public.thi_consents c
    where c.id = thi_sessions.consent_id
      and c.organization_id = thi_sessions.organization_id
      and c.participant_id = thi_sessions.participant_id
      and c.status = 'active'
      and c.purpose = thi_sessions.purpose
  )
  and exists (
    select 1 from public.thi_participants p
    where p.id = thi_sessions.participant_id and p.organization_id = thi_sessions.organization_id and p.status = 'active'
  )
);
drop policy if exists thi_sessions_update on public.thi_sessions;
create policy thi_sessions_update on public.thi_sessions
for update to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
) with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
  and (
    (exists (select 1 from public.thi_consents c where c.id = thi_sessions.consent_id and c.organization_id = thi_sessions.organization_id and c.participant_id = thi_sessions.participant_id and c.status = 'active') and exists (select 1 from public.thi_participants p where p.id = thi_sessions.participant_id and p.organization_id = thi_sessions.organization_id and p.status = 'active'))
    or status = 'cancelled'
  )
);

drop policy if exists thi_audit_select on public.thi_audit_events;
create policy thi_audit_select on public.thi_audit_events
for select to authenticated using (
  public.thi_has_active_role(organization_id, array['principal_investigator','data_steward'])
);
drop policy if exists thi_audit_insert on public.thi_audit_events;
create policy thi_audit_insert on public.thi_audit_events
for insert to authenticated with check (
  public.thi_has_active_role(organization_id, array['principal_investigator','researcher','data_steward'])
  and actor_id = auth.uid()
);

revoke all on public.thi_research_memberships, public.thi_participants, public.thi_consents,
  public.thi_devices, public.thi_sessions, public.thi_audit_events from anon, authenticated;
grant select, insert on public.thi_research_memberships to authenticated;
grant update (research_role, revoked_at) on public.thi_research_memberships to authenticated;
grant select, insert on public.thi_participants, public.thi_devices, public.thi_sessions to authenticated;
grant select, insert on public.thi_consents to authenticated;
grant update (status, withdrawn_at) on public.thi_consents to authenticated;
grant select, insert on public.thi_audit_events to authenticated;
grant update (status) on public.thi_participants to authenticated;
grant update (status, firmware_version, adapter_version) on public.thi_devices to authenticated;
grant update (status, started_at, ended_at) on public.thi_sessions to authenticated;


-- Automatically append audit events for the creation and lifecycle transitions that matter.
create or replace function public.thi_write_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb;
  v_actor uuid;
  v_org uuid;
  v_target uuid;
  v_event text;
  v_target_type text;
  v_purpose text;
  v_metadata jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
  end if;
  v_org := (v_new->>'organization_id')::uuid;
  v_target := (v_new->>'id')::uuid;
  v_actor := coalesce(auth.uid(), nullif(v_new->>'created_by','')::uuid, nullif(v_new->>'assigned_by','')::uuid);
  v_target_type := case tg_table_name
    when 'thi_research_memberships' then 'membership'
    when 'thi_participants' then 'participant'
    when 'thi_consents' then 'consent'
    when 'thi_devices' then 'device'
    when 'thi_sessions' then 'session'
  end;
  v_purpose := nullif(v_new->>'purpose','');

  if tg_op = 'INSERT' then
    v_event := case tg_table_name
      when 'thi_research_memberships' then 'membership.assigned'
      when 'thi_participants' then 'participant.created'
      when 'thi_consents' then 'consent.recorded'
      when 'thi_devices' then 'device.registered'
      when 'thi_sessions' then 'session.created'
    end;
  elsif tg_op = 'UPDATE' then
    if tg_table_name = 'thi_research_memberships' and v_old->>'revoked_at' is null and v_new->>'revoked_at' is not null then
      v_event := 'membership.revoked';
    elsif tg_table_name = 'thi_research_memberships' and v_old->>'revoked_at' is not null and v_new->>'revoked_at' is null then
      v_event := 'membership.assigned';
    elsif tg_table_name = 'thi_consents' and v_old->>'status' = 'active' and v_new->>'status' = 'withdrawn' then
      v_event := 'consent.withdrawn';
    elsif tg_table_name = 'thi_sessions' and v_old->>'status' is distinct from v_new->>'status' then
      v_event := 'session.status_changed';
    end if;
  end if;

  if v_event is not null and v_actor is not null and v_org is not null and v_target is not null then
    v_metadata := jsonb_strip_nulls(jsonb_build_object(
      'status', v_new->>'status',
      'research_role', v_new->>'research_role',
      'modality', v_new->>'modality'
    ));
    insert into public.thi_audit_events (organization_id, actor_id, event_type, target_type, target_id, purpose, metadata)
    values (v_org, v_actor, v_event, v_target_type, v_target, v_purpose, v_metadata);
  end if;
  return new;
end;
$$;
revoke all on function public.thi_write_audit_event() from public;

drop trigger if exists thi_membership_audit on public.thi_research_memberships;
create trigger thi_membership_audit after insert or update on public.thi_research_memberships
for each row execute function public.thi_write_audit_event();
drop trigger if exists thi_participant_audit on public.thi_participants;
create trigger thi_participant_audit after insert on public.thi_participants
for each row execute function public.thi_write_audit_event();
drop trigger if exists thi_consent_audit on public.thi_consents;
create trigger thi_consent_audit after insert or update on public.thi_consents
for each row execute function public.thi_write_audit_event();
drop trigger if exists thi_device_audit on public.thi_devices;
create trigger thi_device_audit after insert on public.thi_devices
for each row execute function public.thi_write_audit_event();
drop trigger if exists thi_session_audit on public.thi_sessions;
create trigger thi_session_audit after insert or update on public.thi_sessions
for each row execute function public.thi_write_audit_event();

-- Deliberately no DELETE grants/policies for participant, consent, device, session, or audit records.
-- Raw signal storage is deliberately not provisioned until a server-authorized upload workflow exists.
