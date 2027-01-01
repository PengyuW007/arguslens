// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {bailianReading,allowedBailianPage} from '../src/main/bailian.ts'
import {cursorReading} from '../src/main/cursor-reading.ts'
import {queryAccount} from '../src/main/account-query.ts'
import {meter} from '../src/main/adapters.ts'
import {optionalUsage} from '../src/main/optional-clients.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {showReading} from '../src/renderer/quota-view.ts'
import {assess,defaults} from '../src/renderer/alerts.ts'
import {directory,matchesProvider} from '../src/shared/connections.ts'

const future='2099-01-01T00:00:00Z'
const reset=Date.parse(future)
const key='xai-synthetic-management'
const team='12345678-1234-1234-1234-123456789012'
const grant={scope:'SCOPE_TEAM',scopeId:team,teamId:team,acls:['team-token:endpoint:ListPrepaidBalanceChanges']}
const storage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}
const grok={status:'ok',period:'weekly',usedPercent:100,plan:'Premium',resetsAt:future,payAsYouGo:{usedCents:44}}
const bucket={id:'gemini-5h',window:'5h',remaining_fraction:0,reset_time:future}
const agy=groups=>({status:'SUCCESS',command:{name:'usage',data:{groups}}})
const ark={viewer:{user_name:'private'},items:[{product:'coding-plan',edition:'personal',subscribed:true,
  periods:[{label:'session',percent:95,reset_at:future},{label:'weekly',percent:0},{label:'monthly',percent:1}]}]}
const kiro={usageBreakdownList:[{resourceType:'CREDIT',currentUsageWithPrecision:9.5,usageLimitWithPrecision:10}],
  nextDateReset:reset/1000,userInfo:{email:'private@example.org'}}
const wind={userStatus:{planStatus:{dailyQuotaRemainingPercent:0,weeklyQuotaRemainingPercent:60,
  dailyQuotaResetAtUnix:String(reset/1000),overageBalanceMicros:'0'}}}
