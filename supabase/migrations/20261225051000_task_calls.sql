-- Keep the original limit for all other snapshot data. Allow one bounded
-- base64 call stream alongside it under the same owner and write policies.
alter table public.desktop_snapshots
  drop constraint desktop_snapshots_payload_check,
  add constraint desktop_snapshots_payload_check check (
    jsonb_typeof(payload) = 'object'
    and octet_length((payload - 'taskCallsV1')::text) <= 524288
    and (not (payload ? 'taskCallsV1') or (
      jsonb_typeof(payload->'taskCallsV1') = 'string'
      and octet_length(payload->>'taskCallsV1') <= 4194304
      and (payload->>'taskCallsV1') !~ '[^A-Za-z0-9+/=]'
    ))
  );
