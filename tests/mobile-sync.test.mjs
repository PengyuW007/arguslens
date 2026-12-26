// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {bulletins,rollups,failedReadings} from '../src/main/monitor.ts'
import {readings} from '../src/mobile/readings.ts'
import {decodeCalls} from '../src/shared/task-sync.ts'
import {summarize} from '../src/mobile/usage/data.ts'
import {project} from '../src/shared/desktop.ts'

const now=Date.parse('2026-12-19T08:00Z'),hour=3600000
test('Project child calls once, hide arbitrary identifiers and isolate devices',t=>{
 const root=mkdtempSync(join(tmpdir(),'argus-test-'))
 t.after(()=>rmSync(root,{recursive:true}))
 const file=join(root,'tasks.db')
 const db=new DatabaseSync(file)
 db.exec("create table session_v2(id text);insert into session_v2 values ('child');create table session_message(id text,session_id text,time_created integer,type text,data text)")
 const add=db.prepare('insert into session_message values (?,?,?,?,?)')
 const call={model:{providerID:'openai',id:'known',variant:'high'},tokens:{input:1,output:2,reasoning:3,cache:{read:4,write:5}},text:'private'}
 add.run('private-message','child',now,'assistant',JSON.stringify(call))
 add.run('user','child',now,'user',JSON.stringify(call))
 add.run('orphan-message','orphan',now,'assistant',JSON.stringify(call))
 db.close()
 const local=[{rows:[{kind:'assistant',session:'dsh:private-session',at:now-31*86400000,model:'/private',provider:'private',variant:'private',tokens:[2]}]}]
 const tasks=rollups(file,local,{openai:{models:{known:{}}}},now,'private-owner')
 assert.doesNotMatch(JSON.stringify(tasks),/private/)
 const payload={meters:[],...tasks,collected:now}
 const devices=['a','b'].map(device=>({device,received:now,platform:'Mac',payload}))
 const {names,usage}=readings(devices,now,false)
 const combined=summarize(usage,'',1)
 assert.equal(combined.incomplete,false)
 assert.equal(combined.calls,1)
 assert.equal(combined.tokens,15)
 assert.equal(summarize(usage,'',Infinity).calls,2)
 assert.equal(summarize(readings(devices,now+86400000,false).usage,'','yesterday').calls,1)
 for(const [index,{device}] of devices.entries()){
   assert.equal(usage.find(row=>row.device===device).deviceLabel,names[index])
   const result=summarize(usage,device,1)
   assert.equal(result.calls,1)
   assert.equal(result.tokens,15)
   assert.equal(result.rate,40)
   assert.equal(result.rows[0].tier,'high')
   assert.equal(summarize(usage,device,30).calls,1)
   assert.equal(summarize(usage,device,Infinity).calls,2)
 }
})
test('Match resets, low balances and releases without stale alerts or duplicate windows',()=>{
 const payload=project([{id:'codex',account:'a'.repeat(64),at:now,rows:[{period:'hours',hours:5,value:4,reset:(now+4*hour)/1000}]},
   {id:'deepseek',account:'b'.repeat(64),at:now,rows:[{currency:'USD',value:2}]}],[],1)
 const feed={ids:['codex'],author:'OpenAIDevs',at:now,items:[
   {kind:'resetNews',url:'a',date:now-100,text:'Codex reset moved from 12:00 to 11:00 UTC'},
   {kind:'releaseNews',url:'b',date:now-80,text:'New model https://private.example/?secret'},
   {kind:'featureNews',url:'c',date:now-60,text:'New feature'}]}
 const news=bulletins([feed],payload.meters,now)
 assert.doesNotMatch(JSON.stringify(news),/private|secret/)
 const devices=['a','b'].map(device=>({device,platform:'Mac',received:now,payload:{...payload,...news,collected:now}}))
 const view=readings(devices,now,false)
 assert.equal(view.accounts.length,2)
 assert.deepEqual(view.snapshot.items.map(i=>i.topic).sort(),['alert','alert','forecast','model','product'])
 assert.equal(view.snapshot.items.find(i=>i.topic==='forecast').estimate,now+3*hour)
 for(const stale of [readings(devices,now,true),readings(devices,now+60000,false)]){
   assert.ok(stale.accounts.every(a=>a.stale))
   assert.equal(stale.snapshot.items.length,2)
 }
})

