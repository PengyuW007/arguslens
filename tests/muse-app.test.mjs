// Copyright 2027 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {meter} from '../src/main/adapters.ts'
import {allowedPage,dashboardReady,sessionReading} from '../src/main/console-readings.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {currentReading,desktopOnly,canListClient} from '../src/shared/connections.ts'
import {pendingClients} from '../src/renderer/quota-view.ts'

const id='muse-app',home='https://muse.ai/',action='a4'.repeat(21)
const current=()=>true
const resetsAt=Math.floor(Date.now()/1000)+3600
const paid={success:true,subscription:{tier:{name:'Power'},usage:{percentUsed:37.5,resetsAt},
  usageRowValueLabel:'37.5% used (312.5M tokens left)',topupBalance:2000000,topupTotal:8000000,
  topupRowValueLabel:'75% used (9M tokens left)',agreement:{currentPeriodEndTime:resetsAt+1000},account:'private'}}
const page='<script src="/_next/static/immutable/chunks/initial.js"></script>'
const source='(0,x.createServerReference)("'+action+'",x.callServer,void 0,x.resolve,"fetchSubscriptionAction")'
const flight='0:{"metadata":"private"}\n1:'+JSON.stringify(paid)+'\n'
const read=(request,cache={},check=current)=>sessionReading(id,request,check,assert.fail,cache)

test('Muse App and Muse Code keep separate detection, accounts, searches and catalog eligibility',()=>{
  const installed={[id]:{app:true},'meta-muse':{cli:true}}
  const code={id:'meta-muse',error:'museNoAllowance'}
  const pending=(search,shown=[])=>pendingClients(installed,{meters:[code]},shown,search).map(m=>m.key)
  assert.deepEqual(pending('muse'),[id,code.id])
  assert.deepEqual(pending('muse.ai'),[id])
  assert.deepEqual(pending('muse code'),[code.id])
  assert.deepEqual(pending('',[{id}]),[code.id])
  assert.ok(desktopOnly(id))
  assert.ok(!canListClient(id,{id,at:Date.now(),...meter(id,paid)},true))
  assert.throws(()=>meter(code.id,paid))
  assert.throws(()=>meter(id,{schemaVersion:1,allowance:{asOfMs:Date.now(),weekly:{usedPercent:50}}}))
})

test('weekly percentage, billing date and extra Muse tokens are independent',()=>{
  const reading=meter(id,paid)
  assert.deepEqual(reading.rows.map(({value,period,reset})=>[value,period,reset]),[[62.5,'weekly',resetsAt*1000]])
  assert.equal(reading.left,62.5)
  assert.equal(reading.planName,'Power')
  assert.equal(reading.weeklyTokens,'312.5M')
  assert.equal(reading.additionalTokens,'9M')
  assert.equal(reading.billingPeriodEnd,(resetsAt+1000)*1000)
  assert.equal(reading.extraUSD,undefined)
  const free=meter(id,{success:true,subscription:{tier:{name:'Muse Free'},usage:{percentUsed:100,resetsAt}}})
  assert.equal(free.left,0)
  assert.equal(free.weeklyTokens,undefined)
  assert.ok(currentReading({id,at:Date.now(),...free}))
  const hidden=meter(id,{success:true,subscription:{...paid.subscription,usage:{percentUsed:0},tier:{name:'private'},
    usageRowValueLabel:'private',topupRowValueLabel:'private'}})
  assert.equal(hidden.left,100)
  assert.equal(hidden.extraUSD,2)
  assert.doesNotMatch(JSON.stringify(hidden),/private/)
  for(const usage of [null,{}, {percentUsed:null},{percentUsed:'0'},{percentUsed:-1},{percentUsed:101},
    {percentUsed:1,resetsAt:resetsAt*1000},{percentUsed:1,resetsAt:resetsAt-5000}]){
    assert.throws(()=>meter(id,{success:true,subscription:{usage}}))
  }
})

test('allow only official sign-in pages and check usage on the Muse origin',()=>{
  for(const url of ['https://auth.muse.ai/start','https://auth.meta.com/login']){
    assert.ok(allowedPage(id,url))
    assert.ok(!dashboardReady(id,url))
    assert.ok(!allowedPage('qoder',url))
  }
  assert.ok(dashboardReady(id,home))
  for(const url of ['http://muse.ai/','https://muse.ai:4000','https://name@muse.ai','https://muse.ai.example.org','https://auth.muse.ai.evil.org'])
    assert.ok(!allowedPage(id,url))
})

