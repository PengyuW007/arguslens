// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {userFiles} from '../src/main/storage.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {harnessBalance} from '../src/main/harness.ts'
import {meter} from '../src/main/adapters.ts'
import {project} from '../src/shared/desktop.ts'

const wallet={normal_wallets:[{currency:'CNY',balance:'0.1'},{currency:'USD',balance:'0E-16'}],
  bonus_wallets:[{currency:'CNY',balance:'.2'}]}
const response=data=>Response.json({code:0,data:{biz_code:0,biz_data:data}})
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'argus-harness-'))
  t.after(()=>rmSync(root,{force:true,recursive:true}))
  const store=join(root,'.credentials.yaml')
  function login(token='mock-login',issuer='https://platform.deepseek.com'){
    writeFileSync(store,`version: 1
records:
  deepseek-account-platform/default:
    kind: grant
    payload: { version: 1, issuer: ${issuer}, token: ${token} }
  deepseek-account-platform/device:
    kind: grant
    payload: { token: unrelated }
`)
  }
  return {root,store,login}
}

test('detect Desktop sign-in and logout without storing the session or involving routing',async t=>{
  const {root,store,login}=fixture(t)
  const calls=[]
  const request=async(url,options)=>{
    calls.push([url,options])
    return response(url.endsWith('/current')?{mobile_number:'+1234567890',email:'test@example.org'}:wallet)
  }
  const quotas=createQuotas(userFiles(root),{},request,{harnessRoot:root,codex:async()=>({rateLimits:{}})})
  const reading=()=>quotas.status().meters.find(m=>m.id==='harness')
  await quotas.sync()
  assert.equal(reading().error,'harnessSignedOut')
  login()
  await quotas.syncRouting()
  assert.equal(calls.length,0)
  await quotas.sync('timer')
  assert.equal(reading().identity,'•••• 7890')
  assert.deepEqual(reading().rows,[{currency:'CNY',value:'0.3',paid:'0.1',bonus:'0.2'},
    {currency:'USD',value:'0',paid:'0',bonus:'0'}])
  assert.deepEqual(calls.map(c=>c[0]),['https://platform.deepseek.com/api/v0/users/get_user_summary',
    'https://platform.deepseek.com/auth-api/v0/users/current'])
  for(const [,options] of calls){
    assert.equal(options.method,'GET')
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.headers['x-dsh-auth-token'],'mock-login')
    assert.ok(options.signal instanceof AbortSignal)
  }
  assert.doesNotMatch(JSON.stringify(quotas.status()),/mock-login|123456|example.org|unrelated/)
  assert.equal(await quotas.save({id:'harness',key:'mock-key'}),'failed')
  assert.equal(readdirSync(root).some(name=>name.startsWith('harness.')),false)
  rmSync(store)
  assert.equal(await quotas.refresh('harness'),'harnessSignedOut')
  assert.equal(reading().error,'harnessSignedOut')
  assert.equal(reading().rows,undefined)
})

test('reject foreign issuers, malformed credentials, expired grants and mid-request switches',async t=>{
  const {root,store,login}=fixture(t)
  let calls=0
  const check=()=>harnessBalance(root,async()=>{calls++;return response(wallet)})
  login('mock-login','https://example.org')
  assert.equal((await check()).error,'harnessUnavailable')
  writeFileSync(store,'records: [')
  assert.equal((await check()).error,'harnessUnavailable')
  assert.equal(calls,0)
  login()
  for(const invalid of [()=>new Response('',{status:401}),()=>Response.json({code:40003})]){
    assert.equal((await harnessBalance(root,async url=>url.endsWith('/current')?invalid():response(wallet))).error,'harnessSignedOut')
  }
  const result=await harnessBalance(root,async()=>{login('changed-login');return response(wallet)})
  assert.equal(result.error,'harnessSignedOut')
  assert.equal(result.rows,undefined)
})

test('keep wallets separate from profile failures and reject invalid readings',async t=>{
  const {root,login}=fixture(t)
  login()
  const result=await harnessBalance(root,async url=>url.endsWith('/current')?new Response('',{status:503}):response(wallet))
  assert.equal(result.rows[0].value,'0.3')
  assert.equal(result.identity,undefined)
  assert.equal(result.profileUnavailable,true)
  const zero={normal_wallets:[{currency:'USD',balance:'0'}],bonus_wallets:[{currency:'USD',balance:'0'}]}
  const partial=await harnessBalance(root,async url=>url.endsWith('/current')?new Response('Denied',{status:403}):response(zero))
  assert.equal(partial.profileUnavailable,true)
  assert.equal(partial.profileBlock,undefined)
  assert.equal(partial.identity,undefined)
  assert.deepEqual(partial.rows,[{currency:'USD',value:'0',paid:'0',bonus:'0'}])
  for(const value of ['1e9999999','NaN','',null,1]){
    assert.throws(()=>meter('harness',{normal_wallets:[],bonus_wallets:[{currency:'USD',balance:value}]}))
  }
  assert.equal((await harnessBalance(root,async()=>response({normal_wallets:[],bonus_wallets:[]}))).error,'invalidReading')
  assert.equal((await harnessBalance(root,async()=>{throw Error('mock-login')})).error,'harnessUnavailable')
})

const blocked=()=>new Response('synthetic-private-denial',{status:403,
  headers:{'x-cache':'Error from cloudfront','content-type':'text/html; charset=utf-8'}})