test('Partially overlapping histories reconcile across different bucket orders and owner scopes',()=>{
 const row={kind:'assistant',at:now,turn:'private-turn',provider:'openai',model:'known',variant:'high',
   tokens:[50000,201,17,123456,0],status:'completed'}
 const publish=(sessions,owner='owner')=>rollups('',[{rows:sessions.map(session=>({
   ...row,session,at:session==='older'?now-86400000:now
 }))}],{},now,owner)
 const left=publish(['older','codex:shared','codex:one'])
 const right=publish(['codex:two','codex:shared','older'])
 const view=(a,b)=>readings([a,b].map((item,i)=>({device:String(i),platform:'Mac',received:now,
   payload:JSON.parse(JSON.stringify({...item,collected:now,meters:[]}))})),now,false)
 const result=view(left,right)
 assert.equal(summarize(result.usage,'',1).calls,3)
 assert.equal(summarize(result.usage,'',1).tokens,3*(50000+201+17+123456))
 assert.equal(summarize(result.usage,'',7).calls,4)
 assert.equal(summarize(result.usage,'1',7).calls,3)
 assert.notEqual(publish(['codex:shared']).taskCallsV1,publish(['codex:shared'],'other').taskCallsV1)
 assert.doesNotMatch(JSON.stringify(left),/private-turn|codex:|owner/)
 for(const old of [{tasks:right.tasks},{...right,taskCallsV1:'broken'},{...right,taskCallsV1:left.taskCallsV1}]){
   const mixed=view(left,old)
   assert.equal(summarize(mixed.usage,'',7).incomplete,true)
   assert.equal(summarize(mixed.usage,'',7).calls,3)
   assert.equal(summarize(mixed.usage,'1',7).calls,3)
 }
})

test('Large call streams preserve exact integers and reject duplicate IDs or mismatched counts',()=>{
 const rows=Array.from({length:20000},(_,i)=>({kind:'assistant',session:'dsh:test',at:now-i,
   tokens:[1000000,1024,0,1,0]}))
 const {tasks,taskCallsV1}=rollups('',[{rows}],{},now,'owner')
 assert.ok(taskCallsV1.length>524288)
 const decoded=decodeCalls(tasks,taskCallsV1)
 assert.equal(decoded.length,rows.length)
 assert.equal(decoded[0].input,1000000)
 assert.throws(()=>decodeCalls(tasks,taskCallsV1.slice(0,-4)))
 assert.throws(()=>decodeCalls([{...tasks[0],reads:0}],taskCallsV1))
 const bytes=Buffer.from(taskCallsV1,'base64')
 bytes.copy(bytes,bytes.length/rows.length,0,16)
 assert.throws(()=>decodeCalls(tasks,bytes.toString('base64')))
})

test('A detail overflow keeps complete recent days and flags only affected combined ranges',()=>{
 const older={kind:'assistant',session:'codex:archive',at:now-31*86400000,tokens:[1]}
 const recent={...older,at:now}
 const snapshot=rollups('',[{rows:[recent,...Array(144000).fill(older)]}],{},now,'owner')
 assert.ok(snapshot.taskCallsFrom>0)
 const devices=['a','b'].map(device=>({device,platform:'Windows',received:now,
   payload:{...snapshot,meters:[],collected:now}}))
 const {usage}=readings(devices,now,false)
 assert.equal(summarize(usage,'',30).calls,1)
 assert.equal(summarize(usage,'',30).incomplete,false)
 assert.equal(summarize(usage,'',Infinity).incomplete,true)
 assert.equal(summarize(usage,'b',Infinity).calls,144001)
})

test('Mobile quota freshness uses both snapshot clocks and the selected meter',()=>{
 const stale=(age,received=0,collected=0,failed=[],offline=false)=>readings([{
   device:'fixture',platform:'Mac',received:now-received,payload:{collected:now-collected,failed,
     meters:[{id:'codex',at:now-age,rows:[{hours:5,value:42,reset:now+hour}]}]}
 }],now,offline).accounts[0].stale
 assert.equal(stale(59999,180000,180000),false)
 assert.equal(stale(60000),true)
 assert.equal(stale(0,180001),true)
 assert.equal(stale(0,0,180001),true)
 assert.equal(stale(0,0,0,['codex']),true)
 assert.equal(stale(0,0,0,[],true),true)
})

