-- Copyright 2026 PengyuW007
-- https://github.com/PengyuW007/arguslens
-- SPDX-License-Identifier: MPL-2.0

-- Run only on a disposable migrated database.
begin;
set local role service_role;
do $$
declare
  stamp bigint := floor(extract(epoch from now())*1000) - 100;
  batch jsonb := jsonb_build_object('OpenAI',jsonb_build_array(jsonb_build_object(
    'url','https://openai.com/index/test','title','Sample','description','Details','at',stamp,'topic','model')),
    'Cursor',null,'Gemini',null);
  original jsonb;
begin
  perform public.store_public_intelligence(stamp,batch);
  original := public.claim_news_translation();
  assert original->>'title'='Sample';
  assert public.claim_news_translation() is null;
  assert (select sum(bytes) from argus_news.translation_usage)=13;
  perform public.save_news_translation(original,'Translated','Summary');
  assert (select translation->>'title' from argus_news.articles)='Translated';
  perform public.store_public_intelligence(stamp+1,jsonb_set(batch,'{OpenAI,0,title}','"Edited"'));
  perform public.save_news_translation(original,'Old','Stale');
  assert (select translation is null from argus_news.articles);
  insert into argus_news.translation_usage(bytes) values (4487);
  assert public.claim_news_translation() is null;
end
$$;
set local role anon;
do $$
begin
  assert public.read_public_intelligence() #>> '{items,0,title}'='Edited';
  begin
    perform public.claim_news_translation();
    raise exception 'Anonymous claim';
  exception when insufficient_privilege then null;
  end;
end
$$;
set local role authenticated;
do $$
begin
  begin
    perform public.save_news_translation('{}','Injected','Fake');
    raise exception 'Client translation';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