const challenge=()=>new Response('',{status:202,headers:{'x-amz-waf-action':'challenge'}})
const contact=()=>response({email:'synthetic-person@example.org'})
const minute=60000

test('retry only the blocked profile less often while reading every wallet, including zero',async t=>{
  const {root,login}=fixture(t)
  login()
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const client={version:'1.2.3',language:'zh'}
  const profiles=[blocked,challenge,contact]
  let wallets=0
  const request=async(url,options)=>{
    const headers=new Headers(options.headers)
    assert.equal(options.method,'GET')
    assert.equal(options.cache,'no-store')
    assert.equal(headers.get('user-agent'),'ArgusLens/1.2.3')
    assert.equal(headers.get('x-client-version'),'1.2.3')
    assert.equal(headers.get('x-client-locale'),client.language==='zh'?'zh_CN':'en_US')
    assert.equal(headers.get('x-client-bundle-id'),'')
    assert.equal(headers.get('x-client-timezone-offset'),String(-new Date().getTimezoneOffset()*60))
    assert.match(headers.get('x-client-platform'),/^desktop-(win|mac|linux)$/)
    assert.equal(headers.has('cookie'),false)
    if(url.endsWith('/current'))return profiles.shift()()
    return response({normal_wallets:[{currency:'USD',balance:String(wallets++)}],bonus_wallets:[]})
  }
  const q=createQuotas(userFiles(root),{},request,{harnessRoot:root,harnessClient:()=>client,codex:assert.fail})
  const reading=()=>q.status().meters.find(m=>m.id==='harness')
  assert.equal(await q.refresh('harness'),'synced')
  assert.equal(reading().rows[0].value,'0')
  assert.equal(reading().profileBlock,'blocked')
  assert.equal(reading().previousContact,undefined)
  assert.doesNotMatch(JSON.stringify(q.status()),/mock-login|synthetic-private-denial|fingerprint/)
  client.language='en'
  t.mock.timers.tick(minute)
  await q.sync('timer','harness')
  assert.equal(reading().rows[0].value,'1')
  assert.equal(reading().profileBlock,'blocked')
  assert.equal(profiles.length,2)
  assert.equal(await q.refresh('harness'),'synced')
  assert.equal(reading().profileBlock,'challenge')
  t.mock.timers.tick(15*minute-1)
  await q.sync('timer','harness')
  assert.equal(reading().profileBlock,'challenge')
  assert.equal(profiles.length,1)
  t.mock.timers.tick(1)
  await q.sync('timer','harness')
  assert.equal(reading().rows[0].value,'4')
  assert.equal(reading().identity,'s•••@example.org')
  assert.equal(reading().profileBlock,undefined)
  assert.equal(reading().profileUnavailable,false)
  assert.doesNotMatch(JSON.stringify(q.status()),/mock-login|synthetic-person|fingerprint/)
  assert.deepEqual(readdirSync(root),['.credentials.yaml'])
})

test('keep a dated, masked contact for one hour only for the same active grant',async t=>{
  const {root,login,store}=fixture(t)
  const at=Date.now()
  t.mock.timers.enable({apis:['Date'],now:at})
  login()
  let profile=contact
  let balance=()=>response(wallet)
  const request=async url=>url.endsWith('/current')?profile():balance()
  const q=createQuotas(userFiles(root),{},request,{harnessRoot:root,codex:assert.fail})
  const reading=()=>q.status().meters.find(m=>m.id==='harness')
  await q.refresh('harness')
  profile=blocked
  t.mock.timers.tick(minute)
  await q.refresh('harness')
  assert.equal(reading().identity,undefined)
  assert.deepEqual(reading().previousContact,{value:'s•••@example.org',at})
  assert.doesNotMatch(JSON.stringify(project([reading()],[],1)),/contact|example.org|blocked|fingerprint/i)
  balance=()=>{throw Error('mock-login')}
  assert.equal(await q.refresh('harness'),'harnessUnavailable')
  assert.equal(reading().rows,undefined)
  balance=()=>response(wallet)
  // A request started just inside the hour must not return an expired contact.
  t.mock.timers.tick(59*minute-1)
  profile=()=>{t.mock.timers.tick(1);return blocked()}
  await q.sync('timer','harness')
  assert.equal(reading().previousContact,undefined)
  for(const change of ['switch','pause','logout','expired wallet','expired profile']){
    profile=contact
    await q.refresh('harness')
    assert.equal(reading().identity,'s•••@example.org')
    profile=blocked
    await q.refresh('harness')
    assert.ok(reading().previousContact)
    if(change==='switch')login('different-login')
    if(change==='pause'){
      for(const state of ['monitorPaused','restore'])q.monitoring({uid:'monitor:harness',state})
    }
    if(change==='logout'){
      rmSync(store)
      assert.equal(await q.refresh('harness'),'harnessSignedOut')
      login('different-login')
    }
    if(change.startsWith('expired')){
      if(change==='expired wallet')balance=()=>new Response('',{status:401})
      else profile=()=>Response.json({code:40003})
      assert.equal(await q.refresh('harness'),'harnessSignedOut')
      assert.equal(reading().rows,undefined)
      balance=()=>response(wallet)
    }
    profile=challenge
    await q.sync('timer','harness')
    assert.equal(reading().profileBlock,'challenge',change)
    assert.equal(reading().previousContact,undefined,change)
    assert.equal(reading().identity,undefined,change)
  }
})