test('Cursor hints do not fail a sync and dashboard failures stay isolated until recovery',()=>{
 const cursor={id:'cursor',at:now,rows:[{period:'monthly',value:70}]}
 const healthy={id:'codex',at:now,rows:[{period:'weekly',value:80}]}
 const hint={id:'cursor',at:now}
 for(const notice of ['cachedAccount','noCachedAccount','cursorCacheUnavailable']){
   assert.deepEqual(failedReadings([healthy,{...hint,notice,cursorEnabled:false}],[healthy]),[])
 }
 assert.deepEqual(failedReadings([],[]),[])
 for(const state of [{error:'cursorExpired'},{error:'clientUnavailable'},{notice:'cursorUnavailable'},cursor]){
   assert.deepEqual(failedReadings([healthy,{...hint,...state,cursorEnabled:true}],[healthy]),['cursor'])
 }
 const meters=[cursor,healthy]
 const payload={meters,updates:[],tasks:[],collected:now,failed:['cursor']}
 const current={device:'current1',platform:'Mac',received:now,payload}
 const old={...current,device:'previous',received:now-180001,payload:{...payload,meters:[],failed:[]}}
 const mixed=readings([old,current],now,false)
 assert.deepEqual(mixed.accounts.map(a=>a.stale),[true,false])
 assert.deepEqual(mixed.warnings.map(w=>[w.device,w.at]),[['Mac · previous',old.received],['Mac · current1',now]])
 payload.failed=failedReadings(meters,meters)
 assert.deepEqual(readings([current],now,false).warnings,[])
 assert.ok(readings([current],now,false).accounts.every(a=>!a.stale))
 assert.deepEqual(readings([current],now,true).warnings,[])
 payload.collected=now-180000
 assert.deepEqual(readings([current],now,false).warnings,[])
 payload.collected--
 assert.match(readings([current],now,false).warnings[0].label,/Stale snapshot/)
})

test('Automatic uploads use the current quota round and a stalled provider cannot block sync',async t=>{
 const {startQuotaPolling}=await import('../src/main/quotas.ts')
 t.mock.timers.enable({apis:['setInterval','setTimeout']})
 const rounds=[],sent=[]
 let value='expired'
 const stop=startQuotaPolling(mode=>{
   const deferred=Promise.withResolvers()
   rounds.push({...deferred,mode})
   return deferred.promise
 },()=>sent.push(value))
 t.after(stop)
 assert.equal(rounds[0].mode,'startup')
 rounds[0].resolve()
 await Promise.resolve()
 t.mock.timers.tick(60000)
 assert.equal(rounds[1].mode,'timer')
 assert.deepEqual(sent,['expired'])
 value='recovered'
 rounds[1].resolve()
 await Promise.resolve()
 assert.deepEqual(sent,['expired','recovered'])
 t.mock.timers.tick(60000)
 t.mock.timers.tick(25000)
 assert.equal(sent.length,3)
 rounds[2].resolve()
 await Promise.resolve()
 assert.equal(sent.length,3)
 t.mock.timers.tick(35000)
 rounds[3].reject(Error('Local storage unavailable'))
 await Promise.resolve()
 assert.equal(sent.length,4)
 t.mock.timers.tick(60000)
 stop()
 rounds[4].resolve()
 await Promise.resolve()
 t.mock.timers.tick(120000)
 assert.equal(sent.length,4)
 assert.equal(rounds.length,5)
})