function fixture(t){
  const home=mkdtempSync(join(tmpdir(),'argus-providers-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  return {home,appData:home,env:{PATH:home,GEMINI_API_KEY:'private'}}
}
test('validate the exact team grant before billing, including replacement and revocation',async t=>{
  const {home}=fixture(t)
  const files=userFiles(home)
  let permissions=grant,total='0',calls=[]
  const request=async(url,options)=>{
    calls.push(url)
    assert.equal(options.method,'GET')
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.headers.Authorization,'Bearer '+key)
    return Response.json(url.endsWith('validation')?permissions:{total:{val:total},secret:key})
  }
  const q=createQuotas(files,storage,request)
  for(const invalid of [{scope:'SCOPE_ORG'},{scopeId:'other'},{teamId:'../'},{acls:['*']},{acls:[...grant.acls,'write']}]){
    permissions={...grant,...invalid}
    assert.equal(await q.save({id:'xai',key}),'permissionDenied')
    assert.equal(existsSync(files.path('xai.key')),false)
  }
  assert.equal(calls.length,5)
  calls=[]
  permissions=grant
  assert.equal(await q.save({id:'xai',key}),'saved')
  assert.deepEqual(calls,['https://management-api.x.ai/auth/management-keys/validation',
    'https://management-api.x.ai/v1/billing/teams/'+team+'/prepaid/balance'])
  const read=()=>q.status().meters.find(m=>m.id==='xai')
  assert.equal(read().rows[0].value,0)
  assert.equal(read().identity,'Team ...789012')
  assert.equal(showReading(read(),true),true)
  assert.ok(!JSON.stringify(read()).includes(team))
  assert.ok(!readFileSync(files.path('xai.meter'),'utf8').includes(key))
  for(const [val,value] of [['-125',1.25],['10',-0.1]]){
    total=val
    await q.refresh('xai')
    assert.equal(read().rows[0].value,value)
  }
  total='12.3'
  await q.refresh('xai')
  assert.equal(read().error,'invalidReading')
  assert.equal(showReading(read(),true),false)
  await q.save({id:'xai',remove:true})
  assert.equal(read(),undefined)
  await assert.rejects(queryAccount('xai',key,async()=>new Response(null,{status:401})),/invalidKey/)
})
test('accept only bounded usage commands, mask identity and keep pools separate',async t=>{
  const paths=fixture(t)
  for(const [id,exe,version,output,args,left] of [
    ['grok','grok','2.0.25',grok,['usage','--json'],0],
    ['antigravity','agy','1.5.22',agy([{name:'Gemini',buckets:[bucket]}]),['usage','--json'],0],
    ['ark-coding-plan','arkcli',null,ark,['usage','plan','--product','coding-plan','--format','json'],5]
  ]){
    const file=join(paths.home,exe+(process.platform==='win32'?'.exe':''))
    writeFileSync(file,'',{mode:0o700})
    const calls=[]
    const result=await optionalUsage(id,paths,assert.fail,()=>true,async(path,argv,options)=>{
      calls.push(argv)
      assert.equal(path,file)
      assert.ok(options.timeout>0&&options.maxBuffer<=262144)
      assert.equal(options.env.GEMINI_API_KEY,undefined)
      return {stdout:argv[0]==='--version'?version:JSON.stringify(output)}
    })
    assert.equal(result.left,left)
    assert.equal(calls.length,version?2:1)
    assert.deepEqual(calls.at(-1).slice(-args.length),args)
    assert.doesNotMatch(JSON.stringify(result),/private|payAsYouGo/)
    if(version){
      let calls=0
      const old=await optionalUsage(id,paths,assert.fail,()=>true,async()=>{calls++;return {stdout:'1.0.0'}})
      assert.equal(old.error,id==='grok'?'clientSignedOut':'cliVersion')
      assert.equal(calls,1)
    }
  }
  const entries=directory({configuration:[],plugin:[],history:[],warnings:[]})
  assert.ok(matchesProvider(entries.find(e=>e.monitor?.id==='grok'),'supergrok'))
  // The Chinese product name should locate Ark in either locale.
  assert.ok(matchesProvider(entries.find(e=>e.monitor?.id==='ark-coding-plan'),'\u706b\u5c71\u65b9\u821f'))
})
test('a Grok limit with an unnamed period retains its reset without assuming a weekly pool',()=>{
  const data={...grok,period:null,usedPercent:0,partialFailure:null}
  const reading=meter('grok',data)
  assert.equal(reading.left,100)
  assert.equal(reading.rows[0].period,'subscription')
  assert.equal(reading.rows[0].reset,reset)
  for(const bad of [{period:undefined},{period:'unknown'},{usedPercent:null},{resetsAt:null},{partialFailure:true}]){
    assert.throws(()=>meter('grok',{...data,...bad}))
  }
})
test('reject empty, expired, duplicate and wrong-scope usage and separate model group alerts',()=>{
  for(const bad of [{usedPercent:null},{usedPercent:-1},{status:'error'},{resetsAt:'2020-01-01T00:00:00Z'},{partialFailure:true}]){
    assert.throws(()=>meter('grok',{...grok,...bad}))
  }
  assert.throws(()=>meter('ark-coding-plan',{items:[{...ark.items[0],edition:'team'}]}))
  assert.throws(()=>meter('windsurf',{userStatus:{planStatus:{overageBalanceMicros:'100'}}}))
  assert.throws(()=>meter('kiro',{usageBreakdownList:[{resourceType:'OTHER'}]}))
  for(const bad of [[],[bucket,bucket],[{...bucket,disabled:true}],[{...bucket,remaining_fraction:1.01}]]){
    assert.throws(()=>meter('antigravity',agy([{name:'Gemini',buckets:bad}])))
  }
  const reading=meter('antigravity',agy([{name:'Gemini',buckets:[bucket]},{name:'Other',buckets:[{...bucket,id:'other'}]}]))
  const now=Date.now()
  const {alerts}=assess([{...reading,id:'antigravity',at:now}],{...defaults,quota:true},{},now)
  assert.equal(new Set(alerts.map(a=>a.name)).size,2)
})
test('read current client grants from temporary databases, discard switched accounts and expired sessions',async t=>{
  let db,cli
  t.after(()=>{db?.close();cli?.close()})
  const paths=fixture(t)
  const file=join(paths.home,'Windsurf/User/globalStorage/state.vscdb')
  const dbFile=join(paths.home,process.platform==='linux'?'.local/share':'','kiro-cli/data.sqlite3')
  for(const f of [file,dbFile])mkdirSync(dirname(f),{recursive:true})
  db=new DatabaseSync(file)
  cli=new DatabaseSync(dbFile)
  db.exec('CREATE TABLE ItemTable(key TEXT PRIMARY KEY,value TEXT)')
  cli.exec('CREATE TABLE auth_kv(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE state(key TEXT,value TEXT)')
  const windKey='sk-ws-synthetic-only'
  const login=apiKey=>db.prepare("REPLACE INTO ItemTable VALUES('windsurfAuthStatus',?)").run(JSON.stringify({apiKey}))
  const auth=(expires_at,region='us-east-1')=>cli.prepare("REPLACE INTO auth_kv VALUES('kirocli:odic:token',?)")
    .run(JSON.stringify({access_token:'synthetic',refresh_token:'unused',region,expires_at}))
  auth(future)
  login(windKey)
  const read=(id,request)=>optionalUsage(id,paths,request,()=>true)
  const result=await read('kiro',async(url,options)=>{
    assert.equal(url,'https://codewhisperer.us-east-1.amazonaws.com/')
    assert.equal(options.headers.Authorization,'Bearer synthetic')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers['X-Amz-Target'],'AmazonCodeWhispererService.GetUsageLimits')
    assert.doesNotMatch(options.body,/unused/)
    return Response.json(kiro)
  })
  assert.equal(result.left,5)
  assert.equal(result.creditsLeft,0.5)
  assert.equal(result.rows[0].reset,reset)
  assert.doesNotMatch(JSON.stringify(result),/private|synthetic/)
  auth('2020-01-01T00:00:00Z')
  assert.equal((await read('kiro',assert.fail)).error,'clientSignedOut')
  auth(future,'not-a-region')
  assert.equal((await read('kiro',assert.fail)).error,'clientSignedOut')
  const status=await read('windsurf',async(url,options)=>{
    assert.equal(new URL(url).hostname,'server.self-serve.windsurf.com')
    assert.equal(JSON.parse(options.body).metadata.apiKey,windKey)
    assert.equal(options.redirect,'error')
    return Response.json(wind)
  })
  assert.equal(status.left,0)
  assert.equal(status.extraUSD,0)
  assert.equal(status.rows[0].reset,reset)
  const hidden={userStatus:{planStatus:{planInfo:{hideDailyQuota:true},dailyQuotaRemainingPercent:100}}}
  assert.throws(()=>meter('windsurf',hidden))
  login('devin-session-token$synthetic-session')
  const migrated=await read('windsurf',async(url)=>{
    assert.equal(new URL(url).hostname,'server.codeium.com')
    return Response.json({userStatus:{planStatus:{...hidden.userStatus.planStatus,weeklyQuotaRemainingPercent:0}}})
  })
  assert.deepEqual(migrated.rows.map(row=>row.period),['weekly'])
  assert.equal((await read('windsurf',async()=>{login(windKey+'x');return Response.json(wind)})).error,'clientSignedOut')
})
test('require opt-in across refresh paths, survive restart and drop late results after disconnect',async t=>{
  const clients=fixture(t)
  let calls=0,resolve
  const start=()=>createQuotas(userFiles(clients.home),{},assert.fail,{clients,codex:async()=>({}),optional:async()=>{
    calls++
    return new Promise(done=>{resolve=()=>done(meter('grok',grok))})
  }})
  const q=start(),uid='monitor:grok'
  await q.refresh('grok')
  await q.sync('timer')
  assert.equal(calls,0)
  assert.equal(q.monitoring({uid:'monitor:cursor',state:'connect'}),'failed')
  assert.equal(q.monitoring({uid,state:'connect'}),'monitorUpdated')
  const restarted=start()
  await restarted.syncRouting()
  assert.equal(calls,0)
  const pending=restarted.sync('timer','grok')
  assert.equal(calls,1)
  restarted.monitoring({uid,state:'disconnect'})
  resolve()
  await pending
  assert.ok(!restarted.status().meters.some(m=>m.id==='grok'))
  await start().refresh('grok')
  assert.equal(calls,1)
})

