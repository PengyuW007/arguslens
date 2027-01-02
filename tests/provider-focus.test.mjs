// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {cliFixture} from './cli-fixture.mjs'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'

const ok={left:37,rows:[{value:37,period:'weekly'}]}
const codex=async()=>({rateLimits:{primary:{usedPercent:10,windowDurationMins:300}}})
function fixture(t){
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const {home,install}=cliFixture(t,'argus-focus-')
  const clients={home,appData:home,env:{PATH:home,CLAUDE_CONFIG_DIR:home}}
  const files=userFiles(home)
  return {home,clients,files,install,advance:()=>t.mock.timers.tick(3000)}
}
const monitor=(q,id,state='connect')=>assert.equal(q.monitoring({uid:'monitor:'+id,state}),'monitorUpdated')
const read=(q,id)=>q.status().meters.find(m=>m.id===id)

test('focus joins startup and retries only enabled clients awaiting setup',async t=>{
  const {clients,files,advance}=fixture(t)
  const setup={
    grok:'cliMissing','meta-muse':'museNoAllowance',antigravity:'cliVersion','ark-coding-plan':'clientNoAllowance',
    kiro:'clientSignedOut',windsurf:'clientSignedOut',tokenhub:'tccliProfile','tokenhub-hunyuan':'tccliProfile',aihubmix:'clientSignedOut'
  }
  const calls=[]
  const record=id=>{calls.push(id);return {left:null,error:setup[id]??'clientSignedOut'}}
  const q=createQuotas(files,{decryptString:()=>record('key')},async()=>record('request'),{
    clients,optional:async id=>record(id),codex:async()=>{record('codex');return codex()},
    cursor:()=>record('cursor'),sessions:{bailian:{read:()=>record('bailian')}}
  })
  const optional=[...Object.keys(setup),'antigravity-credits']
  for(const id of optional)monitor(q,id)
  await Promise.all([q.sync('startup'),q.resumeClients()])
  await q.resumeClients()
  assert.deepEqual(calls.sort(),[...optional,'cursor','bailian','codex'].sort())
  calls.length=0
  files.put('go.key','synthetic')
  files.put('openai-api.key','synthetic')
  advance()
  await Promise.all([q.resumeClients(),q.resumeClients()])
  await q.resumeClients()
  assert.deepEqual(calls.sort(),Object.keys(setup).sort())
  calls.length=0
  monitor(q,'grok','monitorPaused')
  monitor(q,'kiro','monitorIgnored')
  monitor(q,'windsurf','disconnect')
  advance()
  await q.resumeClients()
  assert.deepEqual(calls.sort(),Object.keys(setup).filter(id=>!['grok','kiro','windsurf'].includes(id)).sort())
})

test('focus picks up local sign-ins and fresh Claude limits without repeating successful reads',async t=>{
  const {home,install,clients,files,advance}=fixture(t)
  const calls=[]
  const q=createQuotas(files,{},async url=>{
    calls.push(url)
    if(url.includes('kimi.com'))return Response.json({usages:{limit_5h:{used_ratio:0.25}}})
    const wallet={normal_wallets:[{currency:'USD',balance:'3'}],bonus_wallets:[]}
    return Response.json({code:0,data:{biz_code:0,biz_data:url.endsWith('/current')?{email:'test@example.org'}:wallet}})
  },{clients,harnessRoot:home,codex:async(...args)=>{calls.push('codex:'+args[3]);return codex()}})
  await q.sync('startup')
  assert.equal(read(q,'harness').error,'harnessSignedOut')
  assert.equal(read(q,'claude-code'),undefined)
  calls.length=0
  files.put('codex.meter',{error:'codexSignedOut',at:Date.now()})
  install('claude','console.log(JSON.stringify({loggedIn:true}))')
  install('copilot',`
    let buffer=''
    process.stdin.on('data',chunk=>{
      buffer+=chunk
      const [header,message]=buffer.split('\\r\\n\\r\\n')
      if(!message||message.length<Number(header.split(':')[1]))return
      const {id,method}=JSON.parse(message)
      buffer=''
      const result=method==='auth.getStatus'?{isAuthenticated:false}:{}
      const body=JSON.stringify({id,jsonrpc:'2.0',result})
      process.stdout.write('Content-Length: '+body.length+'\\r\\n\\r\\n'+body)
    })
  `)
  mkdirSync(join(home,'.kimi-code/credentials'),{recursive:true})
  files.put('.kimi-code/credentials/kimi-code.json',{access_token:'synthetic'})
  writeFileSync(join(home,'.credentials.yaml'),`version: 1
records:
  deepseek-account-platform/default:
    kind: grant
    payload: { version: 1, issuer: https://platform.deepseek.com, token: synthetic }
`)
  advance()
  await q.resumeClients()
  assert.equal(read(q,'codex').left,90)
  assert.equal(read(q,'harness').rows[0].value,'3')
  assert.equal(read(q,'kimi-code').left,75)
  assert.equal(read(q,'copilot').error,'clientSignedOut')
  assert.equal(read(q,'claude-code').notice,'statusLineWaiting')
  assert.equal(calls.length,4)
  assert.ok(calls.includes('codex:false'))
  files.put('arguslens-limits.json',{at:Date.now(),limits:{five_hour:{used_percentage:24}}})
  advance()
  await q.resumeClients()
  assert.equal(read(q,'claude-code').left,76)
  assert.equal(calls.length,4)
})

