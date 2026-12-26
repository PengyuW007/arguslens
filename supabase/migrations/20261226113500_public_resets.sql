-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

begin;
create domain argus_news.reset_link as text check (length(value) <= 360 and
  value ~ '^https://(x[.]com/thsottiaux/status/[0-9]{15,20}|bsky[.]app/profile/did:plc:rcelwndiefenpjvnm6uood4t/post/[a-z0-9]+)$');
create table argus_news.reset_posts (
  url argus_news.reset_link primary key,
  reference argus_news.reset_link,
  published bigint not null check (published > 0),
  body text not null check (length(body) between 1 and 1500),
  reply boolean not null
);
create table argus_news.reset_check (
  singleton boolean primary key check (singleton),
  attempted bigint not null,
  succeeded bigint not null check (succeeded between 0 and attempted),
  partial boolean not null
);
insert into argus_news.reset_check values (true,0,0,true);
alter table argus_news.reset_posts enable row level security;
alter table argus_news.reset_check enable row level security;
revoke all on argus_news.reset_posts, argus_news.reset_check from public, anon, authenticated, service_role;
grant select on argus_news.reset_posts, argus_news.reset_check to anon, authenticated, service_role;
grant insert, update, delete on argus_news.reset_posts to service_role;
grant update on argus_news.reset_check to service_role;
create policy read_posts on argus_news.reset_posts for select to anon, authenticated using (true);
create policy read_check on argus_news.reset_check for select to anon, authenticated using (true);
create policy collect_posts on argus_news.reset_posts for all to service_role using (true) with check (true);
create policy collect_check on argus_news.reset_check for all to service_role using (true) with check (true);

-- Reuse the original timestamp checks and translated article projection.
alter function public.store_public_intelligence(bigint,jsonb) set schema argus_news;
alter function public.read_public_intelligence() set schema argus_news;

create function public.store_public_intelligence(checked bigint, feeds jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  batch jsonb := nullif(feeds #> '{resets,posts}', 'null'::jsonb);
begin
  perform argus_news.store_public_intelligence(checked,feeds);
  if not (feeds ? 'resets') then return; end if;
  if jsonb_array_length(batch) > 80 then raise exception 'Invalid reset batch'; end if;
  update argus_news.reset_check set attempted = checked,
    succeeded = case when batch is null then succeeded else checked end,
    partial = batch is null or coalesce((feeds #>> '{resets,partial}')::boolean,true)
    where attempted < checked;
  if not found or batch is null then return; end if;
  insert into argus_news.reset_posts(url,reference,published,body,reply)
    select x.url,x.reference,x.at,x.text,x.reply from jsonb_to_recordset(batch)
      x(url text,reference text,at bigint,text text,reply boolean)
    where x.at between checked - 604800000 and checked
    on conflict (url) do update set reference = excluded.reference, body = excluded.body,
      reply = excluded.reply;
  delete from argus_news.reset_posts where published < checked - 604800000 or url in
    (select url from argus_news.reset_posts order by published desc,url offset 80);
end
$$;

create function public.read_public_intelligence()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with news as (select argus_news.read_public_intelligence() as data)
  select data || jsonb_build_object('resets',jsonb_build_object(
    'checked',succeeded,'failed',partial,'posts',coalesce((
      select jsonb_agg(jsonb_build_object('url',url,'reference',reference,'text',body,
        'at',published,'reply',reply) order by published desc,url)
      from argus_news.reset_posts
      where (data->>'now')::bigint - succeeded between 0 and 86399999
        and (data->>'now')::bigint - published between 0 and 604800000
    ),'[]'::jsonb)))
  from news cross join argus_news.reset_check
$$;
revoke all on function public.store_public_intelligence(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.store_public_intelligence(bigint,jsonb) to service_role;
revoke all on function public.read_public_intelligence() from public;
grant execute on function public.read_public_intelligence() to anon, authenticated;
commit;
