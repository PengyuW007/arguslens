// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stories,reminder} from '../src/shared/announcements.ts'
import {earlyResets} from '../src/renderer/early-resets.ts'

import {decodePublicFeed,mergeIntelligence} from '../src/mobile/intelligence/public.ts'
import {readings} from '../src/mobile/readings.ts'
import {bulletins} from '../src/main/monitor.ts'
import {activeReset} from '../src/mobile/intelligence/feed.ts'
import {socialFeeds} from '../supabase/functions/cloud-intelligence/handler.ts'

// Synthetic wording with the reported post identities and UTC publication minutes.
const feed={author:'thsottiaux',ids:['codex']}
const base='https://x.com/thsottiaux/status/'
const first={feed,url:base+'2136547424890200433',date:Date.parse('2026-12-25T19:39Z'),
 text:'Codex reset by 1pm PST today.'}
const second={feed,url:base+'2136595292728484104',date:Date.parse('2026-12-25T22:49Z'),
 reference:first.url,text:'A second reset for Codex tomorrow by 4pm PST.',reply:true}
const deadline=Date.parse('2026-12-27T00:00Z')
const toronto=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',day:'numeric',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
const revise=(text,url,reference=second.url)=>({...second,text,url,reference,date:second.date+Number(url)*60000})

test('Quoted second reset remains independent across Toronto dates and late discovery',()=>{
 for(const text of [second.text,'Resetting Codex limits again tomorrow by 4pm PST','One more reset by 4pm PST tomorrow']){
  const [next,prior]=stories([{...second,text},first])
  assert.equal(next.plan.history.length,1)
  assert.equal(prior.plan.at,Date.parse('2026-12-25T21:00Z'))
  assert.equal(next.plan.at,deadline)
  assert.match(toronto.format(prior.plan.at),/25.*16:00/)
  assert.match(toronto.format(next.plan.at),/26.*19:00/)
  assert.equal(reminder(prior,second.date),'off')
  assert.equal(reminder(next,deadline-60000),'due')
  assert.equal(reminder(next,deadline),'off')
 }
})
test('Chain a delay, correction and stop through a mirror without revising the first round',()=>{
 const mirror={...second,url:'mirror',feed:{...feed,mirror:true}}
 const updates=[revise('Correction: 5pm PST','1','mirror'),revise('Delayed until 6pm PST','2','1')]
 const items=[...updates,second,first,mirror]
 assert.equal(stories(items)[0].plan.at,deadline+7200000)
 for(const action of ['Cancelled','Reset is complete','Reset completed','Reset postponed']){
  const [last,old]=stories([revise(action,'3','2'),...items])
  assert.equal(last.plan.at,undefined)
  assert.equal(last.plan.history.length,4)
  assert.equal(old.plan.history.length,1)
  assert.equal(last.plan.reportedComplete,action.includes('complete'))
 }
})
test('Match explicit windows together and decline restricted or conflicting estimates',()=>{
 const rows=[5,168].map(hours=>Object.freeze({hours,value:30,reset:deadline+3600000}))
 const plans=(text,others=[])=>earlyResets('codex',rows,stories([{...second,text},...others]),second.date)
 assert.equal(plans('Codex 5h and 168h reset by 4pm PST tomorrow').size,2)
 assert.equal(plans('Some Codex accounts reset by 4pm PST tomorrow').size,0)
 assert.equal(plans(second.text,[{...second,url:'other',text:'Codex reset by 3pm PST tomorrow'}]).size,0)
})

test('Replay both timelines through collection, desktop and mobile with or without fresh windows',async()=>{
 const now=deadline-1200000
 const sources=Object.fromEntries(['OpenAI','Cursor','Gemini'].map(s=>[s,{checked:now,failed:false}]))
 const xml='<rss><channel>'+[second,first].map(p=>'<item><title>R to @thsottiaux</title><link>'+
   p.url.replace('x.com','teapawt.net')+'</link><dc:creator>@thsottiaux</dc:creator><pubDate>'+
   new Date(p.date).toUTCString()+'</pubDate><description><![CDATA['+p.text+
   (p.reference?'<blockquote>'+p.reference+'</blockquote>':'')+']]></description></item>').join('')+'</channel></rss>'
 const {resets:{posts}}=await socialFeeds(async()=>new Response(xml),now)
 const cloud=(batch,failed=false)=>decodePublicFeed({sources,now,items:[],resets:{checked:now,failed,posts:batch}})
 const publicFeed=cloud(posts)
 assert.equal(publicFeed.items.length,2)
 const rows=[5,168].map(hours=>({hours,period:'hours',value:42,reset:deadline+hours*3600000}))
 const meters=[{id:'codex',at:now,rows}]
 const desktop=bulletins([{...feed,items:[first,second],at:now}],meters,now)
 assert.equal(desktop.forecasts.length,1)
 assert.equal(desktop.forecasts[0].estimate,deadline)
 for(const age of [0,61000,240000,null]){
   const devices=age===null?[]:[{platform:'Mac',device:'test',received:now-age,payload:{...desktop,tasks:[],
     collected:now-age,meters:[{...meters[0],at:now-age}]}}]
   const {accounts,snapshot}=readings(devices,now,false)
   if(accounts.length){
    assert.equal(accounts[0].stale,age>60000)
    assert.deepEqual(accounts[0].windows.map(w=>w.reset),rows.map(r=>r.reset))
   }
   assert.equal(snapshot.items.filter(i=>i.topic==='forecast').length,age===0?1:0)
   const merged=mergeIntelligence(snapshot,publicFeed)
   assert.equal(merged.items.length,2)
   const active=merged.items.filter(i=>activeReset(i,now))
   assert.equal(active.length,1)
   assert.equal(active[0].reset.plan.at,deadline)
   assert.equal(reminder(active[0].reset,now),'due')
   assert.equal(activeReset(active[0],deadline),false)
   const stopped=mergeIntelligence(snapshot,cloud([...posts,{url:base+'2136595292728484105',reference:second.url,
    at:now-1000,text:'Cancelled',reply:true}]))
   assert.equal(stopped.items.some(i=>activeReset(i,now)||i.topic==='forecast'),false)
 }
 assert.equal(mergeIntelligence({now,items:[]},cloud(posts,true)).items[0].cachedAt,now)
 assert.equal(mergeIntelligence({now:now+86400000,items:[]},publicFeed).items.length,0)
 for(const patch of [{url:base.replace('thsottiaux','other')+'2136595292728484104'},{at:now+1},{reference:'https://example.org'}])
   assert.throws(()=>cloud([{...posts[0],...patch}]))
})