test('recheck Muse key mode on focus and wait for a manual or scheduled poll after missing usage',async t=>{
  const {clients,files,advance}=fixture(t)
  const id='meta-muse'
  const responses=[{left:null,error:'museApiKey'},{left:null,error:'museNoUsage'},ok]
  const q=createQuotas(files,{},assert.fail,{clients,codex,optional:async()=>responses.shift()})
  monitor(q,id)
  await q.sync('startup')
  assert.equal(read(q,id).error,'museApiKey')
  advance()
  await q.resumeClients()
  assert.equal(read(q,id).error,'museNoUsage')
  advance()
  await q.resumeClients()
  assert.equal(responses.length,1)
  assert.equal(await q.refresh(id),'synced')
  assert.equal(read(q,id).left,37)
})

test('focus leaves valid results and service failures alone and cannot consume a scheduled poll',async t=>{
  const {clients,files,advance}=fixture(t)
  const pending=Promise.withResolvers()
  const calls=[]
  const q=createQuotas(files,{},assert.fail,{clients,codex,optional:async id=>{
    calls.push(id)
    if(id==='grok')return pending.promise
    if(id==='meta-muse')return ok
    return {left:null,error:id==='kiro'?'clientUnavailable':'tooManyChecks'}
  }})
  const ids=['kiro','meta-muse','aihubmix']
  for(const id of ids)monitor(q,id)
  await q.sync('startup')
  monitor(q,'grok')
  calls.length=0
  advance()
  const focus=q.resumeClients()
  const timer=q.sync('timer')
  const manual=q.refresh('meta-muse')
  assert.deepEqual(calls,['grok'])
  pending.resolve(ok)
  await Promise.all([focus,timer])
  assert.equal(await manual,'synced')
  assert.deepEqual(calls.sort(),['grok','grok',...ids,'meta-muse'].sort())
})

test('focus waits for a pending manual read and drops results after a pause or exit',async t=>{
  const {clients,files,advance}=fixture(t)
  const manual=Promise.withResolvers(),focus=Promise.withResolvers()
  const calls=[]
  const q=createQuotas(files,{},assert.fail,{clients,codex,optional:async id=>{
    calls.push(id)
    return id==='grok'?manual.promise:focus.promise
  }})
  monitor(q,'grok')
  monitor(q,'meta-muse')
  const refresh=q.refresh('grok')
  const resume=q.resumeClients()
  assert.deepEqual(calls,['grok'])
  manual.resolve(ok)
  assert.equal(await refresh,'synced')
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(calls,['grok','meta-muse'])
  monitor(q,'meta-muse','monitorPaused')
  monitor(q,'meta-muse','restore')
  focus.resolve(ok)
  await resume
  assert.equal(read(q,'meta-muse'),undefined)
  q.stop()
  advance()
  await q.resumeClients()
  assert.deepEqual(calls,['grok','meta-muse'])
})