test('Official posts survive an outage without stale forecasts or paused sources',async()=>{
 const {createIntelligence}=await import('../src/main/intelligence.ts')
 let time=now
 const rss='<rss><channel><item><title>Introducing Atlas model</title>'+
   '<description>More details https://example.test/private</description>'+
   '<link>https://cursor.com/changelog/atlas</link><pubDate>'+new Date(now).toUTCString()+
   '</pubDate></item></channel></rss>'
 const service=createIntelligence(async url=>{
   assert.equal(url,'https://cursor.com/changelog/rss.xml')
   return time===now?new Response(rss):new Response('',{status:429})
 },()=>time)
 const state={meters:[{id:'cursor',rows:[{}]}],savedKeys:{}}
 const collect=async disabled=>bulletins(await service.read(state,disabled),[],time)
 const latest=await collect([])
 assert.equal(latest.newsState,'ready')
 assert.equal(latest.updates[0].topic,'model')
 assert.equal(latest.updates[0].description,'More details')
 assert.equal(latest.updates[0].url,'https://cursor.com/changelog/atlas')
 time+=hour*2
 const outage=await collect([])
 assert.equal(outage.newsState,'unavailable')
 assert.equal(outage.updates[0].cached,true)
 const device=payload=>({device:'test',received:time,platform:'Mac',payload:{...payload,meters:[],collected:time,tasks:[]}})
 const view=readings([device(outage)],time,false)
 assert.equal(view.snapshot.items[0].cachedAt,now)
 assert.equal(view.snapshot.items[0].description,'More details')
 for(const pair of [[outage,latest],[latest,outage]]){
   const combined=readings(pair.map(device),time,false)
   assert.equal(combined.snapshot.items.length,1)
   assert.equal(combined.snapshot.items[0].cachedAt,undefined)
 }
 const paused=await collect(['*'])
 assert.equal(paused.newsState,'paused')
 assert.deepEqual(paused.updates,[])
 time+=23*hour
 assert.deepEqual((await collect([])).updates,[])
 assert.equal(bulletins(undefined,[],time).newsState,'waiting')
 assert.equal(bulletins([],[],time).newsState,'unconfigured')
})

test('Keep plan announcements and cap unique news without letting cached resets create forecasts',()=>{
 const meters=[{id:'codex',rows:[{period:'hours',hours:5,value:4,reset:(now+4*hour)/1000}]}]
 const items=Array.from({length:45},(_,i)=>({kind:'featureNews',text:'Product '+i,url:'post'+i,date:now-i-5}))
 const feed={ids:['codex'],author:'OpenAIDevs',at:now,items:[
   {kind:'resetNews',url:'a',date:now-1,text:'Codex reset moved from 12:00 to 11:00 UTC'},
   {kind:'resetNews',url:'b',date:now-2,text:'Pro subscription price increased'},
   {...items[0],url:'mirror'},...items]}
 const result=bulletins([{...feed,failed:true}],meters,now)
 assert.equal(result.updates.length,40)
 assert.equal(result.updates[0].topic,'plan')
 assert.equal(result.updates.at(-1).title,'Product 38')
 assert.equal(result.forecasts.length,0)
 assert.equal(bulletins([feed],meters,now).forecasts.length,1)
})

test('Reject untrusted original links in a synchronized payload and ignore malformed entries',()=>{
 const updates=['javascript:alert(1)','https://cursor.com.evil.test/changelog/a','https://cursor.com/changelog/a?secret',
   'https://cursor.com/changelog/../account','https://x.com/other/status/1234567890123456789']
   .map((url,i)=>({source:'Cursor',topic:'product',at:now,title:'Product '+i,url}))
 const payload={meters:[],updates:[null,...updates,{topic:'model',title:'invalid'}],collected:now}
 const view=readings([{device:'demo',platform:'Mac',received:now,payload}],now,false)
 assert.equal(view.snapshot.items.length,5)
 assert.ok(view.snapshot.items.every(item=>!item.url))
})

function timedDevice(instants, collected, device='one'){
 const rows=instants.map((at,index)=>({kind:'assistant',session:'codex:example',at,
   provider:'openai',model:'sample',variant:'high',tokens:[index+1,2,3,4,5]}))
 const snapshot=rollups('',[{rows}],{openai:{models:{sample:{}}}},collected,'owner')
 return {device,platform:'Windows',received:collected,payload:{...snapshot,meters:[],collected,day:Math.floor(collected/86400000)}}
}