test('restrict Bailian to the signed-in China console and one unexpired plan',async()=>{
  assert.equal(allowedBailianPage('https://account.aliyun.com/login'),true)
  assert.equal(allowedBailianPage('https://account.aliyun.com.invalid'),false)
  const quota={per5HourUsedQuota:0,per5HourTotalQuota:100,per5HourQuotaNextRefreshTime:reset,
    perWeekUsedQuota:1,perWeekTotalQuota:2,perBillMonthUsedQuota:2,perBillMonthTotalQuota:2}
  const valid={status:'VALID',planName:'Pro',codingPlanQuotaInfo:quota}
  const expired={...valid,status:'EXPIRED',planName:'Old'}
  const request=async(url,options)=>{
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'include')
    if(url==='https://bailian.console.aliyun.com/tool/user/info.json')return Response.json({data:{secToken:'private&+',email:'private@example.org'}})
    const params=new URLSearchParams(options.body)
    assert.equal(new URL(url).hostname,'bailian-cs.console.aliyun.com')
    assert.equal(params.get('sec_token'),'private&+')
    assert.equal(JSON.parse(params.get('params')).Data.queryCodingPlanInstanceInfoRequest.commodityCode,'sfm_codingplan_public_cn')
    return Response.json({code:'200',data:{codingPlanInstanceInfos:[expired,valid]}})
  }
  const result=await bailianReading(request,()=>true)
  assert.deepEqual(result.rows.map(row=>row.value),[100,50,0])
  assert.equal(result.rows[0].reset,reset)
  assert.equal(result.planName,'Pro')
  assert.doesNotMatch(JSON.stringify(result),/private|Old/)
  await assert.rejects(bailianReading(request,()=>false))
  for(const items of [[expired],[valid,valid],[{...valid,endTime:'2020-01-01 00:00'}],[{planName:'Pro'}]]){
    assert.throws(()=>meter('bailian',{data:{codingPlanInstanceInfos:items}}))
  }
})

