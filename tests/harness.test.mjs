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
  await quotas.refresh('harness')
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
  for(const value of ['1e9999999','NaN','',null,1]){
    assert.throws(()=>meter('harness',{normal_wallets:[],bonus_wallets:[{currency:'USD',balance:value}]}))
  }
  assert.equal((await harnessBalance(root,async()=>response({normal_wallets:[],bonus_wallets:[]}))).error,'invalidReading')
  assert.equal((await harnessBalance(root,async()=>{throw Error('mock-login')})).error,'harnessUnavailable')
})
