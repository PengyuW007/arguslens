// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createIntelligence,sources,parseFeed,classify} from '../src/main/intelligence.ts'
import {monitors} from '../src/shared/connections.ts'

const now=Date.UTC(2026,11,22)
const date=new Date(now).toUTCString()
const rss='<rss><channel><item><title>R to @example: Reset</title><dc:creator>@thsottiaux</dc:creator>'+
 '<description><![CDATA[<p>Reset tomorrow</p>]]></description><pubDate>'+date+'</pubDate>'+
 '<link>https://teapawt.net/thsottiaux/status/1234567890123456789</link></item></channel></rss>'
const state={meters:[{id:'codex',rows:[{}]}],savedKeys:{}}
test('match every monitor and keep personal sources separate from API-only accounts',async()=>{
 for(const {id} of monitors)assert.ok(sources[id]?.length)
 assert.equal(sources['openai-api'].some(s=>s.author==='thsottiaux'),false)
 const news=createIntelligence(async()=>assert.fail('Unexpected network request'))
 assert.deepEqual(await news.read({meters:[{id:'codex',error:'codexLogin'}],savedKeys:{}},[]),[])
 assert.ok((await news.read(state,['*'])).every(f=>!f.items.length))
})
test('check authors, canonical links, times, markup and service origins',()=>{
 const src=sources.codex[0]
 const [post]=parseFeed(src,rss,now)
 assert.equal(post.url,'https://x.com/thsottiaux/status/1234567890123456789')
 assert.equal(post.reply,true)
 assert.equal(post.kind,'resetNews')
 assert.equal(post.text,'Reset tomorrow')
 const quoted=rss.replace('<p>Reset tomorrow</p>','<p>Thanks</p><hr/><blockquote>Reset tomorrow</blockquote>')
 assert.equal(parseFeed(src,quoted,now)[0].kind,'posts')
 assert.throws(()=>parseFeed(src,rss.replace('@thsottiaux','@fake'),now))
 assert.throws(()=>parseFeed(src,rss.replace('teapawt.net','example.com'),now))
 assert.throws(()=>parseFeed(src,rss,now-120000))
 assert.throws(()=>parseFeed(src,'<!DOCTYPE xml>'+rss,now))
 const atom='<feed><entry><title>Outage</title><updated>'+date+'</updated><link href="https://status.claude.com/incidents/test"/></entry></feed>'
 assert.equal(parseFeed(sources.anthropic[0],atom,now)[0].kind,'incident')
 assert.throws(()=>parseFeed(sources.anthropic[0],atom.replace('claude.com','example.org'),now))
 assert.equal(classify('Correction: reset cancelled'),'correction')
 // Recognize a Chinese quota reset announcement.
 assert.equal(classify('\u989d\u5ea6\u91cd\u7f6e'),'resetNews')
})
test('use explicit service report headers and ignore titles, older updates and social posts',()=>{
 const src=sources.codex.find(s=>s.url.endsWith('/history.rss'))
 const report=(description,extra='')=>parseFeed(src,'<rss><channel><item><title>Elevated errors</title>'+
  '<link>https://status.openai.com/incidents/one</link><pubDate>'+date+'</pubDate>'+extra+
  '<description>'+description+'</description></item></channel></rss>',now)[0]
 assert.equal(report('&lt;p&gt;Status: Resolved&lt;/p&gt;').stage,'resolved')
 assert.equal(report('<![CDATA[<p><b>Status:</b> Monitoring</p>]]>').stage,'monitoring')
 assert.equal(report('<![CDATA[<p><b>Investigating</b> - Checking requests.</p>]]>').stage,'investigating')
 assert.equal(report('','<status>Monitoring</status>').stage,'monitoring')
 for(const body of ['','Not resolved','Status: Resolved yesterday','Earlier: &lt;strong&gt;Resolved&lt;/strong&gt;',
  '<![CDATA[<p><strong>Resolved</strong> last time.</p>]]>',
  '<![CDATA[<p><strong>Update</strong> - Checking.</p><strong>Resolved</strong>]]>']){
  assert.equal(report(body).stage,undefined)
 }
 assert.equal(report('Status: Resolved','<status>unknown</status>').stage,undefined)
 const atom='<feed><entry><title>Resolved outage</title><updated>'+date+'</updated>'+
  '<link href="https://status.claude.com/incidents/test"/><content type="html"><![CDATA['+
  '<p><small>Dec 22</small><br/><strong>Identified</strong> - Checking.</p>'+
  '<p><strong>Investigating</strong> - Initial report.</p>]]></content></entry></feed>'
 assert.equal(parseFeed(sources.anthropic[0],atom,now)[0].stage,'identified')
 const [social]=parseFeed(sources.codex[0],rss.replace('Reset tomorrow','<strong>Resolved</strong> - outage'),now)
 assert.equal(social.kind,'incident')
 assert.equal(social.stage,undefined)
})
test('keep the reported incident stage separate from the age and name of a JSON report',()=>{
 const src=sources['moonshotai-cn'].find(s=>s.incidents)
 const incidents=['investigating','identified','monitoring','resolved','operational',undefined].map((status,i)=>({
  id:'sample'+i,name:'Service unavailable',status,updated_at:new Date(now-86400000*10)
 }))
 const items=parseFeed(src,JSON.stringify({incidents}),now)
 assert.deepEqual(items.map(i=>i.stage),['investigating','identified','monitoring','resolved',undefined,undefined])
 assert.ok(items.every(i=>i.kind==='incident'&&i.date===now-86400000*10))
})
test('poll once, retain stale posts on failure and try the separate mirror',async()=>{
 let at=now
 const calls=[]
 const news=createIntelligence(async(url,options)=>{
  calls.push(url)
  assert.equal(options.redirect,'error')
  assert.equal(options.credentials,'omit')
  if(url.startsWith('https://public.api.bsky.app/'))return Response.json({feed:[{post:{
   uri:'at://did:plc:rcelwndiefenpjvnm6uood4t/app.bsky.feed.post/abc123',record:{createdAt:date,text:'Reset tomorrow'}}}]})
  if(at!==now)throw Error()
  return new Response(rss)
 },()=>at)
 const [first]=await Promise.all([news.read(state,[]),news.read(state,[])])
 assert.equal(calls.length,sources.codex.filter(s=>s.author).length)
 assert.equal(first.filter(f=>f.items.length).length,2)
 assert.ok(news.link(first[0].items[0].url))
 assert.equal(news.link('https://example.com'),undefined)
 at+=300001
 const next=await news.read(state,[])
 assert.ok(next[0].failed&&next[0].items.length)
 assert.ok(next.some(f=>f.mirror&&f.items.length))
})

