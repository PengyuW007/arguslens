// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {meter} from '../src/main/adapters.ts'
import {queryAccount} from '../src/main/account-query.ts'
import {optionalUsage} from '../src/main/optional-clients.ts'
import {allowedPage,consoleReading,pages} from '../src/main/console-readings.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {desktopOnly,directory,matchesProvider} from '../src/shared/connections.ts'
import {assess,defaults} from '../src/renderer/alerts.ts'
import {showReading} from '../src/renderer/quota-view.ts'

const start='2025-01-01T00:00:00Z',end='2099-01-01T00:00:00Z'
function hubProfile(type='user'){
  const user={type:'user',name:'private',id:'a'.repeat(24)}
  const org={type:'org',name:'fixture-org',id:'b'.repeat(24)}
  const entity={type,_id:type==='org'?org.id:user.id}
  const scoped=[{entity,permissions:[type+'.billing.read']}]
  return {...user,orgs:[org],auth:{type:'access_token',accessToken:{role:'fineGrained',fineGrained:{scoped}}}}
}
const mimo={object:'token_plan',plan_code:'pro',period:{start_at:'2025-01-01 00:00:00',end_at:'2099-01-01 00:00:00'},
  quota:{total_credits:400,used_credits:400,remaining_credits:0}}
const wallet={object:'balance',is_available:false,balance_infos:[{
  currency:'CNY',total_available:'3.80',frozen_balance:'3.80',cash_balance:'2.40',gift_balance:'1.40',credit_available:'0.00'
}]}
const ollama={included:{period:{from:start,until:end},balance_usd:1,allowance_usd:5},purchased:{balance_usd:0}}
const venice={data:{balances:{USD:0,DIEM:2.25,BUNDLED_CREDITS:3},accessPermitted:false}}
const examples=[
  ['mimo-plan','tp-example','token-plan-cn.xiaomimimo.com/v1/platform/token_plan',mimo,0],
  ['mimo','sk-example','api.xiaomimimo.com/v1/platform/balance',wallet,0],
  ['poe','poe-example','api.poe.com/usage/current_balance',{current_point_balance:0},0],
  ['huggingface','hf_example','huggingface.co/api/settings/billing/credits',{balanceUsd:1.5,billingMode:'prepaid'},1.5],
  ['synthetic','sk-example','api.synthetic.new/v2/quotas',{planWeeklyLimit:{percentRemaining:50,nextRegenAt:end}},50],
  ['novita','key-example','api.novita.ai/openapi/v1/billing/balance/detail',
    {availableBalance:'12345',cashBalance:'10',outstandingInvoices:'0',creditLimit:'30000'},1.2345],
  ['fal','id:example','api.fal.ai/v1/account/billing?expand=credits',{credits:{currency:'USD',current_balance:0}},0],
  ['ollama-cloud','key-example','ollama.com/api/balance',ollama,20],
  ['venice','VENICE_INFERENCE_KEY_example','api.venice.ai/api/v1/api_keys/rate_limits',venice,0]
]
function paths(t){
  const home=mkdtempSync(join(tmpdir(),'argus-billing-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  return {home,appData:home,env:{PATH:home,AIHUBMIX_TOKEN:'private',TENCENTCLOUD_SECRET_ID:'private'}}
}
test('verify each new key before retention, keep errors off the quota page and preserve zero',async t=>{
  const files=userFiles(paths(t).home)
  const storage={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from(v),decryptString:v=>v.toString()}
  for(const [id,key,endpoint,response,value] of examples){
    let status=403
    const q=createQuotas(files,storage,async(url,options)=>{
      if(id==='huggingface'&&url==='https://huggingface.co/api/whoami-v2'){
        return Response.json(hubProfile(),{status})
      }
      assert.equal(url,'https://'+endpoint)
      assert.equal(options.headers.Authorization,(id==='fal'?'Key ':'Bearer ')+key)
      assert.equal(options.credentials,'omit')
      assert.equal(options.redirect,'error')
      assert.equal(options.method,'GET')
      return Response.json({...response,private:key},{status})
    })
    const read=()=>q.status().meters.find(m=>m.id===id)
    assert.ok(desktopOnly(id))
    assert.equal(await q.save({id,key}),'permissionDenied')
    assert.ok(!existsSync(files.path(id+'.key')))
    status=200
    assert.equal(await q.save({id,key}),'saved',id)
    assert.equal(read().rows[0].value,value)
    assert.ok(showReading(read(),true))
    assert.ok(!readFileSync(files.path(id+'.meter'),'utf8').includes(key))
    assert.throws(()=>meter(id,{...response,error:'bad'}))
    assert.throws(()=>meter(id,{}))
    status=401
    await q.refresh(id)
    assert.equal(read().error,'invalidKey')
    assert.ok(!showReading(read(),true))
    await q.save({id,remove:true})
    assert.equal(read(),undefined)
  }
  for(const [id,key] of [['venice','VENICE_ADMIN_KEY_example'],['mimo','tp-example'],['mimo-plan','sk-example']]){
    await assert.rejects(queryAccount(id,key,assert.fail),/invalidKey/)
  }
})
test('bind Hub organization credit to one validated namespace and reject personal fallback',async t=>{
  const files=userFiles(paths(t).home)
  const storage={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from(v),decryptString:v=>v.toString()}
  const id='huggingface-org',key='hf_example'
  let calls=0
  const q=createQuotas(files,storage,async(url,options)=>{
    calls++
    if(url==='https://huggingface.co/api/whoami-v2')return Response.json(hubProfile('org'))
    assert.equal(url,'https://huggingface.co/api/organizations/fixture-org/billing/credits')
    assert.equal(options.headers.Authorization,'Bearer '+key)
    return Response.json({billingMode:'prepaid',balanceUsd:8,balances:[
      {type:'included',balanceUsd:3},{type:'granted',balanceUsd:2},{type:'granted',balanceUsd:3}
    ]})
  })
  for(const workspace of [undefined,'..','private/item','test?query'])assert.equal(await q.save({id,key,workspace}),'failed')
  assert.equal(calls,0)
  assert.equal(await q.save({id,key,workspace:'fixture-org'}),'saved')
  await q.refresh(id)
  assert.equal(calls,4)
  const reading=q.status().meters.find(m=>m.id===id)
  assert.equal(reading.rows[0].value,8)
  assert.deepEqual(reading.rows[0].parts,{Included:3,Granted:5})
  assert.doesNotMatch(JSON.stringify(reading),/fixture-org|hf_example/)
})
test('reject expired, overprivileged and wrong-account Hub grants before requesting credits',async()=>{
  for(const type of ['org','user']){
    const org=type==='org'
    const args=org?['huggingface-org','fixture-org']:['huggingface',undefined]
    for(const mutate of [
      auth=>auth.accessToken.role='write',
      auth=>auth.accessToken.role='god',
      auth=>auth.expiresAt=start,
      (_,fine)=>fine.global=['post.write'],
      (_,fine)=>fine.canReadGatedRepos=true,
      (_,fine)=>fine.scoped[0].entity._id='c'.repeat(24),
      (_,fine)=>fine.scoped[0].permissions.push(type+'.billing.write'),
      (_,fine)=>fine.scoped[0].permissions=[type+'.billing.write'],
      (_,fine)=>fine.scoped=[]
    ]){
      const {auth,...user}=hubProfile(type)
      mutate(auth,auth.accessToken.fineGrained)
      let calls=0
      await assert.rejects(queryAccount(args[0],'hf_fixture',async url=>{
        assert.equal(url,'https://huggingface.co/api/whoami-v2')
        calls++
        return Response.json({...user,auth})
      },true,args[1]),/permissionDenied|invalidKey/)
      assert.equal(calls,1)
    }
  }
})
test('expire Hub totals with the first positive grant and retain measured zero',()=>{
  const balance={billingMode:'postpaid',balanceUsd:2,balances:[
    {type:'granted',balanceUsd:0,expiresAt:start},
    {type:'purchased',balanceUsd:1,expiresAt:end},
    {type:'included',balanceUsd:1,expiresAt:'2098-01-01T00:00:00Z'}
  ]}
  assert.equal(meter('huggingface',balance).expires,Date.parse('2098-01-01T00:00:00Z'))
  balance.balances[0].balanceUsd=1
  assert.throws(()=>meter('huggingface',balance))
  assert.equal(meter('huggingface-org',{billingMode:'prepaid',balanceUsd:0,balances:[]}).rows[0].value,0)
})
test('keep replenishment, package boundaries and extra credit distinct',()=>{
  assert.equal(meter('mimo-plan',mimo).rows[0].reset,Date.parse(end))
  assert.throws(()=>meter('mimo-plan',{...mimo,period:{...mimo.period,end_at:'2025-01-02 00:00:00'}}))
  assert.throws(()=>meter('mimo-plan',{...mimo,period:{...mimo.period,end_at:'2099-02-30 00:00:00'}}))
  const weeklyTokenLimit={percentRemaining:82.4,nextRegenAt:end,maxCredits:'30.00',remainingCredits:'24.72'}
  const credits=meter('synthetic',{weeklyTokenLimit})
  assert.equal(credits.creditsLeft,24.72)
  assert.equal(credits.creditsTotal,30)
  const plan=meter('synthetic',{weeklyTokenLimit,planWeeklyLimit:{percentRemaining:70,nextRegenAt:end}})
  assert.equal(plan.left,70)
  assert.equal(plan.creditsLeft,undefined)
  assert.throws(()=>meter('synthetic',{weeklyTokenLimit:{...weeklyTokenLimit,remainingCredits:'-0.5'}}))
  const weekly=meter('synthetic',{weeklyTokenLimit:{percentRemaining:0,nextRegenAt:end},subscription:{limit:120,requests:12}})
  assert.equal(weekly.refill,Date.parse(end))
  assert.equal(weekly.rows[0].reset,undefined)
  assert.equal(weekly.left,0)
  assert.equal(meter('synthetic',{subscription:{limit:10,requests:8,renewsAt:end}}).left,20)
  assert.equal(meter('ollama-cloud',ollama).extraUSD,0)
  assert.equal(meter('ollama-cloud',{included:{session:{remaining_percent:0,resets_at:end},weekly:{remaining_percent:30,resets_at:end}}}).left,0)
  assert.equal(meter('venice',venice).diem,2.25)
  assert.equal(meter('venice',venice).accessPermitted,false)
  assert.throws(()=>meter('fal',{credits:{currency:'EUR',current_balance:9}}))
  assert.throws(()=>meter('poe',{current_point_balance:null}))
  assert.throws(()=>meter('synthetic',{subscription:{limit:0,requests:0,renewsAt:end}}))
  const now=Date.now()
  const balances=examples.map(([id,,,data])=>({id,at:now,...meter(id,data)}))
  const alerts=assess(balances,defaults,{},now).alerts
  assert.ok(alerts.some(a=>a.key==='mimo:CNY'))
  assert.ok(!alerts.some(a=>a.key.startsWith('poe:')))
})
test('use xAI scopeId without the deprecated teamId and reject mismatched history',async()=>{
  const teamId='a0000000-1234-4567-aaaa-000000000001'
  const grant={scope:'SCOPE_TEAM',scopeId:teamId,acls:['team-token:endpoint:ListPrepaidBalanceChanges']}
  const balance=await queryAccount('xai','xai-fixture-management',async url=>{
    if(url.endsWith('/validation'))return Response.json(grant)
    assert.equal(url,'https://management-api.x.ai/v1/billing/teams/'+teamId+'/prepaid/balance')
    return Response.json({total:{val:'-900'},changes:[{teamId}]})
  })
  assert.equal(balance.rows[0].value,9)
  const read=async url=>Response.json(url.endsWith('/validation')?grant:
    {total:{val:'-900'},changes:[{teamId:'a0000000-1234-4567-aaaa-000000000002'}]})
  await assert.rejects(queryAccount('xai','xai-fixture-management',read),/invalidReading/)
})
test('limit commands to explicit profile, product and read-only operations',async t=>{
  const location=paths(t)
  const plan={ProductType:'personal',PackageStatus:'active',TotalCredits:'100',TotalUsed:'70',StartTime:start,ExpireTime:end,
    ResourceId:'pre-tp-private-123456',CycleCredits:'10'}
  const credits={status:'SUCCESS',num_turns:0,command:{name:'credits',data:{remaining_credits:0,upgrade_uri:'private'}}}
  const profile={success:true,data:{username:'private',quota:6170000}}
  for(const [id,file,output,expected] of [
    ['tokenhub','tccli',plan,30],['tokenhub-hunyuan','tccli',{...plan,ProductType:'personal-hunyuan'},30],
    ['antigravity-credits','agy',credits,0],['aihubmix','aihubmix',profile,12.34]
  ]){
    writeFileSync(join(location.home,file+(process.platform==='win32'?'.exe':'')),'',{mode:0o700})
    const result=await optionalUsage(id,location,assert.fail,()=>true,async(_,args,options)=>{
      assert.equal(options.env.AIHUBMIX_TOKEN,undefined)
      assert.equal(options.env.TENCENTCLOUD_SECRET_ID,undefined)
      if(args[0]==='--version')return {stdout:'1.5.29'}
      if(file==='agy')assert.deepEqual(args.slice(-4),['-p','/credits','--output-format','json'])
      if(file==='tccli')assert.deepEqual(args.slice(0,6),['tokenhub','DescribeTokenPlanPersonalPackage','--ProductType',output.ProductType,'--profile','arguslens'])
      if(file==='aihubmix')assert.deepEqual(args,['me','--json','--base-url','https://aihubmix.com'])
      return {stdout:JSON.stringify(output)}
    })
    assert.equal(result.rows?.[0].value,expected,id)
    assert.doesNotMatch(JSON.stringify(result),/private/)
  }
  assert.throws(()=>meter('tokenhub-hunyuan',plan))
  assert.throws(()=>meter('tokenhub',{...plan,PackageStatus:'isolated'}))
  assert.throws(()=>meter('antigravity-credits',{...credits,num_turns:1}))
  assert.throws(()=>meter('antigravity-credits',{...credits,command:{name:'credits',data:{}}}))
})
test('isolate console sessions, discard late results and exclude shared or unrelated credit',async()=>{
  const qoder={totalQuota:{quotaSummary:{usedValue:9,limitValue:10,remainingValue:1}},sharedQuota:{quotaSummary:{remainingValue:10}},nextResetAt:end}
  const step={status:1,plan_credit_rate_limit:{subscription_credit_left_rate:'0.5',subscription_credit_reset_time:Date.parse(end)/1000}}
  const now=Date.now()
  const personal={window_limit_groups:[{window_limits:[{start_time:now-1000,end_time:now-1000+18000000,used_percent:33}]}]}
  const doubao={code:0,data:{window_limit_section:personal,incentive_quota_section:{...personal,usage_exhausted:true}}}
  assert.throws(()=>meter('doubao',{code:0,data:{enterprise_window_limit_section:personal}}))
  const work={code:0,data:{Packages:[{CapacityUnit:'credits',CycleTotalCapacity:'5',CycleRemainCapacity:'0'},{CapacityUnit:'tokens'}]}}
  for(const [id,data,expected] of [['doubao',doubao,67],['qoder',qoder,10],['qoder-cn',qoder,10],['stepfun',step,50],['workbuddy',work,0]]){
    assert.ok(allowedPage(id,pages[id]))
    assert.ok(!allowedPage(id,'https://other.example/usage'))
    assert.ok(!allowedPage(id,pages[id].replace('https://','https://name@')))
    let current=true
    const read=async(url,options)=>{
      assert.equal(new URL(url).origin,new URL(pages[id]).origin)
      assert.equal(options.credentials,'include')
      assert.equal(options.redirect,'error')
      assert.equal(options.headers.Cookie,undefined)
      if(id==='doubao')assert.deepEqual(JSON.parse(options.body),{product_line:'membership'})
      if(id==='stepfun')assert.equal(options.headers['oasis-webid'],'fixture')
      return Response.json(data)
    }
    assert.equal((await consoleReading(id,read,()=>current,'fixture')).left,expected)
    await assert.rejects(consoleReading(id,async(...args)=>{current=false;return read(...args)},()=>current,'fixture'))
  }
  assert.throws(()=>meter('workbuddy',{code:0,data:{Packages:[]}}))
  assert.throws(()=>meter('stepfun',{...step,status:0}))
  assert.throws(()=>meter('qoder',{...qoder,nextResetAt:start}))
  assert.equal(meter('stepfun',{status:1,five_hour_usage_reset_time:Date.parse(end)/1000,weekly_usage_reset_time:Date.parse(end)/1000,
    five_hour_usage_left_rate:0,weekly_usage_left_rate:1}).left,0)
})
test('recognize Chinese search aliases for the desktop providers',()=>{
  const entries=directory({history:[],plugin:[],configuration:[],warnings:[]})
  for(const [id,alias] of [['doubao','\u8c46\u5305'],['mimo','\u5c0f\u7c73'],['tokenhub','\u817e\u8baf'],['antigravity','\u53cd\u91cd\u529b'],['stepfun','\u9636\u8dc3']]){
    assert.ok(matchesProvider(entries.find(e=>e.monitor?.id===id),alias))
  }
})
