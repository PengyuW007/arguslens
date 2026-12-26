// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import {mockPublisher} from './enrollment-fixture.mjs'
import assert from 'node:assert/strict'
import {cursorReading,cursorPlan} from '../src/main/cursor-reading.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {userFiles} from '../src/main/storage.ts'

const summary={membershipType:'pro',billingCycleEnd:'2099-01-01T00:00:00Z',
 individualUsage:{plan:{limit:2000,used:640,remaining:1360},onDemand:{used:230}}}
test('keep Cursor overage separate from included usage and respect the reported percentage',()=>{
 const result=cursorPlan(summary)
 assert.equal(result.left,68)
 assert.equal(result.rows[0].reset,Date.parse(summary.billingCycleEnd))
 assert.deepEqual(result.cursorPlan,{tier:'pro',limit:2000,used:640,extra:230})
 const plan=value=>cursorPlan({individualUsage:{plan:value}})
 assert.equal(plan({limit:0,totalPercentUsed:71}).left,29)
 assert.equal(plan({limit:10,used:15}).left,0)
 for(const invalid of [{},{limit:0,used:0},{enabled:false,totalPercentUsed:0},{totalPercentUsed:-1}])assert.throws(()=>plan(invalid))
 assert.throws(()=>cursorPlan({...summary,billingCycleEnd:'2001-01-01'}))
})
test('Cursor drops expired readings and never exposes full account details',async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-cursor-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 let active=false,expired=false,calls=0
 const cursor=async()=>active?{cursorEnabled:true,...await cursorReading(async path=>{
   calls++
   if(expired)throw 'expired'
   return path==='/api/auth/me'?{email:'example@example.org',private:'secret'}:summary
 })}:undefined
 const q=createQuotas(userFiles(home),{},fetch,{clients:{home,appData:home,env:{}},cursor,codex:async()=>({})})
 const read=()=>q.status().meters.find(x=>x.id==='cursor')
 await q.refresh('cursor')
 assert.equal(read(),undefined)
 active=true
 await q.syncRouting()
 assert.equal(calls,0)
 await q.sync('timer')
 assert.equal(read().left,68)
 assert.equal(read().identity,'e•••@example.org')
 assert.doesNotMatch(JSON.stringify(read()),/example@|secret/)
 expired=true
 await q.refresh('cursor')
 assert.equal(read().error,'cursorExpired')
 assert.equal(read().rows,undefined)
 active=false
 await q.refresh('cursor')
 assert.equal(read(),undefined)
})

test('A broken local Cursor cache cannot report a dashboard failure or retain a disconnected reading',async t=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {mkdirSync}=await import('node:fs')
 const {failedReadings}=await import('../src/main/monitor.ts')
 const home=mkdtempSync(join(tmpdir(),'argus-cache-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=join(home,'Cursor','User','globalStorage')
 mkdirSync(dir,{recursive:true})
 new DatabaseSync(join(dir,'state.vscdb')).close()
 let active=true
 const q=createQuotas(userFiles(home),{},()=>assert.fail('Unexpected network request'),{
   clients:{home,appData:home,env:{}},cursor:async()=>active?{cursorEnabled:true,error:'clientUnavailable'}:undefined
 })
 const read=()=>q.status().meters.filter(m=>m.id==='cursor')
 await q.refresh('cursor')
 assert.deepEqual(failedReadings(read(),[]),['cursor'])
 active=false
 await q.refresh('cursor')
 assert.equal(read()[0].cursorEnabled,false)
 assert.equal(read()[0].notice,'cursorCacheUnavailable')
 assert.equal(read()[0].error,undefined)
 assert.deepEqual(failedReadings(read(),[]),[])
})

test('The first automatic upload after Cursor recovery replaces the retained failure',async t=>{
 const {startQuotaPolling}=await import('../src/main/quotas.ts')
 const {desktop}=await import('../src/main/desktop.ts')
 const {project}=await import('../src/shared/desktop.ts')
 const {failedReadings}=await import('../src/main/monitor.ts')
 const {readings}=await import('../src/mobile/readings.ts')
 const home=mkdtempSync(join(tmpdir(),'argus-recovery-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:Date.UTC(2026,11,25)})
 let response=Promise.resolve(summary)
 const cursor=async()=>({cursorEnabled:true,...await cursorReading(async path=>
   path==='/api/auth/me'?{email:'mock@example.org'}:response)})
 const quotas=createQuotas(userFiles(home),{},()=>assert.fail(),{clients:{home,appData:home,env:{}},cursor})
 const uploads=[]
 const app=desktop({
   platform:'Windows',publishDevice:mockPublisher,url:'https://local.supabase.co',key:'sb_publishable_mock',
   read:()=>({enabled:true,signed:true,device:'test',owner:'mock',access:'mock',expires:Date.now()+3600000,callConsent:true,slotConsent:true}),
   request:async(url,options)=>{
     if(url.endsWith('/read_monitor'))return Response.json({owner:'mock',devices:uploads.slice(-1)})
     assert.ok(url.endsWith('/mac-sync'))
     const payload=JSON.parse(options.body).payload
     uploads.push({platform:'Windows',device:'test',received:Date.now(),payload})
     return new Response(null,{status:204})
   },
   collect:async()=>{
     const meters=quotas.status().meters.filter(m=>m.id==='cursor')
     const payload=project(meters,[],1)
     return {...payload,tasks:[],updates:[],failed:failedReadings(meters,payload.meters)}
   }
 })
 const stop=startQuotaPolling(()=>quotas.refresh('cursor'),()=>app.tick())
 t.after(stop)
 const settle=()=>new Promise(resolve=>setImmediate(resolve))
 const view=()=>readings(uploads.slice(-1),Date.now(),false)
 await settle()
 const original=view().accounts[0].synced
 response=Promise.resolve().then(()=>{throw 'expired'})
 t.mock.timers.tick(60000)
 await settle()
 assert.equal(view().accounts[0].synced,original)
 assert.equal(view().accounts[0].stale,true)
 assert.deepEqual(uploads[1].payload.failed,['cursor'])
 const pending=Promise.withResolvers()
 response=pending.promise
 t.mock.timers.tick(60000)
 await settle()
 assert.equal(uploads.length,2)
 pending.resolve(summary)
 await settle()
 assert.equal(uploads.length,3)
 assert.equal(view().accounts[0].synced,Date.now())
 assert.equal(view().accounts[0].stale,false)
 assert.deepEqual(view().warnings,[])
})
