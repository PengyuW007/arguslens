// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {meter} from '../src/main/adapters.ts'
import {userFiles} from '../src/main/storage.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {cursorReading,cursorPlan} from '../src/main/cursor-reading.ts'
import {monitors,desktopOnly,currentReading} from '../src/shared/connections.ts'
import {accountState,connectionMethod,localAccount,showReading} from '../src/renderer/quota-view.ts'

const future='2099-01-01T00:00:00Z'
const monitor=id=>monitors.find(m=>m.id===id)
test('distinguish local clients, CLI profiles, web sessions and credentials across both desktop releases',()=>{
  const groups={
    'Local sign-in':['grok','meta-muse','antigravity','antigravity-credits','ark-coding-plan','kiro','windsurf','aihubmix'],
    'CLI profile':['tokenhub','tokenhub-hunyuan'],
    'Web sign-in':['muse-app','cursor','bailian','trae-cn','doubao','workbuddy','stepfun','qoder','qoder-cn'],
    'Billing token':['huggingface','huggingface-org'],
    'Team key':['xai'],
    'API key':['mimo','mimo-plan','poe','venice','fal','ollama-cloud','synthetic','novita']
  }
  assert.deepEqual(monitors.filter(m=>desktopOnly(m.id)||m.id==='cursor').map(m=>m.id).sort(),
    Object.values(groups).flat().sort())
  for(const [method,ids] of Object.entries(groups))for(const id of ids){
    const m=monitor(id)
    assert.equal(connectionMethod(m),method,id)
    assert.equal(localAccount(m,{error:'clientSignedOut'}),false)
    assert.equal(localAccount(m,{at:Date.now(),rows:[{value:0}]}),method==='Local sign-in'||method==='CLI profile')
  }
  const hint={id:'cursor',identity:'x...@example.org',notice:'cachedAccount'}
  assert.equal(localAccount(monitor('cursor'),hint),true)
  assert.equal(showReading(hint,false),false)
})

test('reject stale or missing billing values at display time even without a new dashboard snapshot',()=>{
  const at=Date.now()
  const source={id:'poe',at,rows:[{unit:'points',value:0}]}
  assert.ok(showReading(source,true))
  for(const change of [{rows:[{models:['model']}]},{rows:[{value:null}]},{rows:[{value:0,reset:at}]},
    {at:at-60000},{at:at+60000},{refill:at},{expires:at},{notice:'noReadings'},{error:'invalidKey'}]){
    const reading={...source,...change}
    assert.equal(showReading(reading,true),false)
    assert.notEqual(accountState(monitor('poe'),true,reading,false),'connected')
  }
  for(const absolute of [{id:'trae-cn',creditsLeft:0,creditsTotal:0},{id:'ollama-cloud',allowanceUSD:0,includedUSD:0}]){
    assert.ok(currentReading({...absolute,at,rows:[{value:null}]}))
  }
})

test('prefer a confirmed Cursor weekly grant when the legacy monthly endpoint is missing',async()=>{
  const weekly={isUnified:true,includedLimitZero:false,usagePercent:100,nextResetTimestampUtc:future}
  const read=(failure,shared)=>cursorReading(async path=>{
    if(path==='/api/auth/me')return {email:'test@example.org'}
    if(path==='/api/usage-summary')throw failure
    return shared
  })
  const result=await read('unavailable',weekly)
  assert.equal(result.sharedGrok,true)
  assert.equal(result.left,0)
  assert.equal(result.rows[0].reset,Date.parse(future))
  assert.equal((await read('expired',weekly)).error,'cursorExpired')
  assert.equal((await read('unavailable',{...weekly,error:'denied'})).rows,undefined)
  const individualUsage={plan:{enabled:true,totalPercentUsed:50}}
  for(const change of [{billingCycleStart:future},{billingCycleEnd:'invalid'},{error:'unknown'},{success:false}]){
    assert.throws(()=>cursorPlan({individualUsage,...change}))
  }
})

test('read the current Bailian China plan across console versions without mixing quotas',()=>{
  const quota={perFiveHourUsedQuota:'50',perFiveHourTotalQuota:'50',perFiveHourQuotaNextRefreshTime:future,
    perMonthUsedQuota:5,perMonthTotalQuota:20}
  const instance={instanceStatus:'valid',plan_name:'Standard',commodityCode:'sfm_codingplan_public_cn',
    expirationTime:future,coding_plan_quota_info:quota}
  const read=items=>meter('bailian',{success_response:{DataV2:JSON.stringify({coding_plan_instance_infos:items})}})
  const result=read([{status:'EXPIRED'},instance])
  assert.deepEqual(result.rows.map(r=>r.value),[0,75])
  assert.equal(result.rows[0].reset,Date.parse(future))
  assert.equal(result.expires,Date.parse(future))
  assert.equal(result.planName,'Standard')
  for(const change of [{startTime:future},{expirationTime:'2025-01-01 00:00:00'},{commodityCode:'other'},
    {active:'false'},{coding_plan_quota_info:{...quota,per5HourTotalQuota:1}}]){
    assert.throws(()=>read([{...instance,...change}]))
  }
})

test('replace a successful client reading when its next manual check throws',async t=>{
  const home=mkdtempSync(join(tmpdir(),'argus-audit-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  let fails=false
  const q=createQuotas(userFiles(home),{},assert.fail,{clients:{home,appData:home,env:{}},optional:async()=>{
    if(fails)throw Error('sensitive fixture')
    return {rows:[{period:'weekly',value:43}],left:43}
  }})
  q.monitoring({uid:'monitor:grok',state:'connect'})
  assert.equal(await q.refresh('grok'),'synced')
  fails=true
  assert.equal(await q.refresh('grok'),'clientUnavailable')
  const failed=q.status().meters.find(m=>m.id==='grok')
  assert.equal(failed.rows,undefined)
  assert.equal(showReading(failed,false),false)
  assert.doesNotMatch(JSON.stringify(failed),/sensitive/)
})

test('retain measured client windows when other windows have no allowance or no active clock',()=>{
  const plan=meter('antigravity',{status:'SUCCESS',command:{name:'usage',data:{groups:[{name:'Gemini',buckets:[
    {window:'daily'},{window:'weekly',remaining_fraction:1,reset_time:'1970-01-01T00:00:00Z'},
    {window:'5h',remaining_fraction:0,reset_time:future}
  ]}]}}})
  assert.deepEqual(plan.rows.map(r=>r.value),[100,0])
  assert.equal(plan.rows[0].reset,undefined)
  const step=meter('stepfun',{status:1,weekly_usage_left_rate:0,weekly_usage_reset_time:Date.parse(future)})
  assert.equal(step.rows.length,1)
  assert.equal(step.rows[0].period,'weekly')
  assert.equal(step.left,0)
  assert.throws(()=>meter('stepfun',{status:1,weekly_usage_reset_time:Date.parse(future)}))
  assert.throws(()=>meter('poe',{success:false,current_point_balance:0}))
  assert.throws(()=>meter('xai',{success:false,total:{val:'0'}}))
})