test('discover the Muse settings action, keep credentials on the dashboard and cache only a working reference',async()=>{
  const calls=[],cache={}
  const request=async(url,init)=>{
    calls.push(init.method)
    assert.equal(init.redirect,'manual')
    assert.equal(init.cache,'no-store')
    assert.ok(init.signal)
    assert.equal(init.headers.Cookie,undefined)
    if(init.method==='POST'){
      assert.equal(url,home)
      assert.equal(init.headers['Next-Action'],action)
      assert.equal(init.headers['Sec-Fetch-Site'],'same-origin')
      assert.equal(init.credentials,'include')
      assert.deepEqual(JSON.parse(init.body),[{includeAgreement:true}])
      return new Response(flight)
    }
    if(url===home){
      assert.equal(init.credentials,'include')
      return new Response(page+'<script src="https://invalid.test/download.js"></script>')
    }
    assert.equal(url,home+'_next/static/immutable/chunks/initial.js')
    assert.equal(init.credentials,'omit')
    return new Response(source)
  }
  assert.deepEqual(await read(request,cache),meter(id,paid))
  assert.deepEqual(cache,{action})
  assert.doesNotMatch(JSON.stringify(await read(request,cache)),/private/)
  assert.deepEqual(calls,['GET','GET','POST','POST'])
})

test('rediscover a changed Muse action once, including lazy settings modules',async()=>{
  for(const status of [400,404,409]){
    const cache={action:'b'.repeat(42)}
    let posts=0
    const result=await read(async(url,init)=>{
      if(init.method==='POST')return ++posts===1?new Response('',{status}):new Response(flight)
      if(url===home)return new Response(page)
      if(url.endsWith('initial.js'))return new Response('x.A(96).then(({preloadHatchSettingsData:z})=>z());,96,a=>{a.v(b=>Promise.all(["static/chunks/usage.js"]))}')
      assert.equal(url,home+'_next/static/chunks/usage.js')
      return new Response(source)
    },cache)
    assert.equal(posts,2)
    assert.equal(result.left,62.5)
    assert.deepEqual(cache,{action})
  }
})

test('reject unrelated actions in embedded Muse scripts and conflicting results',async()=>{
  const html=JSON.stringify([page,'https://example.org/_next/static/chunks/other.js','static/chunks/../other.js'])
  const calls=[]
  await assert.rejects(read(async(url,init)=>{
    calls.push([url,init.method])
    return new Response(url===home?html:source.replace('fetchSubscriptionAction','updateSubscriptionAction'))
  }),/invalidReading/)
  assert.deepEqual(calls,[[home,'GET'],[home+'_next/static/immutable/chunks/initial.js','GET']])
  const conflict='1:'+JSON.stringify({...paid,error:'private'})
  await assert.rejects(read(async()=>new Response(conflict),{action}),/invalidReading/)
})

test('do not retry other identities or accept stale, unauthorized, conflicting or oversized Muse responses',async()=>{
  for(const [status,code] of [[302,'invalidKey'],[401,'invalidKey'],[403,'invalidKey'],[429,'tooManyChecks'],[503,'serviceUnavailable']]){
    let count=0
    await assert.rejects(read(async()=>{count++;return new Response('',{status})},{action}),new RegExp(code))
    assert.equal(count,1)
  }
  for(const data of [flight+flight,'1:{"success":false}','<html>private</html>','x'.repeat(1048577)]){
    await assert.rejects(read(async()=>new Response(data),{action}),/invalidReading/)
  }
  const loggedOut=JSON.stringify(JSON.stringify({prelude:{user:{kind:'loggedOut'}}}))
  await assert.rejects(read(async()=>new Response(loggedOut)),/invalidKey/)
  await assert.rejects(read(async()=>new Response(JSON.stringify(loggedOut))),/invalidKey/)
  let live=true
  await assert.rejects(read(async()=>{live=false;return new Response(flight)},{action},()=>live),/invalidKey/)
  let posts=0
  const cache={action}
  await assert.rejects(read(async(url,init)=>{
    if(init.method==='POST'){posts++;return new Response('',{status:409})}
    return new Response(url===home?page:source)
  },cache),/invalidReading/)
  assert.equal(posts,2)
  assert.deepEqual(cache,{})
})

test('restore only confirmed Muse App consent and invalidate late checks on pause or disconnect',async t=>{
  const root=mkdtempSync(join(tmpdir(),'argus-muse-monitor-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const files=userFiles(root)
  const uid='monitor:'+id
  let calls=0,wait
  const create=()=>createQuotas(files,{},assert.fail,{clients:{home:root,appData:root,env:{}},codex:assert.fail,
    sessions:{[id]:{read:async()=>{calls++;return wait?wait.promise:meter(id,paid)}}}})
  let q=create()
  assert.equal(await q.refresh(id),'noReadings')
  assert.equal(calls,0)
  q.monitoring({uid,state:'connect'})
  assert.equal(await q.refresh(id),'synced')
  q=create()
  assert.equal(await q.refresh(id),'synced')
  assert.equal(q.status().enabledClients[id],true)
  assert.equal(calls,2)
  wait=Promise.withResolvers()
  const pending=q.refresh(id)
  q.monitoring({uid,state:'monitorPaused'})
  wait.resolve(meter(id,paid))
  await pending
  q.monitoring({uid,state:'restore'})
  assert.equal(await q.refresh(id),'noReadings')
  q.monitoring({uid,state:'connect'})
  q.monitoring({uid,state:'disconnect'})
  assert.equal(await create().refresh(id),'noReadings')
  assert.equal(calls,3)
  assert.doesNotMatch(JSON.stringify(files.get('monitoring.json')),/private|Power|tokens|cookie/i)
})
