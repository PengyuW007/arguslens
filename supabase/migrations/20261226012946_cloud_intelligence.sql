-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

begin;

-- Only public publisher metadata lives here. Keep this schema off the Data API.
create schema argus_news;
revoke all on schema argus_news from public, anon, authenticated, service_role;
grant usage on schema argus_news to anon, authenticated, service_role;

create table argus_news.sources (
  source text primary key check (source in ('OpenAI','Cursor','Gemini')),
  attempted bigint not null default 0,
  succeeded bigint not null default 0 check (succeeded between 0 and attempted)
);
insert into argus_news.sources(source) values ('OpenAI'), ('Cursor'), ('Gemini');

create table argus_news.articles (
  source text not null references argus_news.sources,
  url text primary key check (length(url) <= 360 and case source
    when 'OpenAI' then url ~ '^https://openai[.]com/index/[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*$'
    when 'Cursor' then url ~ '^https://cursor[.]com/changelog/[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*$'
    when 'Gemini' then url ~ '^https://blog[.]google/(products-and-platforms|innovation-and-ai|technology|products)/[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*$'
    else false end),
  topic text not null check (topic in ('model','product','plan')),
  title text not null check (length(title) between 1 and 220),
  description text not null check (length(description) <= 600),
  published bigint not null check (published > 0)
);
alter table argus_news.sources enable row level security;
alter table argus_news.articles enable row level security;
revoke all on argus_news.sources, argus_news.articles from public, anon, authenticated, service_role;
grant select on argus_news.sources, argus_news.articles to anon, authenticated, service_role;
grant update (attempted, succeeded) on argus_news.sources to service_role;
grant insert, update, delete on argus_news.articles to service_role;
create policy read_sources on argus_news.sources for select to anon, authenticated using (true);
create policy read_articles on argus_news.articles for select to anon, authenticated using (true);
create policy collect_sources on argus_news.sources for all to service_role using (true) with check (true);
create policy collect_articles on argus_news.articles for all to service_role using (true) with check (true);

create function public.store_public_intelligence(checked bigint, feeds jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  publisher text;
  batch jsonb;
begin
  if checked is null or abs(extract(epoch from now()) * 1000 - checked) > 120000
     or jsonb_typeof(feeds) is distinct from 'object' then
    raise exception 'Invalid collection';
  end if;
  for publisher in select source from argus_news.sources order by source loop
    batch := nullif(feeds->publisher, 'null'::jsonb);
    if not (feeds ? publisher) or jsonb_array_length(batch) > 40 then
      raise exception 'Invalid source batch';
    end if;
    -- Serialize overlapping runs and preserve the last good batch after a failed check.
    update argus_news.sources set attempted = checked,
      succeeded = case when batch is null then succeeded else checked end
      where source = publisher and attempted < checked;
    if not found or batch is null then continue; end if;

    insert into argus_news.articles as a(source, url, topic, title, description, published)
      select publisher, x.url, x.topic, x.title, x.description, x.at
      from jsonb_to_recordset(batch) x(url text, topic text, title text, description text, at bigint)
      where x.at <= checked
      on conflict (url) do update set topic = excluded.topic, title = excluded.title,
        description = excluded.description, published = excluded.published
      where (a.topic,a.title,a.description,a.published) is distinct from
        (excluded.topic,excluded.title,excluded.description,excluded.published);
    delete from argus_news.articles where source = publisher and url in (
      select url from argus_news.articles where source = publisher
      order by published desc, url offset 40
    );
  end loop;
end
$$;
revoke all on function public.store_public_intelligence(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.store_public_intelligence(bigint,jsonb) to service_role;

create function public.read_public_intelligence()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with clock as (select floor(extract(epoch from now())*1000)::bigint as ms),
  recent as (
    select a.url, a.source, a.title, a.description, a.topic, a.published as at
    from argus_news.articles a join argus_news.sources s using (source), clock
    where clock.ms - s.succeeded between 0 and 86399999 and a.published <= clock.ms
    order by a.published desc, a.url limit 40
  )
  select jsonb_build_object('now', clock.ms,
    'sources', (select jsonb_object_agg(source, jsonb_build_object(
      'checked', succeeded, 'failed', attempted <> succeeded or succeeded = 0))
      from argus_news.sources),
    'items', coalesce((select jsonb_agg(recent order by recent.at desc, recent.url) from recent), '[]'::jsonb))
  from clock
$$;
revoke all on function public.read_public_intelligence() from public;
grant execute on function public.read_public_intelligence() to anon, authenticated;
commit;