test('prefer one fresh shared Grok pool and keep legacy Cursor separate',async t=>{
  const clients=fixture(t)
  const pool={isUnified:true,hasNonZeroIncludedLimit:true,usagePercent:12,nextResetTimestampUtc:future}
  const summary={membershipType:'unified_premium',individualUsage:{plan:{totalPercentUsed:100}}}
  const read=shared=>cursorReading(async path=>path==='/api/auth/me'?{email:'test@example.org'}:
    path==='/api/usage-summary'?summary:shared)
  for(const missing of [null,{...pool,usagePercent:null},{...pool,includedLimitZero:true},{...pool,nextResetTimestampUtc:'2020-01-01'}]){
    const failed=await read(missing)
    assert.equal(failed.rows,undefined)
    assert.equal(showReading({...failed,id:'cursor',cursorEnabled:true},false),false)
  }
  const cursor=async()=>({...await read(pool),cursorEnabled:true})
  const q=createQuotas(userFiles(clients.home),{},assert.fail,{clients,cursor,optional:async()=>meter('grok',grok)})
  await q.refresh('cursor')
  const visible=()=>q.status().meters.filter(m=>showReading(m,false))
  assert.equal(visible()[0].left,88)
  assert.equal(visible()[0].rows[0].period,'weekly')
  const uid='monitor:grok'
  q.monitoring({uid,state:'connect'})
  await q.refresh('grok')
  assert.deepEqual(visible().map(m=>m.id),['grok'])
  q.monitoring({uid,state:'monitorPaused'})
  assert.deepEqual(visible().map(m=>m.id),['cursor'])
  t.mock.timers.enable({apis:['Date'],now:Date.now()+61000})
  assert.equal(visible().length,0)
})

test('read one legacy SuperGrok pool without sending unified or expired logins',async t=>{
  const paths=fixture(t)
  writeFileSync(join(paths.home,process.platform==='win32'?'grok.exe':'grok'),'',{mode:0o700})
  const file=join(paths.home,'.grok','auth.json')
  mkdirSync(dirname(file))
  const account={'https://auth.x.ai::fixture':{key:'synthetic',user_id:'private@example.org',expires_at:future}}
  const save=data=>writeFileSync(file,JSON.stringify(data))
  const read=request=>optionalUsage('grok',paths,request,()=>true,async()=>({stdout:'1.0.13'}))
  save(account)
  const result=await read(async(url,options)=>{
    assert.equal(url,'https://cli-chat-proxy.grok.com/v1/billing?format=credits')
    assert.equal(options.headers.Authorization,'Bearer synthetic')
    assert.equal(options.redirect,'error')
    return Response.json({subscription_tier:'SuperGrok',config:{creditUsagePercent:80,prepaidBalance:{val:'0'},
      currentPeriod:{type:'WEEKLY',end:future},productUsage:[{product:'GrokBuild',usagePercent:20}]}})
  })
  assert.equal(result.rows.length,1)
  assert.equal(result.left,20)
  assert.equal(result.extraUSD,0)
  assert.doesNotMatch(JSON.stringify(result),/private|synthetic/)
  save({...account,'cursor::session':{key:'other'}})
  assert.equal((await read(assert.fail)).error,'clientSignedOut')
  save({'https://accounts.x.ai/sign-in':{key:'expired',expires_at:'2020-01-01T00:00:00Z'}})
  assert.equal((await read(assert.fail)).error,'clientSignedOut')
})
