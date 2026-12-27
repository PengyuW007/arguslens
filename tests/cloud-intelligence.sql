-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

-- Run on a disposable, freshly migrated database with synthetic roles only.
begin;
set local role service_role;
do $$
declare
  stamp bigint := floor(extract(epoch from now())*1000) - 1000;
  sample jsonb := jsonb_build_object('at',stamp,'title','Test','topic','model',
    'description','','url','https://openai.com/index/sample','device','omit');
  batch jsonb := jsonb_build_object('OpenAI',jsonb_build_array(sample),'Cursor','[]'::jsonb,'Gemini',null);
begin
  batch := batch || jsonb_build_object('resets',jsonb_build_object('partial',false,'posts',
    jsonb_build_array(jsonb_build_object('url','https://x.com/thsottiaux/status/2136547424890200433',
      'at',stamp,'text','Codex reset','reply',false,'account','omit'))));
  perform public.store_public_intelligence(stamp,batch);
  perform public.store_public_intelligence(stamp+2,
    jsonb_set(batch,'{OpenAI,0,title}','"Correction"'));
  perform public.store_public_intelligence(stamp+1,batch);
  perform public.store_public_intelligence(stamp+3,jsonb_set(batch,'{OpenAI}','null'));
  perform public.store_public_intelligence(stamp+5,jsonb_set(jsonb_set(batch,'{OpenAI}','null'),'{resets,posts}','null'));
  perform public.store_public_intelligence(stamp+4,jsonb_set(batch,'{resets,posts,0,text}','"Older"'));
  assert (select count(*) = 1 from argus_news.articles);
  begin
    perform public.store_public_intelligence(stamp+6,
      jsonb_set(batch,'{OpenAI,0,url}','"https://example.test/index/sample"'));
    raise exception 'Accepted unsupported source';
  exception when check_violation then null;
  end;
end
$$;

set local role anon;
do $$
declare
  feed jsonb := public.read_public_intelligence();
begin
  assert feed #>> '{resets,posts,0,text}' = 'Codex reset';
  assert feed #>> '{resets,failed}' = 'true';
  assert not (feed #> '{resets,posts,0}' ? 'account');
  assert feed #>> '{items,0,title}' = 'Correction';
  assert feed #>> '{sources,OpenAI,failed}' = 'true';
  assert not (feed->'items'->0 ? 'device');
  begin
    perform public.store_public_intelligence(0,'{}');
    raise exception 'Anonymous writer';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from argus_news.articles;
    raise exception 'Anonymous deletion';
  exception when insufficient_privilege then null;
  end;
end
$$;

set local role service_role;
do $$
declare
  stamp bigint := floor(extract(epoch from now())*1000);
  articles jsonb;
begin
  select jsonb_agg(jsonb_build_object('topic','product','title','Update ' || n,
    'url','https://cursor.com/changelog/test-' || n,'description','','at',stamp-n))
    into articles from generate_series(1,40) n;
  perform public.store_public_intelligence(stamp-1,
    jsonb_build_object('OpenAI',null,'Gemini',null,'Cursor',articles));
  perform public.store_public_intelligence(stamp,
    jsonb_build_object('OpenAI',null,'Gemini',null,'Cursor',jsonb_build_array(
      jsonb_build_object('topic','plan','title','Pricing','url','https://cursor.com/changelog/new',
        'description','','at',stamp))));
  assert (select count(*) = 40 from argus_news.articles where source = 'Cursor');
end
$$;

set local role authenticated;
do $$
declare
  feed jsonb := public.read_public_intelligence();
begin
  assert jsonb_array_length(feed->'items') = 40;
  assert feed #>> '{items,0,topic}' = 'plan';
  begin
    perform public.store_public_intelligence(0,'{}');
    raise exception 'Authenticated writer';
  exception when insufficient_privilege then null;
  end;
  begin
    update argus_news.sources set attempted = 0;
    raise exception 'Authenticated source update';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;
update argus_news.sources set succeeded = floor(extract(epoch from now())*1000) - 86400000;
set local role anon;
do $$
begin
  assert public.read_public_intelligence()->'items' = '[]'::jsonb;
end
$$;

set local role service_role;
do $$
declare
  stamp bigint := floor(extract(epoch from now())*1000) - 500;
  item jsonb := jsonb_build_object('url','https://x.com/sama/status/2136547424890200433',
    'topic','plan','title','Pricing','at',stamp,'device','omit');
  batch jsonb := jsonb_build_object('Cursor',null,'Gemini',null,'OpenAI',null,
    'holds',jsonb_build_object('sama',stamp+2400000),
    'social',jsonb_build_object('sama',jsonb_build_array(item),'OpenAIDevs','[]'::jsonb));
begin
  perform public.store_public_intelligence(stamp,batch);
  perform public.store_public_intelligence(stamp+2,jsonb_set(batch,'{social,sama,0,title}','"Revised"'));
  perform public.store_public_intelligence(stamp+1,jsonb_set(batch,'{holds,sama}','0'));
  assert (public.read_social_schedule()->>'sama')::bigint = stamp+2400000;
  perform public.store_public_intelligence(stamp+3,jsonb_set(batch,'{social,sama}','null'));
  perform public.store_public_intelligence(stamp+4,batch-'social');
  begin
    perform public.store_public_intelligence(stamp+5,jsonb_set(batch,'{social,OpenAIDevs}',jsonb_build_array(item)));
    raise exception 'Accepted a post for the wrong author';
  exception when check_violation then null;
  end;
  begin
    perform public.store_public_intelligence(stamp+5,jsonb_set(batch,'{social,sama,0,url}','"https://example.test/post"'));
    raise exception 'Accepted an untrusted link';
  exception when check_violation then null;
  end;
end
$$;
set local role anon;
do $$
declare
  feed jsonb := public.read_public_intelligence();
begin
  assert feed #>> '{social,sama,items,0,title}' = 'Revised';
  assert feed #>> '{social,sama,failed}' = 'true';
  assert feed #>> '{social,OpenAIDevs,failed}' = 'false';
  assert not (feed #> '{social,sama,items,0}' ? 'device');
  assert not (feed ? 'holds');
  assert not has_function_privilege('anon','public.read_social_schedule()','execute');
  assert not has_function_privilege('authenticated','public.read_social_schedule()','execute');
  assert not has_table_privilege('authenticated','argus_news.social_schedule','select');
  assert not has_table_privilege('anon','argus_news.social_posts','insert');
  assert not has_table_privilege('authenticated','argus_news.social_sources','update');
end
$$;
reset role;
update argus_news.social_sources set succeeded = floor(extract(epoch from now())*1000) - 86400000 where author = 'sama';
set local role authenticated;
do $$
begin
  assert public.read_public_intelligence() #> '{social,sama,items}' = '[]'::jsonb;
end
$$;
rollback;
