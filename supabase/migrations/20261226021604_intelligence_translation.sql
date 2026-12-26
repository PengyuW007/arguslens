-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

begin;
alter table argus_news.articles add column translation jsonb,
  add column retry_after timestamptz;

create function argus_news.invalidate_translation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.translation := null;
  new.retry_after := null;
  return new;
end
$$;
revoke all on function argus_news.invalidate_translation() from public, anon, authenticated;
create trigger article_revision before update of title,description on argus_news.articles
  for each row when ((old.title,old.description) is distinct from (new.title,new.description))
  execute function argus_news.invalidate_translation();

-- Charge attempts before contacting the free endpoint, including failures.
create table argus_news.translation_usage (
  reserved timestamptz not null default clock_timestamp(),
  bytes integer not null check (bytes between 1 and 4500)
);
alter table argus_news.translation_usage enable row level security;
revoke all on argus_news.translation_usage from public, anon, authenticated;
grant select,insert,delete on argus_news.translation_usage to service_role;
create policy translation_worker on argus_news.translation_usage for all to service_role using(true) with check(true);

create function public.claim_news_translation() returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  article record;
  remaining integer;
begin
  lock table argus_news.translation_usage in share row exclusive mode;
  delete from argus_news.translation_usage where reserved < now() - interval '24 hours';
  select 4500 - coalesce(sum(bytes),0) into remaining from argus_news.translation_usage;
  select a.url,a.title,a.description,octet_length(a.title)+octet_length(a.description) as cost
    into article from argus_news.articles a
    join argus_news.sources s using(source)
    where a.translation is null and (a.retry_after is null or a.retry_after <= now())
      and s.succeeded > extract(epoch from now())*1000-86400000
      and octet_length(a.title)+octet_length(a.description) <= remaining
    order by a.published desc,a.url limit 1 for update of a;
  if not found then return null; end if;
  insert into argus_news.translation_usage(bytes) values(article.cost);
  update argus_news.articles set retry_after=now()+interval '6 hours' where url=article.url;
  return jsonb_build_object('url',article.url,'title',article.title,'description',article.description);
end
$$;

create function public.save_news_translation(original jsonb, headline text, summary text)
returns void language sql security invoker set search_path = '' as $$
  update argus_news.articles set translation=jsonb_build_object('title',headline,'description',summary)
    where url=original->>'url' and title=original->>'title' and description=original->>'description'
      and translation is null and length(trim(headline)) between 1 and 440
      and length(summary)<=1200 and (description='')=(trim(summary)='')
$$;
revoke all on function public.claim_news_translation(), public.save_news_translation(jsonb,text,text)
  from public, anon, authenticated;
grant execute on function public.claim_news_translation(), public.save_news_translation(jsonb,text,text) to service_role;
create or replace function public.read_public_intelligence()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with clock as (select floor(extract(epoch from now())*1000)::bigint as ms),
  recent as (
    select a.url, a.source, a.title, a.description, a.translation as zh, a.topic, a.published as at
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