test('The same mobile snapshot regroups at local midnight, deduplicates devices and keeps token totals',()=>{
 const at=Date.parse('2026-12-25T01:00:00Z')
 const instants=['2026-12-24T15:59:59.999Z','2026-12-24T16:00Z','2026-12-24T18:15Z','2026-12-25T00:00Z'].map(Date.parse)
 const devices=['one','two'].map(name=>timedDevice(instants,at,name))
 for(const [zone,today,yesterday] of [
   ['Asia/Shanghai',3,1],['UTC',1,3],['Asia/Kolkata',1,3],['Asia/Kathmandu',2,2],['America/New_York',4,0]
 ]){
   const {usage}=readings(devices,at,false,true,zone)
   const result=summarize(usage,'',1,at,zone)
   assert.equal(result.calls,today,zone)
   assert.equal(result.missingTimes,false)
   assert.equal(summarize(usage,'','yesterday',at,zone).calls,yesterday)
   assert.equal(summarize(usage,'one',1,at,zone).calls,today)
   assert.equal(summarize(usage,'',3,at,zone).calls,4)
   assert.equal(summarize(usage,'',Infinity).calls,4)
   if(zone==='Asia/Shanghai'){
     assert.deepEqual(result.counts,{input:9,output:6,reasoning:9,reads:12,writes:15})
     assert.equal(result.rate,100*12/36)
     assert.equal(result.rows[0].tokens,51)
     assert.equal(result.rows[0].model,'sample')
   }
 }
 const later=at+15*hour
 const refreshed=readings(devices,later,false,true,'Asia/Shanghai')
 assert.equal(summarize(refreshed.usage,'','yesterday').calls,3)
})

test('Mobile presets and custom dates span both US daylight saving changes',()=>{
 const zone='America/New_York'
 for(const [date,start,hours] of [['2026-03-08','2026-03-08T05:00Z',23],['2026-11-01','2026-11-01T04:00Z',25]]){
   const first=Date.parse(start),end=first+hours*hour
   const devices=[timedDevice([first-1,first,first+hour,first+2*hour,end-1,end],end)]
   const {usage}=readings(devices,end,false,true,zone)
   const range=value=>summarize(usage,'',value,end,zone)
   assert.equal(range(1).calls,1)
   assert.equal(range('yesterday').calls,4)
   assert.deepEqual(range({start:date,end:date}),range('yesterday'))
   assert.equal(range(3).calls,6)
 }
})

test('The 30-day local window includes the partial 31st UTC date but never counts the archive',()=>{
 const zone='Asia/Shanghai'
 const at=Date.parse('2026-03-31T01:00Z')
 const instants=[at-45*24*hour]
 for(const days of [3,7,14,30]){
   const boundary=Date.parse('2026-03-30T16:00Z')-(days-1)*24*hour
   instants.push(boundary-1,boundary)
 }
 const device=timedDevice(instants,at)
 const {usage}=readings([device],at,false,true,zone)
 for(const [range,count] of [[3,1],[7,3],[14,5],[30,7],[Infinity,9]]){
   const result=summarize(usage,'',range,at,zone)
   assert.equal(result.calls,count)
   assert.equal(result.missingTimes,false)
 }
 assert.equal(summarize(usage,'',{start:'2026-03-02',end:'2026-03-02'},at,zone).calls,1)
})

test('Missing or invalid timing never splits UTC aggregates or loses verified all-time IDs',()=>{
 const at=Date.parse('2026-03-03T20:00Z'),zone='Asia/Shanghai'
 const current=timedDevice([at-8*hour,at],at)
 const legacy={...current,device:'old',payload:{...current.payload,taskSlotsV1:undefined}}
 for(const slots of [undefined,'!','AA==','YP8=','//8=',btoa(String.fromCharCode(1,95))]){
   const source={...legacy,payload:{...legacy.payload,taskSlotsV1:slots}}
   const {usage,warnings}=readings([source],at,false,true,zone)
   assert.equal(warnings.some(w=>w.label==='Invalid call details'),slots!==undefined)
   const today=summarize(usage,'',1)
   assert.equal(today.missingTimes,true)
   assert.deepEqual(today.excludedDays,[Math.floor(at/86400000)])
   assert.equal(today.calls,0)
   assert.equal(summarize(usage,'','yesterday').calls,0)
   assert.equal(summarize(usage,'',3).calls,2)
   assert.equal(summarize(readings([source],at,false,true,'UTC').usage,'',1).calls,2)
   const mixed=readings([source,current],at,false,true,zone).usage
   assert.equal(summarize(mixed,'',1).calls,1)
   assert.equal(summarize(mixed,'',1).missingTimes,false)
   assert.deepEqual(summarize(mixed,'',1).excludedDays,[])
   assert.equal(summarize(mixed,'old',1).missingTimes,true)
   assert.equal(summarize(mixed,'',Infinity).calls,2)
 }
})
