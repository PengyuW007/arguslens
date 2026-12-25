begin;

-- Restrict the existing RPC to Windows. Both paths share freshness checks.
create function argus_private.store_snapshot(actor uuid, p_device uuid, p_platform text, p_payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare stamp bigint := (p_payload->>'collected')::bigint;
begin
  if stamp is null or abs(extract(epoch from now()) * 1000 - stamp) > 120000
    or exists (select from jsonb_array_elements(p_payload->'meters') m
               where (m->>'at')::bigint > stamp) then
    raise exception 'Invalid collection time';
  end if;
  -- Serialize observation checks with replacement of an existing row.
  perform 1 from public.desktop_snapshots
    where owner=actor and device=p_device for update;
  if exists (
    select from public.desktop_snapshots d,
      jsonb_array_elements(d.payload->'meters') prior,
      jsonb_array_elements(p_payload->'meters') incoming
    where d.owner=actor and d.device=p_device and d.received_at is not null
      and prior->>'id'=incoming->>'id'
      and (prior->>'account') is not distinct from (incoming->>'account')
      and (prior->>'at')::bigint > (incoming->>'at')::bigint
  ) then raise exception 'Obsolete observation'; end if;
  insert into public.desktop_snapshots as d(owner,device,platform,payload,received_at)
    values(actor,p_device,p_platform,p_payload,clock_timestamp())
    on conflict(owner,device) do update set platform=excluded.platform,
      payload=excluded.payload,received_at=excluded.received_at
    where d.received_at is null or d.platform=excluded.platform and (d.payload->>'collected')::bigint < stamp;
  if not found then raise exception 'Obsolete snapshot'; end if;
end
$$;

create or replace function argus_private.publish(p_device uuid, p_platform text, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := argus_private.live_owner();
begin
  if actor is null or p_platform is distinct from 'Windows' or not exists (
    select 1 from argus_private.writers where device = p_device
      and session_id = (current_setting('request.jwt.claims',true)::json->>'session_id')::uuid
      and expires_at > now() for share
  ) then
    raise insufficient_privilege;
  end if;
  perform argus_private.store_snapshot(actor, p_device, 'Windows', p_payload);
end
$$;

revoke all on function argus_private.store_snapshot(uuid,uuid,text,jsonb)
  from public, anon, authenticated;

-- Only an out-of-band project operator can insert a device. A bearer session
-- cannot create, replace, reactivate or reassign a pin.
create table argus_private.mac_keys (
  device uuid primary key,
  project text not null,
  owner uuid references auth.users(id) on delete cascade,
  public_key text not null check (octet_length(decode(public_key,'base64'))=91),
  key_id text unique not null check (key_id=encode(sha256(decode(public_key,'base64')),'base64')),
  revoked boolean not null default false
);
create table argus_private.mac_challenges (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  device uuid not null references argus_private.mac_keys(device) on delete cascade,
  key_id text not null,
  nonce uuid not null,
  expires_at timestamptz not null
);
create index mac_keys_owner_idx on argus_private.mac_keys(owner);
create index mac_challenges_device_idx on argus_private.mac_challenges(device);
alter table argus_private.mac_keys enable row level security;
alter table argus_private.mac_challenges enable row level security;
revoke all on argus_private.mac_keys, argus_private.mac_challenges from public, anon, authenticated;

create function argus_private.mac_exchange(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (p->>'owner')::uuid;
  sid uuid := (p->>'session')::uuid;
  installation uuid := (p->>'device')::uuid;
  kid text := p->>'key';
  challenge uuid := (p->>'nonce')::uuid;
  pin argus_private.mac_keys%rowtype;
begin
  if not exists (select 1 from auth.sessions where id=sid and user_id=actor
      and (not_after is null or not_after > now()) for share) then
    raise insufficient_privilege;
  end if;
  select * into pin from argus_private.mac_keys where device=installation
    and project=p->>'project' and key_id=kid and not revoked
    and (owner is null or owner=actor) for update;
  if not found then raise insufficient_privilege; end if;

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
  perform argus_private.store_snapshot(actor,installation,'Mac',p->'payload');
  return '{}'::jsonb;
end
$$;

create function public.mac_exchange(p jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select argus_private.mac_exchange(p)
$$;
revoke all on function public.mac_exchange(jsonb), argus_private.mac_exchange(jsonb)
  from public, anon, authenticated;
grant usage on schema argus_private to service_role;
grant execute on function public.mac_exchange(jsonb), argus_private.mac_exchange(jsonb) to service_role;
commit;
