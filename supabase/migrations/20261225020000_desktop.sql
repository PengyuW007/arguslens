create table public.desktop_snapshots (
  owner uuid not null references auth.users(id) on delete cascade,
  device uuid not null,
  platform text not null check (platform in ('Mac','Windows')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 524288),
  primary key (owner, device)
);
alter table public.desktop_snapshots enable row level security;
revoke all on public.desktop_snapshots from public, anon, authenticated;
grant select, insert, update on public.desktop_snapshots to authenticated;
create policy own_desktops on public.desktop_snapshots for all to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
