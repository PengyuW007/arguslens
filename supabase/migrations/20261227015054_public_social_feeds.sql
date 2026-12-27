-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

begin;

create table argus_news.social_sources (
  author text primary key check (author in ('thsottiaux','OpenAIDevs','sama')),
  attempted bigint not null default 0,
  succeeded bigint not null default 0 check (succeeded between 0 and attempted)
);
insert into argus_news.social_sources(author) values ('thsottiaux'),('OpenAIDevs'),('sama');

create table argus_news.social_posts (
  author text not null references argus_news.social_sources,
  url text primary key check (length(url) <= 360 and (
    url ~ ('^https://x[.]com/' || author || '/status/[0-9]{15,20}$') or
    (author = 'thsottiaux' and url ~ '^https://bsky[.]app/profile/did:plc:rcelwndiefenpjvnm6uood4t/post/[a-z0-9]+$'))),
  published bigint not null check (published > 0),
  topic text not null check (topic in ('model','product','plan')),
  title text not null check (length(trim(title)) between 1 and 820 and length(title) <= 820)
);

-- Persist only deadlines. A worker restart cannot reset a mirror's retry interval.
create table argus_news.social_schedule (
  name text primary key check (name in ('primary','alternate','bluesky','thsottiaux','replies','OpenAIDevs','sama')),
  retry_at bigint not null check (retry_at between 0 and 9007199254740991)
);
alter table argus_news.social_sources enable row level security;
alter table argus_news.social_posts enable row level security;
alter table argus_news.social_schedule enable row level security;
revoke all on argus_news.social_sources, argus_news.social_posts, argus_news.social_schedule
  from public, anon, authenticated, service_role;
grant select on argus_news.social_sources, argus_news.social_posts to anon, authenticated, service_role;
grant update (attempted,succeeded) on argus_news.social_sources to service_role;
grant insert,update,delete on argus_news.social_posts to service_role;
grant select,insert,update on argus_news.social_schedule to service_role;
create policy read_sources on argus_news.social_sources for select to anon, authenticated using (true);
create policy read_posts on argus_news.social_posts for select to anon, authenticated using (true);
create policy write_sources on argus_news.social_sources for all to service_role using (true) with check (true);
create policy write_posts on argus_news.social_posts for all to service_role using (true) with check (true);
create policy manage_schedule on argus_news.social_schedule for all to service_role using (true) with check (true);

create function public.read_social_schedule()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(name,retry_at),'{}'::jsonb) from argus_news.social_schedule
$$;
revoke all on function public.read_social_schedule() from public, anon, authenticated;
grant execute on function public.read_social_schedule() to service_role;

-- Keep the existing validation, translation and reset history in the same transaction.
alter function public.store_public_intelligence(bigint,jsonb) rename to store_news_and_resets;
alter function public.store_news_and_resets(bigint,jsonb) set schema argus_news;
alter function public.read_public_intelligence() rename to read_news_and_resets;
alter function public.read_news_and_resets() set schema argus_news;

create function public.store_public_intelligence(checked bigint, feeds jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  account text;
  batch jsonb;
begin
  perform argus_news.store_news_and_resets(checked,feeds);
  insert into argus_news.social_schedule as s(name,retry_at)
    select key,value::bigint from jsonb_each_text(feeds->'holds')
    on conflict (name) do update set retry_at = greatest(s.retry_at,excluded.retry_at);
  for account in select author from argus_news.social_sources order by author loop
    -- Missing means deferred or a legacy writer. JSON null records a failed check.
    if not coalesce((feeds->'social') ? account,false) then continue; end if;
    batch := nullif(feeds->'social'->account,'null'::jsonb);
    if jsonb_array_length(batch) > 20 then raise exception 'Invalid social batch'; end if;
    update argus_news.social_sources set attempted = checked,
      succeeded = case when batch is null then succeeded else checked end
      where author = account and attempted < checked;
    if not found or batch is null then continue; end if;
    insert into argus_news.social_posts as p(author,url,published,topic,title)
      select account,x.url,x.at,x.topic,x.title from jsonb_to_recordset(batch)
        x(url text,at bigint,topic text,title text)
      where x.at <= checked
      on conflict (url) do update set topic = excluded.topic, title = excluded.title
        where (p.topic,p.title) is distinct from (excluded.topic,excluded.title);
    delete from argus_news.social_posts where author = account and url in (
      select url from argus_news.social_posts where author = account order by published desc,url offset 20
    );
  end loop;
end
$$;
revoke all on function public.store_public_intelligence(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.store_public_intelligence(bigint,jsonb) to service_role;

create function public.read_public_intelligence()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with news as (select argus_news.read_news_and_resets() as data)
  select data || jsonb_build_object('social',(
    select jsonb_object_agg(s.author,jsonb_build_object(
      'checked',s.succeeded,'failed',s.succeeded = 0 or s.attempted <> s.succeeded,
      'items',coalesce((
        select jsonb_agg(jsonb_build_object('url',p.url,'topic',p.topic,'title',p.title,
          'at',p.published) order by p.published desc,p.url)
        from argus_news.social_posts p where p.author = s.author and p.published <= s.succeeded
          and (data->>'now')::bigint - s.succeeded between 0 and 86399999
      ),'[]'::jsonb)))
    from argus_news.social_sources s
  )) from news
$$;
revoke all on function public.read_public_intelligence() from public;
grant execute on function public.read_public_intelligence() to anon, authenticated;
commit;
