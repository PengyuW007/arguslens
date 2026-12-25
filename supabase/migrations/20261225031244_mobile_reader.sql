begin;
create schema argus_private;
revoke all on schema argus_private from public, anon, authenticated;
grant usage on schema argus_private to authenticated;

-- Only an operator with independent proof of the desktop session can enroll it.
create table argus_private.writers (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  device uuid not null,
  expires_at timestamptz not null
);
revoke all on argus_private.writers from public, anon, authenticated;
alter table argus_private.writers enable row level security;

drop policy own_desktops on public.desktop_snapshots;
revoke all on public.desktop_snapshots from public, anon, authenticated;
-- Never serve legacy rows written before the trust boundary was installed.
alter table public.desktop_snapshots add column received_at timestamptz;

create function argus_private.live_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from auth.sessions
  where id = (current_setting('request.jwt.claims',true)::json->>'session_id')::uuid
    and user_id = auth.uid() and (not_after is null or not_after > now())
$$;

create function argus_private.publish(p_device uuid, p_platform text, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := argus_private.live_owner();
  stamp bigint := (p_payload->>'collected')::bigint;
begin
  if actor is null or not exists (
    select 1 from argus_private.writers where device = p_device
      and session_id = (current_setting('request.jwt.claims',true)::json->>'session_id')::uuid
      and expires_at > now() for share
  ) then
    raise insufficient_privilege;
  end if;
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
    where d.received_at is null or (d.payload->>'collected')::bigint < stamp;
  if not found then raise exception 'Obsolete snapshot'; end if;
end
$$;

create function argus_private.monitor() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := argus_private.live_owner();
begin
  if actor is null then raise insufficient_privilege; end if;
  return jsonb_build_object('owner',actor,'now',floor(extract(epoch from now())*1000),
    'devices',coalesce((select jsonb_agg(jsonb_build_object(
      'device',device,'platform',platform,'payload',payload,
      'received',floor(extract(epoch from received_at)*1000)) order by received_at desc, device)
      from public.desktop_snapshots where owner=actor and received_at is not null),'[]'::jsonb));
end
$$;

create function public.publish_desktop(p_device uuid,p_platform text,p_payload jsonb)
returns void language sql security invoker set search_path = '' as $$
  select argus_private.publish(p_device,p_platform,p_payload)
$$;
create function public.read_monitor() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select argus_private.monitor()
$$;
revoke all on all functions in schema argus_private from public, anon, authenticated;
grant execute on function argus_private.publish(uuid,text,jsonb), argus_private.monitor() to authenticated;
revoke all on function public.publish_desktop(uuid,text,jsonb), public.read_monitor() from public, anon;
grant execute on function public.publish_desktop(uuid,text,jsonb), public.read_monitor() to authenticated;
commit;
