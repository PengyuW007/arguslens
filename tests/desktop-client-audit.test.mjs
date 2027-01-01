// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {meter} from '../src/main/adapters.ts'
import {optionalUsage} from '../src/main/optional-clients.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {showReading} from '../src/renderer/quota-view.ts'

const past='2020-01-01T00:00:00Z',future='2099-01-01T00:00:00Z'
function fixture(t){
  const home=mkdtempSync(join(tmpdir(),'argus-client-audit-'))
  const dbs=[]
  t.after(()=>{
    for(const db of dbs)db.close()
    rmSync(home,{recursive:true,force:true})
  })
  function database(path,sql){
    const file=join(home,path)
    mkdirSync(dirname(file),{recursive:true})
    const db=new DatabaseSync(file)
    dbs.push(db)
    db.exec(sql)
    return db
  }
  return {paths:{home,appData:home,env:{LOCALAPPDATA:home}},database}
}

function mockCLI(t,name){
  const {paths}=fixture(t)
  const file=join(paths.home,'.local','bin',name+(process.platform==='win32'?'.exe':''))
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,'',{mode:0o700})
  paths.env.MUSE_PROFILE='private-profile'
  paths.env.AIHUBMIX_TOKEN='private-token'
  const calls=[]
  function command(output,version){
    return async(path,args,options)=>{
      assert.equal(path,file)
      assert.equal(options.env.MUSE_PROFILE,undefined)
      assert.equal(options.env.AIHUBMIX_TOKEN,undefined)
      calls.push(args)
      return {stdout:args[0]==='--version'?version:args[0]==='--help'?'Commands:\n  usage  Print usage':JSON.stringify(output)}
    }
  }
  return {paths,calls,command}
}

test('read Muse subscription windows only on supported versions and expire the original snapshot',async t=>{
  const {paths,calls,command}=mockCLI(t,'muse')
  const now=Date.now()
  t.mock.timers.enable({apis:['Date'],now})
  const id='meta-muse'
  const allowance={tier:'Muse Code High Usage',source:'private-source',asOfMs:now-59000,
    window:{usedPercent:100,resetsAtMs:now+900000},weekly:{usedPercent:20,resetsAtMs:now+3600000}}
  const output={schemaVersion:1,allowance,hint:'private-hint',account:'private-account'}
  const run=command(output,'Muse Code 1.4.20-R8619.1')
  const quotas=createQuotas(userFiles(paths.home),{},assert.fail,{clients:paths,codex:assert.fail,
    optional:(name,client,request,current)=>optionalUsage(name,client,request,current,run)})
  const read=()=>quotas.status().meters.find(m=>m.id===id)
  await quotas.refresh(id)
  assert.deepEqual(calls,[])
  quotas.monitoring({uid:'monitor:'+id,state:'connect'})
  await quotas.refresh(id)
  assert.deepEqual(calls,[['--version'],['--help'],['usage','--json']])
  assert.equal(read().at,allowance.asOfMs)
  assert.equal(read().left,0)
  assert.deepEqual(read().rows.map(row=>row.value),[0,80])
  assert.equal(read().rows[1].reset,now+3600000)
  assert.equal(read().planName,allowance.tier)
  assert.doesNotMatch(JSON.stringify(read()),/private-/)
  t.mock.timers.tick(1000)
  assert.equal(showReading(read(),true),false)
  await quotas.refresh(id)
  assert.equal(read().error,'clientStale')
  assert.equal(read().previousAt,allowance.asOfMs)
  assert.equal(read().rows,undefined)
  assert.doesNotMatch(JSON.stringify(read()),/private-/)
  for(const old of ['1.4.19','1.4.20-R8619.0']){
    calls.length=0
    const result=await optionalUsage(id,paths,assert.fail,()=>true,command(output,old))
    assert.equal(result.error,'cliVersion')
    assert.deepEqual(calls,[['--version']])
  }
})

test('retain the smallest AIHubMix wallet unit and reject missing balances without returning CLI fields',async t=>{
  const {paths,calls,command}=mockCLI(t,'aihubmix')
  const read=quota=>optionalUsage('aihubmix',paths,assert.fail,()=>true,command({
    success:true,data:{username:'private-username',quota,used_quota:15000,token:'private-token'}
  }))
  const result=await read(1)
  assert.deepEqual(calls,[['me','--json','--base-url','https://aihubmix.com']])
  assert.equal(result.rows[0].value,0.000002)
  assert.equal(result.left,true)
  assert.doesNotMatch(JSON.stringify(result),/private-|used_quota/)
  assert.equal((await read(0)).left,false)
  for(const value of [null,undefined,0.5]){
    assert.deepEqual(await read(value),{left:null,error:'invalidReading'})
  }
})

test('keep an explicit zero from Antigravity credits and hide unsupported or missing balances',async t=>{
  const {paths,calls,command}=mockCLI(t,'agy')
  const read=remaining_credits=>optionalUsage('antigravity-credits',paths,assert.fail,()=>true,command({
    status:'SUCCESS',num_turns:0,command:{name:'credits',data:{remaining_credits,upgrade_uri:'private-link'}},
    response:'private-response'
  },'1.5.29'))
  const result=await read(0)
  assert.deepEqual(calls[1].slice(-4),['-p','/credits','--output-format','json'])
  assert.deepEqual(result.rows,[{value:0,unit:'credits'}])
  assert.doesNotMatch(JSON.stringify(result),/private-/)
  for(const value of [null,undefined])assert.deepEqual(await read(value),{left:null,error:'clientNoAllowance'})
  assert.deepEqual(await read('disabled'),{left:null,error:'invalidReading'})
})

