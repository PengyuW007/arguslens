-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

begin;
-- Retain historical snapshots and pins. Never convert a bearer grant to a permanent key.
revoke execute on function public.publish_desktop(uuid,text,jsonb),
  argus_private.publish(uuid,text,jsonb) from public,anon,authenticated;

alter table argus_private.mac_keys
  add column platform text not null default 'Mac' check (platform in ('Mac','Windows')),
  add column self_enrolled boolean not null default false;

create table argus_private.desktop_logins (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  project text not null,
  device uuid not null,
  platform text not null check (platform in ('Mac','Windows')),
  key_id text not null,
  login_intent uuid,
  nonce uuid,
  expires_at timestamptz
);
alter table argus_private.desktop_logins enable row level security;
revoke all on argus_private.desktop_logins from public,anon,authenticated;

-- This private function is callable only by the service verifier. It receives
-- the subject and session from GoTrue, never from the posted JSON identity.
create or replace function argus_private.mac_exchange(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (p->>'owner')::uuid;
  sid uuid := (p->>'session')::uuid;
  installation uuid := (p->>'device')::uuid;
  kid text := p->>'key';
  challenge uuid := (p->>'nonce')::uuid;
  os text := coalesce(p->>'platform','Mac');
  intent uuid := (p->>'intent')::uuid;
  started timestamptz;
  pin argus_private.mac_keys%rowtype;
begin
  select created_at into started from auth.sessions where id=sid and user_id=actor
    and (not_after is null or not_after > clock_timestamp()) for share;
  if not found or os not in ('Mac','Windows') then raise insufficient_privilege; end if;

  if p->>'action'='capabilities' then return jsonb_build_object('version',2); end if;

  -- Only the fresh password or PKCE exchange in desktop-login calls this.
  -- A refresh or a second registration cannot change the original commitment.
  if p->>'action'='login' then
    if intent is null or started is null or started < clock_timestamp()-interval '2 minutes' then
      raise insufficient_privilege;
    end if;
    insert into argus_private.desktop_logins(session_id,project,device,platform,key_id,login_intent)
      values(sid,p->>'project',installation,os,kid,intent);
    return '{}'::jsonb;
  end if;

  select * into pin from argus_private.mac_keys where device=installation for update;
  if found then
    if pin.project is distinct from p->>'project' or pin.key_id is distinct from kid
      or pin.platform<>os or pin.revoked or (pin.owner is not null and pin.owner<>actor)
      or (pin.self_enrolled and not exists (
        select from argus_private.desktop_logins where session_id=sid and project=pin.project
          and device=installation and platform=os and key_id=kid for share
      )) then raise insufficient_privilege; end if;
    if p->>'action'='enroll' then raise insufficient_privilege; end if;
  else
    if intent is null or started is null or started < clock_timestamp()-interval '10 minutes'
      or exists (select from argus_private.mac_keys where key_id=kid)
      or exists (select from public.desktop_snapshots where device=installation) then
      raise insufficient_privilege;
    end if;
    if p->>'action'='begin' then
      challenge := gen_random_uuid();
      update argus_private.desktop_logins set nonce=challenge,expires_at=clock_timestamp()+interval '2 minutes'
        where session_id=sid and project=p->>'project' and device=installation
          and platform=os and key_id=kid and login_intent=intent;
      if not found then raise insufficient_privilege; end if;
      return jsonb_build_object('registration',challenge);
    end if;
    if p->>'action' is distinct from 'enroll' then raise insufficient_privilege; end if;
    -- Consume the registration challenge once. Retain the session binding
    -- so even a reader with the same account cannot request a new upload.
    update argus_private.desktop_logins set nonce=null,expires_at=null,login_intent=null
      where session_id=sid and project=p->>'project' and device=installation and platform=os
        and key_id=kid and login_intent=intent and nonce=challenge and expires_at>clock_timestamp();
    if not found then raise insufficient_privilege; end if;
    insert into argus_private.mac_keys(project,owner,device,platform,key_id,public_key,self_enrolled)
      values(p->>'project',actor,installation,os,kid,p->>'publicKey',true);
    return '{}'::jsonb;
  end if;

  if p->>'action'='begin' then
    challenge := gen_random_uuid();
    insert into argus_private.mac_challenges values(sid,installation,kid,challenge,now()+interval '2 minutes')
      on conflict(session_id) do update set device=excluded.device,key_id=excluded.key_id,
        nonce=excluded.nonce,expires_at=excluded.expires_at;
    return jsonb_build_object('nonce',challenge);
  end if;
  if not exists (select 1 from argus_private.mac_challenges
      where session_id=sid and device=installation and key_id=kid
        and nonce=challenge and expires_at>clock_timestamp() for update) then
    raise insufficient_privilege;
  end if;
  if p->>'action'='lookup' then
    return jsonb_build_object('publicKey',pin.public_key);
  end if;
  if p->>'action' is distinct from 'commit'
      or p->>'publicKey' is distinct from pin.public_key then
    raise insufficient_privilege;
  end if;

  -- The verifier proved possession of the pinned key for this exact session
  -- and payload. A failed write also rolls back the first owner assignment.
  delete from argus_private.mac_challenges where session_id=sid and nonce=challenge;
  if not found then raise insufficient_privilege; end if;
  if pin.owner is null then
    update argus_private.mac_keys set owner=actor where device=installation;
  end if;
  perform argus_private.store_snapshot(actor,installation,os,p->'payload');
  return '{}'::jsonb;
end
$$;

revoke all on function argus_private.mac_exchange(jsonb) from public,anon,authenticated;
grant execute on function argus_private.mac_exchange(jsonb) to service_role;
commit;