test('distinguish plan changes, model launches and major capabilities from routine updates',()=>{
 assert.equal(classify('Pro subscription price increased'),'resetNews')
 assert.equal(classify('Introducing GPT-6'),'releaseNews')
 assert.equal(classify('Fast mode is now available'),'featureNews')
 for(const text of ['API price per million tokens','CLI release 4.3','Introducing a model picker','Friday Q&A'])assert.equal(classify(text),'posts')
})
test('check status only after distinct failures and stop on matching resolution',async()=>{
 let time=now,calls=0
 const news=createIntelligence(async url=>{
  assert.ok(url.includes('status.openai.com'))
  calls++
  return new Response('<rss><channel><item><title>Latency</title><link>https://status.openai.com/incidents/a</link><pubDate>'+date+'</pubDate><status>'+(calls===1?'investigating':'resolved')+'</status></item></channel></rss>')
 },()=>time)
 const read=()=>news.read({savedKeys:{},meters:[{id:'codex',at:time,error:'codexUnavailable'}]},[])
 await read()
 await read()
 assert.equal(calls,0)
 time+=30000
 assert.equal((await read())[0].items[0].stage,'investigating')
 time+=300001
 assert.equal((await read())[0].items[0].stage,'resolved')
 time+=300001
 assert.deepEqual(await read(),[])
 assert.equal(calls,2)
})

test('Bound the first sync wait and expose available official news before mirrors finish',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const pending=Promise.withResolvers()
 const news=createIntelligence(async url=>{
   if(url!=='https://openai.com/news/rss.xml')return pending.promise
   return new Response('<rss><channel><item><title>New workspace tools</title><category>Product</category>'+
     '<link>https://openai.com/index/workspace</link><pubDate>'+date+'</pubDate></item></channel></rss>')
 },()=>now)
 const before=news.snapshot()
 t.mock.timers.tick(1500)
 assert.equal(await before,undefined)
 const loading=news.read(state,[])
 await new Promise(resolve=>setImmediate(resolve))
 const feeds=await news.snapshot()
 assert.equal(feeds.find(f=>f.official).items[0].kind,'featureNews')
 await news.read(state,['*'])
 pending.resolve(new Response('',{status:429}))
 await loading
 assert.ok((await news.snapshot()).every(f=>f.paused&&!f.items.length))
 news.invalidate()
 assert.equal(await news.snapshot(),undefined)
})

test('Accept publisher articles only at approved destinations and classify plan updates',()=>{
 const src=sources.gemini.find(s=>s.official)
 const body='<rss><channel><item><title>New Pro plan</title>'+
   '<link>https://blog.google/innovation-and-ai/new-plan/</link><pubDate>'+date+'</pubDate></item></channel></rss>'
 assert.equal(parseFeed(src,body,now)[0].kind,'resetNews')
 assert.throws(()=>parseFeed(src,body.replace('blog.google','blog.google.example'),now))
 assert.throws(()=>parseFeed(src,body.replace('innovation-and-ai','redirect'),now))
 assert.equal(classify('Updated pricing for monthly subscriptions'),'resetNews')
 assert.equal(classify('Double weekly limits'),'resetNews')
 // Chinese pricing change announcements should also appear in the plan channel.
 assert.equal(classify('\u964d\u4ef7'),'resetNews')
})