test('detect native installers without a refreshed PATH and reject old CLI versions',async t=>{
  const {paths}=fixture(t)
  const windows=process.platform==='win32'
  const grok=join(paths.home,'.grok','bin',windows?'grok.exe':'grok')
  const agy=join(paths.home,windows?'agy/bin/agy.exe':'.local/bin/agy')
  for(const file of [grok,agy]){
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,'',{mode:0o700})
  }
  const data={status:'ok',period:'weekly',usedPercent:100,resetsAt:future}
  const run=async(file,args)=>{
    assert.equal(file,grok)
    return {stdout:args[0]==='--version'?'Grok Build 2.0.25':JSON.stringify(data)}
  }
  assert.equal((await optionalUsage('grok',paths,assert.fail,()=>true,run)).left,0)
  let calls=0
  const old=await optionalUsage('antigravity-credits',paths,assert.fail,()=>true,async(file,args)=>{
    calls++
    assert.equal(file,agy)
    assert.deepEqual(args,['--version'])
    return {stdout:'Antigravity CLI 1.5.21'}
  })
  assert.equal(calls,1)
  assert.equal(old.error,'cliVersion')
})

test('keep measured Antigravity percentages alongside count-only windows and reject API key Ark sessions',()=>{
  const buckets=[{window:'weekly',remaining_amount:20},{window:'5h',remaining_fraction:0}]
  const reply={status:'SUCCESS',num_turns:0,command:{name:'usage',data:{groups:[{name:'Gemini',buckets}]}}}
  assert.equal(meter('antigravity',reply).left,0)
  assert.throws(()=>meter('antigravity',{...reply,error:'unavailable'}))
  const items=[{product:'coding-plan',edition:'personal',subscribed:true,periods:[{label:'session',percent:100}]}]
  assert.equal(meter('ark-coding-plan',{items,viewer:{auth_method:'sso',tenant:'volc'}}).left,0)
  for(const viewer of [{auth_method:'apikey'},{auth_method:'aksk'},{tenant:'other'}]){
    assert.throws(()=>meter('ark-coding-plan',{items,viewer}))
  }
})

test('use only one current Kiro grant and ignore unrelated social profiles after switching to OIDC',async t=>{
  const {paths,database}=fixture(t)
  const cli=database((process.platform==='linux'?'.local/share/':'')+'kiro-cli/data.sqlite3',
    'CREATE TABLE auth_kv(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE state(key TEXT,value TEXT)')
  const profile={profile_name:'Social_Default_Profile',arn:'arn:aws:codewhisperer:eu-west-1:123:profile/ABC'}
  cli.prepare("INSERT INTO state VALUES('api.codewhisperer.profile',?)").run(JSON.stringify(profile))
  const login=(method,expires_at)=>cli.prepare('REPLACE INTO auth_kv VALUES(?,?)')
    .run('kirocli:'+method+':token',JSON.stringify({access_token:'fixture-'+method,expires_at,region:'us-east-1'}))
  login('odic',future)
  login('social',past)
  const read=request=>optionalUsage('kiro',paths,request,()=>true)
  const usage={usageBreakdownList:[{resourceType:'CREDIT',currentUsageWithPrecision:8,usageLimitWithPrecision:8}]}
  assert.equal((await read(async(url,options)=>{
    assert.equal(new URL(url).hostname,'codewhisperer.us-east-1.amazonaws.com')
    assert.equal(JSON.parse(options.body).profileArn,'')
    return Response.json(usage)
  })).left,0)
  login('social',future)
  assert.equal((await read(assert.fail)).error,'clientSignedOut')
  login('odic',past)
  assert.equal((await read(async(url,options)=>{
    assert.equal(new URL(url).hostname,'codewhisperer.eu-west-1.amazonaws.com')
    assert.equal(JSON.parse(options.body).profileArn,profile.arn)
    return Response.json(usage)
  })).left,0)
})

test('an empty Devin database cannot shadow Windsurf and a concurrent editor switch invalidates the reading',async t=>{
  const {paths,database}=fixture(t)
  const editor=name=>database(name+'/User/globalStorage/state.vscdb','CREATE TABLE ItemTable(key TEXT,value TEXT)')
  const devin=editor('Devin'),windsurf=editor('Windsurf')
  const login=(db,apiKey)=>db.prepare("INSERT INTO ItemTable VALUES('windsurfAuthStatus',?)").run(JSON.stringify({apiKey}))
  login(windsurf,'sk-ws-synthetic-login')
  const usage={userStatus:{planInfo:{hideDailyQuota:true},planStatus:{
    dailyQuotaRemainingPercent:10,weeklyQuotaRemainingPercent:40,overageBalanceMicros:0
  }}}
  const read=request=>optionalUsage('windsurf',paths,request,()=>true)
  const result=await read(async()=>Response.json(usage))
  assert.equal(result.left,40)
  assert.equal(result.extraUSD,0)
  assert.equal((await read(async()=>{
    login(devin,'devin-session-token$synthetic-login')
    return Response.json(usage)
  })).error,'clientSignedOut')
})
