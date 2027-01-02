// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {mkdirSync,readdirSync,readFileSync,symlinkSync,writeFileSync} from 'node:fs'
import {monitors} from '../src/shared/connections.ts'
import {releaseFor} from '../src/main/tool-releases.ts'
import {installRelease,managedBin} from '../src/main/client-install.ts'
import {browserLogin,deviceNotice} from '../src/main/account-login.ts'
import {setupClient} from '../src/main/client-setup.ts'
import {launcher} from '../src/main/client-usage.ts'
import {cliFixture} from './cli-fixture.mjs'

function fixture(t){
  const {home,install}=cliFixture(t,'argus-onboarding-')
  const paths={home,appData:home,env:{HOME:home,PATH:home,GITHUB_TOKEN:'synthetic',META_API_KEY:'synthetic'}}
  const signal=AbortSignal.timeout(15000)
  const steps={check:assert.fail,install:assert.fail,login:assert.fail,progress:()=>{},current:()=>true,notice:assert.fail}
  return {home,install,paths,signal,steps}
}
const digest=data=>createHash('sha256').update(data).digest('hex')
test('only native releases with fixed URLs, members and checksums are offered',()=>{
  let count=0
  for(const platform of ['darwin','win32'])for(const arch of ['x64','arm64'])for(const {id} of monitors){
    const release=releaseFor(id,platform,arch)
    if(!release)continue
    count++
    assert.match(release.digest,/^(?:[a-f0-9]{64}){1,2}$/)
    assert.match(release.url,/^https:\/\/(?:registry\.npmjs\.org|cdn\.kimi\.ai|lookaside\.facebook\.com|storage\.googleapis\.com|x\.ai|prod\.download\.cli\.kiro\.dev|github\.com)\//)
    if(release.member)assert.doesNotMatch(release.member,/^\/|\.\.|\.cmd|\.sh|\.ps1/)
  }
  assert.equal(count,37)
  for(const id of ['constructor','__proto__','tokenhub','cursor','antigravity-credits','../../x'])assert.equal(releaseFor(id,'darwin','arm64'),undefined)
  assert.equal(releaseFor('grok','linux','arm64'),undefined)
})

test('stage verified bytes in a private path, clean up and never replace another tool',async t=>{
  const {paths,home,signal}=fixture(t)
  const release={...releaseFor('grok','darwin','arm64'),digest:digest('fixture')}
  const run=(payload,s=signal)=>installRelease(home,release,s,()=>{},async()=>new Response(payload))
  await assert.rejects(run('wrong'))
  assert.deepEqual(readdirSync(managedBin(home)),[])
  const controller=new AbortController()
  await assert.rejects(installRelease(home,release,controller.signal,()=>{},async()=>{
    controller.abort()
    return new Response('fixture')
  }))
  assert.deepEqual(readdirSync(managedBin(home)),[])
  await run('fixture')
  const file=launcher('grok',paths).file
  assert.equal(readFileSync(file,'utf8'),'fixture')
  writeFileSync(file,'other')
  await assert.rejects(run('fixture'))
  assert.equal(readFileSync(file,'utf8'),'other')
  assert.equal(readdirSync(managedBin(home)).length,1)
})

test('only extract the pinned member from a verified archive',async t=>{
  const {paths,home,signal}=fixture(t)
  mkdirSync(join(home,'package'))
  writeFileSync(join(home,'package','copilot'),'native fixture')
  writeFileSync(join(home,'package','postinstall'),'never run')
  const tar=process.platform==='win32'?join(process.env.SystemRoot,'System32','tar.exe'):'/usr/bin/tar'
  const data=execFileSync(tar,['-czf','-','package'],{cwd:home})
  const release={...releaseFor('copilot','darwin','arm64'),digest:digest(data)}
  await installRelease(home,release,signal,()=>{},async()=>new Response(data))
  assert.equal(readFileSync(launcher('copilot',paths).file,'utf8'),'native fixture')
  assert.equal(readdirSync(managedBin(home)).length,1)
})

test('reject redirected downloads and linked installation directories',async t=>{
  const {home,signal}=fixture(t)
  const release=releaseFor('aihubmix','darwin','x64')
  let calls=0
  await assert.rejects(installRelease(home,release,signal,()=>{},async()=>{
    calls++
    return Response.redirect('https://release-assets.githubusercontent.com.invalid/file')
  }))
  assert.equal(calls,1)
  if(process.platform==='win32')return
  const other=fixture(t)
  symlinkSync(home,join(other.home,'.arguslens'))
  await assert.rejects(installRelease(other.home,release,signal,()=>{},assert.fail))
})

test('a missing client needs an explicit install request and the requested region',async t=>{
  const {paths,steps,signal}=fixture(t)
  for(const input of [{id:'grok',install:true,url:'other'},{id:'tokenhub',install:true},{id:'kimi-code',install:true},
    {id:'grok',install:1},{id:'kimi-code',region:'eu',install:true}]){
    assert.equal(await setupClient(input,paths,signal,steps),'failed')
  }
  assert.equal(await setupClient({id:'grok',install:false},paths,signal,steps),'cliMissing')
  assert.equal(await setupClient({id:'grok',install:true},paths,signal,{...steps,current:()=>false}),'failed')
})

test('install once, check before login and recheck only after successful authorization',async t=>{
  const {paths,steps,signal,install}=fixture(t)
  let signedIn=false
  const actions=[]
  steps.install=async(_,r)=>{actions.push('install');install(r.name,'')}
  steps.check=async()=>{actions.push('check');return signedIn?'synced':'clientSignedOut'}
  steps.login=async()=>{actions.push('login');signedIn=true}
  const run=()=>setupClient({id:'grok',install:true},paths,signal,steps)
  if(!releaseFor('grok')){install('grok','');actions.push('install')}
  assert.equal(await run(),'synced')
  assert.equal(await run(),'synced')
  assert.deepEqual(actions,['install','check','login','check','check'])
  steps.login=assert.fail
  for(const result of ['serviceUnavailable','cliVersion','permissionDenied']){
    steps.check=async()=>result
    assert.equal(await run(),result)
  }
})

test('keep the current Muse login after an empty or unreadable response',async t=>{
  const {paths,steps,signal,install}=fixture(t)
  install('muse','')
  for(const result of ['museNoAllowance','museApiKey','museNoUsage','invalidReading']){
    steps.check=async()=>result
    assert.equal(await setupClient({id:'meta-muse',install:false},paths,signal,steps),result)
  }
})

test('cancelling sign-in prevents a subsequent refresh',async t=>{
  const {install,paths,steps}=fixture(t)
  install('muse','')
  let checks=0
  const controller=new AbortController()
  steps.check=async()=>{checks++;return 'clientSignedOut'}
  steps.login=async()=>controller.abort()
  assert.equal(await setupClient({id:'meta-muse',install:false},paths,controller.signal,steps),'cancelled')
  assert.equal(checks,1)
})

test('browser sign-in only runs advertised flags with fixed arguments and no inherited keys',async t=>{
  const {paths,signal,install}=fixture(t)
  paths.env.COPILOT_HOME=join(paths.home,'profile')
  paths.env.COPILOT_GITHUB_TOKEN='private'
  for(const [id,name,args] of [
    ['grok','grok',['login','--oauth']],['copilot','copilot',['login','--web-flow']],
    ['meta-muse','muse',['login']],['antigravity','agy',['login']],['kiro','kiro-cli',['login','--license','free']],
    ['ark-coding-plan','arkcli',['auth','login']],['kimi-code','kimi',['login','--region','global']]
  ]){
    const update=install(name,`
      const assert=require('node:assert/strict')
      assert.equal(process.env.META_API_KEY,undefined)
      assert.equal(process.env.GITHUB_TOKEN,undefined)
      assert.equal(process.env.COPILOT_GITHUB_TOKEN,undefined)
      assert.equal(process.env.COPILOT_HOME,${id==='copilot'?JSON.stringify(paths.env.COPILOT_HOME):'undefined'})
      const args=process.argv.slice(2)
      if(args.includes('--help'))console.log('Commands:\\n  login  Sign in\\n  auth  Authenticate\\n --oauth --region --license --web-flow')
      else assert.deepEqual(args,${JSON.stringify(args)})
    `)
    await browserLogin(id,paths,signal,assert.fail,id==='kimi-code'?'global':undefined)
    update("console.log('Commands: unknown')")
    await assert.rejects(browserLogin(id,paths,signal,assert.fail))
  }
})

test('distinguish a Muse keychain failure after device approval from an ordinary login failure',async t=>{
  const {paths,install,steps,signal}=fixture(t)
  delete steps.login
  let checks=0
  steps.check=async()=>{checks++;return 'clientSignedOut'}
  const update=install('muse','')
  for(const [failure,expected] of [
    ['keychain write failed (os status -1)','museKeychain'],
    ['Failed to save credential in the macOS Keychain','museKeychain'],
    ['login failed: the request expired','loginFailed']
  ]){
    update(`
      if(process.argv.includes('--help'))console.log('Commands:\\n  login  Sign in')
      else{console.error(${JSON.stringify(failure+' private')});process.exitCode=1}
    `)
    assert.equal(await setupClient({id:'meta-muse',install:false},paths,signal,steps),expected)
  }
  assert.equal(checks,3)
})

test('device confirmation accepts only labeled user codes and the selected provider site',()=>{
  const label='Confirm this code matches:\n  ABCD-1234\n'
  assert.deepEqual(deviceNotice('meta-muse',undefined,'https://auth.meta.com/device\n'+label),
    {code:'ABCD-1234',page:'https://auth.meta.com/device'})
  assert.equal(deviceNotice('meta-muse',undefined,'access_token: ABCD-1234'),undefined)
  for(const url of ['https://auth.meta.com.invalid/','https://evil@auth.meta.com/','https://auth.meta.com/?access_token=private','https://auth.kimi.com/']){
    assert.equal(deviceNotice('meta-muse',undefined,label+url).page,undefined)
  }
  assert.equal(deviceNotice('kimi-code','global',label+'https://auth.kimi.com/').page,undefined)
})
