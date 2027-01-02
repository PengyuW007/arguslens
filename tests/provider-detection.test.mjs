// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {clientInstallations,optionalUsage} from '../src/main/optional-clients.ts'
import {launcher} from '../src/main/client-usage.ts'
import {adapters,meter} from '../src/main/adapters.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {canListClient,clientListings,directory,matchesProvider,monitors} from '../src/shared/connections.ts'
import {accountState,connectionMethod,pendingClients} from '../src/renderer/quota-view.ts'
import {translate} from '../src/shared/i18n.ts'

function fixture(t){
  const home=mkdtempSync(join(tmpdir(),'argus-detection-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const paths={home,appData:home,env:{APPDATA:home,LOCALAPPDATA:home,PATH:''}}
  function file(relative,text='fixture'){
    const path=join(home,relative)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,text,{mode:0o700})
    return path
  }
  return {paths,file}
}

test('report GUI installation independently and refuse to use the GUI as a CLI',t=>{
  const {paths,file}=fixture(t)
  file('Applications/Muse.app/Contents/Info.plist')
  file('Applications/Grok Bot.app/Contents/Info.plist')
  assert.deepEqual(clientInstallations(paths,'darwin').grok,{app:true,cli:false,release:'2.0.31'})
  const desktop=file('Applications/Muse.app/Contents/MacOS/muse')
  paths.env.PATH=dirname(desktop)
  assert.equal(clientInstallations(paths,'darwin')['muse-app'].app,true)
  assert.equal(clientInstallations(paths,'darwin')['muse-app'].cli,undefined)
  assert.deepEqual(clientInstallations(paths,'darwin')['meta-muse'],{app:undefined,cli:false,release:'1.5.5-R11585.1'})
  if(process.platform!=='win32'){
    mkdirSync(join(paths.home,'.local/bin'),{recursive:true})
    symlinkSync(desktop,join(paths.home,'.local/bin/muse'))
    assert.equal(launcher('muse',paths,'darwin'),undefined)
  }
  paths.env.MUSE_INSTALL_DIR=join(paths.home,'Custom Tools')
  assert.equal(launcher('muse',paths,'darwin')?.file,undefined)
  const binary=file('Custom Tools/muse')
  assert.equal(launcher('muse',paths,'darwin').file,binary)
  assert.deepEqual(clientInstallations(paths,'darwin')['meta-muse'],{app:undefined,cli:true,release:'1.5.5-R11585.1'})
  assert.doesNotMatch(JSON.stringify(clientInstallations(paths,'darwin')),/Custom Tools|Applications/)
  delete paths.env.MUSE_INSTALL_DIR
  paths.systemBins=[dirname(binary)]
  assert.equal(launcher('muse',paths,'darwin').file,binary)
})

test('group shared launchers without merging account states, search results or exclusions',t=>{
  const {paths,file}=fixture(t)
  for(const tool of ['agy','tccli'])file('.local/bin/'+tool+(process.platform==='win32'?'.exe':''))
  const detected=clientInstallations(paths)
  const installed=Object.fromEntries(['antigravity','antigravity-credits','tokenhub','tokenhub-hunyuan'].map(id=>[id,detected[id]]))
  const dashboard={meters:[{id:'tokenhub',error:'tccliProfile'}],excluded:{}}
  const pending=(search='',displayed=[])=>pendingClients(installed,dashboard,displayed,search)
  assert.deepEqual(pending().map(g=>[g.tool,g.cli,g.options.map(m=>[m.id,m.label])]),[
    ['tccli',true,[['tokenhub','needsAttention'],['tokenhub-hunyuan','connect']]],
    ['agy',true,[['antigravity','connect'],['antigravity-credits','connect']]]
  ])
  assert.deepEqual(pending('hunyuan').flatMap(g=>g.options.map(m=>m.id)),['tokenhub-hunyuan'])
  dashboard.excluded['monitor:tokenhub']='monitorIgnored'
  dashboard.excluded['monitor:antigravity-credits']='monitorPaused'
  assert.deepEqual(pending('',[{id:'antigravity'}]).flatMap(g=>g.options.map(m=>m.id)),['tokenhub-hunyuan'])
})

test('keep only unresolved local evidence in the pending client list',()=>{
  const installed={cursor:{app:true},grok:{app:true,cli:true},codex:{cli:true},
    'meta-muse':{app:true,cli:true},kiro:{release:'3.14.0'},copilot:{cli:false}}
  const dashboard={meters:[{id:'cursor',notice:'sharedPool'},{id:'meta-muse',error:'museNoAllowance'},
    {id:'kimi-code',error:'clientSignedOut'}]}
  const displayed=[{id:'grok'},{id:'codex'}]
  const groups=pendingClients(installed,dashboard,displayed,'')
  assert.deepEqual(groups.map(g=>[g.app,g.cli,g.options[0].id,g.options[0].label]),[[true,true,'meta-muse','noPlanReading']])
  assert.deepEqual(pendingClients({},dashboard,displayed,''),[])
  assert.deepEqual(pendingClients(installed,dashboard,displayed,'grok'),[])
  assert.equal(pendingClients(installed,dashboard,[],'chatgpt')[0].options[0].id,'codex')
})

test('show completed Muse checks separately from setup and sign-in',()=>{
  const id='meta-muse'
  const monitor=monitors.find(m=>m.id===id)
  for(const [error,label] of [['museNoAllowance','noPlanReading'],['museApiKey','apiKey'],['museNoUsage','noReadings']]){
    const meter={id,error,left:null,at:Date.now()}
    assert.equal(accountState(monitor,false,meter,true),label)
    const preview=cli=>pendingClients({[id]:{app:true,cli}},{meters:[meter]},[],'muse')[0].options[0]
    assert.equal(preview(true).label,label)
    assert.equal(preview(true).responded,true)
    assert.equal(preview(false).label,'needsCli')
    assert.equal(preview(false).responded,false)
    assert.equal(canListClient(id,meter,true),error==='museNoAllowance')
  }
})

test('resolve Windows installer layouts without launching shims or trusting marker paths',t=>{
  const {paths,file}=fixture(t)
  const marker='Programs/muse/.muse-version'
  const native=file('Programs/muse/muse-bin-1.4.20-R8619.1.exe')
  file('Programs/muse/muse.cmd')
  file('Programs/muse/.muse-launcher.ps1')
  file('Programs/muse/muse.exe')
  file('other/muse.exe')
  const find=name=>launcher(name,paths,'win32')
  for(const invalid of ['../other/muse','1.4.20-R8619.1.exe','1.4.20-R8619.1\nother','1.4.21-R8620.1']){
    file(marker,invalid)
    assert.equal(find('muse'),undefined)
  }
  file(marker,'1.4.20-R8619.1\r\n')
  assert.equal(find('muse').file,native)
  for(const [name,path] of [['agy','agy/bin'],['aihubmix','aihubmix/bin'],['grok','.grok/bin']]){
    const expected=file(path+'/'+name+'.exe')
    assert.equal(find(name).file,expected)
  }
  delete paths.env.PATH
  paths.env.Path='.;relative;"'+join(paths.home,'Cloud Tools')+'"'
  const tccli=file('Cloud Tools/tccli.exe')
  const command=find('tccli')
  assert.equal(command.file,tccli)
  assert.equal(command.env.Path,undefined)
  assert.equal(command.env.PATH,dirname(tccli))
})

test('find desktop applications without implying a CLI, a region, or an authorized account',t=>{
  const {paths,file}=fixture(t)
  const entries=directory({history:[],configuration:[],plugin:[],warnings:[]},{})
  // Include the localized Doubao bundle and common desktop search terms.
  const names={codex:'ChatGPT',grok:'Grok Bot','meta-muse':'Muse Code','muse-app':'Muse','claude-code':'Claude Desktop',
    'trae-cn':'TRAE CN',workbuddy:'CodeBuddy',qoder:'Qoder',doubao:'\u8c46\u5305',cursor:'Cursor'}
  for(const [id,name] of Object.entries(names)){
    file('Applications/'+name+'.app/Contents/Info.plist')
    file('Programs/'+name+'/'+name+'.exe')
    assert.equal(matchesProvider(entries.find(e=>e.monitor?.id===id),name.toLowerCase()),true)
  }
  file('Applications/Grok Build.app/Contents/Info.plist')
  for(const platform of ['darwin','win32']){
    const hints=clientInstallations(paths,platform)
    for(const id of Object.keys(names))assert.ok(hints[id]?.app,id)
    assert.equal(hints['meta-muse'].cli,false)
    assert.equal(hints['qoder-cn'],undefined)
    assert.equal(hints.xai,undefined)
    assert.equal(hints['openai-api'],undefined)
    assert.equal(hints.cursor.cli,undefined)
    if(platform==='win32')assert.equal(hints.codex.cli,undefined)
  }
  file('.local/bin/codex.exe')
  assert.deepEqual(clientInstallations(paths,'win32').codex,{app:true,cli:true,release:'0.180.0'})
})

test('client catalogs require a fresh authorized response and never establish key visibility',()=>{
  const at=Date.now(),reading={id:'grok',at,rows:[{value:0}]}
  assert.ok(canListClient('grok',reading,true,at))
  assert.ok(!canListClient('grok',reading,false,at))
  assert.ok(!canListClient('grok',reading,true,at+60000))
  assert.ok(!canListClient('grok',{...reading,error:'clientSignedOut'},true,at))
  assert.ok(!canListClient('codex',reading,true,at))
  const seconds=Math.floor(at/1000)
  const codex=reset=>({id:'codex',at,rows:[{value:72,reset}]})
  assert.ok(canListClient('codex',codex(seconds+300),false,at))
  assert.ok(canListClient('codex',codex(at+300000),false,at))
  assert.ok(!canListClient('codex',codex(seconds),false,at))
  assert.ok(!canListClient('codex',codex(at),false,at))
  assert.ok(!canListClient('cursor',{...reading,id:'cursor'},true,at))
  const muse={id:'meta-muse',at,error:'museNoAllowance'}
  assert.ok(canListClient('meta-muse',muse,true,at))
  assert.ok(!canListClient('meta-muse',muse,false,at))
  assert.ok(!canListClient('meta-muse',muse,true,at+60000))
  const prior=new Map([['shared',{id:'shared',sources:new Set(['history'])}]])
  const result=clientListings(prior,['shared','muse-ember-1.1'])
  assert.equal(result.size,2)
  assert.equal(prior.size,1)
  assert.deepEqual([...prior.get('shared').sources],['history'])
  assert.deepEqual([...result.get('shared').sources],['history','clientListing'])
  assert.ok([...result.values()].every(item=>!item.visible))
})

test('find Kiro and Kimi launchers even before the first local grant exists',async t=>{
  const {paths,file}=fixture(t)
  const ext=process.platform==='win32'?'.exe':''
  file('.kimi-code/bin/kimi'+ext)
  file('.local/bin/kiro-cli'+ext)
  const detected=clientInstallations(paths)
  const q=createQuotas(userFiles(paths.home),{},assert.fail,{clients:paths,codex:assert.fail})
  for(const id of ['kiro','kimi-code']){
    assert.equal(detected[id].cli,true)
    if(id==='kiro')q.monitoring({uid:'monitor:kiro',state:'connect'})
    assert.equal(await q.refresh(id),'clientSignedOut')
  }
})

test('report signed-out CLI responses and missing Tencent profiles without echoing stderr',async t=>{
  const {paths,file}=fixture(t)
  for(const [id,cli,stderr,expected] of [
    ['antigravity','agy','Error: Please sign in to view account usage.','clientSignedOut'],
    ['aihubmix','aihubmix',JSON.stringify({error:{code:'unauthorized',message:'private'}}),'clientSignedOut'],
    ['ark-coding-plan','arkcli',JSON.stringify({ok:false,error:{message:'not configured, run arkcli config init or arkcli auth login'}}),'clientSignedOut'],
    ['tokenhub','tccli','secretId is invalid\n','tccliProfile'],
    ['tokenhub-hunyuan','tccli','secretId is invalid\r\n','tccliProfile'],
    ['aihubmix','aihubmix','secretId is invalid','clientUnavailable']
  ]){
    file('.local/bin/'+cli+(process.platform==='win32'?'.exe':''))
    const result=await optionalUsage(id,paths,assert.fail,()=>true,async(_,args)=>{
      if(args[0]==='--version')return {stdout:'1.6.7'}
      throw Object.assign(Error('private'),{stderr,stdout:'',code:1})
    })
    assert.deepEqual(result,{left:null,error:expected},id)
  }
})

test('Windows npm fallback requires a matching native package and architecture',t=>{
  const {paths,file}=fixture(t)
  const root='npm/node_modules/@github/copilot'
  const pkg='@github/copilot-win32-'+process.arch
  const child=root+'/node_modules/'+pkg
  const find=()=>launcher('copilot',paths,'win32')
  const binary=file(child+'/copilot.exe')
  assert.equal(find(),undefined)
  file(root+'/package.json',JSON.stringify({name:'@github/copilot',version:'1',optionalDependencies:{[pkg]:'1'}}))
  for(const version of ['2','1']){
    file(child+'/package.json',JSON.stringify({name:pkg,version,os:['win32'],cpu:[process.arch]}))
    assert.equal(find()?.file,version==='1'?binary:undefined)
  }
})

test('allow a slow first native launch before checking Muse login without skipping version or usage guards',async t=>{
  const {paths,file}=fixture(t)
  file('.arguslens/clients/muse'+(process.platform==='win32'?'.exe':''))
  const calls=[]
  const result=await optionalUsage('meta-muse',paths,assert.fail,()=>true,async(_,args,{timeout})=>{
    calls.push(args[0])
    if(args[0]==='--version'){
      if(timeout<6000)throw Object.assign(Error(),{killed:true})
      return {stdout:'Muse Code 1.5.5 (1.5.5-R11585.1)'}
    }
    if(args[0]==='--help')return {stdout:'Commands:\n  usage   Get quota\n'}
    throw Object.assign(Error(),{stderr:'muse usage: not logged in. Run muse login.'})
  })
  assert.deepEqual(calls,['--version','--help','usage'])
  assert.equal(result.error,'clientSignedOut')
})

test('check Muse command support and distinguish account, service and schema errors without echoing output',async t=>{
  const {paths,file}=fixture(t)
  const name='meta-muse'
  file('.local/bin/muse'+(process.platform==='win32'?'.exe':''))
  paths.env.META_API_KEY='private'
  const checks=[]
  let help='Usage: muse [prompt]\nCommands:\n  login  Sign in\nOptions:\n  usage  An unrelated word'
  let version='\x1b[32mmuse-code v1.4.20-R8619.1\x1b[0m'
  let result
  const read=async()=>{
    const response=await optionalUsage(name,paths,assert.fail,()=>true,async(_,args,{env})=>{
      checks.push(args[0])
      if(env.META_API_KEY||env.MUSE_LOGIN!=='0'||env.MUSE_NO_AUTO_UPDATE!=='1')throw Error()
      if(args[0]==='--version')return {stdout:'',stderr:version}
      if(args[0]==='--help'){
        if(help instanceof Error)throw help
        return {stdout:help}
      }
      if(result instanceof Error)throw result
      return {stdout:'\uFEFF'+JSON.stringify({...result,hint:'private'})}
    })
    assert.doesNotMatch(JSON.stringify(response),/private/)
    return response
  }
  assert.equal((await read()).error,'cliVersion')
  assert.deepEqual(checks,['--version','--help'])
  help=Object.assign(Error('private'),{stdout:JSON.stringify({schemaVersion:1,allowance:null,reason:'no_allowance'})})
  assert.equal((await read()).error,'clientUnavailable')
  help='Commands:\r\n  login  Sign in\r\n  usage   Get quota\r\n'
  for(const [value,error] of [
    [{schemaVersion:1,allowance:null,reason:'not_logged_in'},'clientSignedOut'],
    [{schemaVersion:1,allowance:null,reason:'no_allowance',hint:null},'museNoAllowance'],
    [{schemaVersion:1,reason:'server_sent_no_usage'},'museNoUsage'],
    [{schemaVersion:1,allowance:null,reason:'no_usage'},'museNoUsage'],
    [{schemaVersion:1,allowance:null,reason:'api_key'},'museApiKey'],
    [{schemaVersion:1,allowance:null,reason:'no_allowance',error:{code:'UNAUTHENTICATED'}},'clientSignedOut'],
    [{schemaVersion:1,allowance:null,reason:'no_allowance',error:{code:'UNAVAILABLE'}},'clientUnavailable'],
    [{schemaVersion:1,allowance:null,reason:'no_allowance',error:'private'},'invalidReading'],
    [{schemaVersion:1,allowance:null,reason:'no_allowance',success:false},'invalidReading'],
    [{schemaVersion:1,reason:'no_allowance'},'invalidReading'],
    [{schemaVersion:1,allowance:null,reason:'private'},'invalidReading'],
    [{schemaVersion:1,allowance:{asOfMs:Date.now(),weekly:{usedPercent:20}},reason:'no_allowance'},'invalidReading'],
    [{schemaVersion:2,allowance:null,reason:'no_allowance'},'invalidReading'],
    [{schemaVersion:2,allowance:{}},'invalidReading'],
    [Object.assign(Error('private'),{killed:true}),'clientTimeout'],
    [Object.assign(Error('private'),{stderr:'muse usage: not logged in private'}),'clientSignedOut'],
    [Object.assign(Error('private'),{stdout:'muse usage: not logged in private'}),'clientSignedOut'],
    [Object.assign(Error('private'),{code:'EACCES'}),'cliLaunch']
  ]){
    result=value
    assert.deepEqual(await read(),{left:null,error})
  }
  for(const stream of ['stdout','stderr']){
    result=Object.assign(Error('private'),{[stream]:JSON.stringify({schemaVersion:1,allowance:null,reason:'no_allowance',hint:'private login required'})})
    const response=await read()
    assert.deepEqual(response,{left:null,error:'museNoAllowance',usageFailed:true})
    assert.equal(canListClient(name,{id:name,at:Date.now(),...response},true),false)
  }
  version='Muse Code 1.5.5 (1.5.5-R11585.1)'
  result={schemaVersion:1,reason:null,allowance:{asOfMs:Date.now(),window:{usedPercent:12.5},weekly:{usedPercent:41}}}
  assert.deepEqual((await read()).rows.map(r=>r.value),[87.5,59])
  result={schemaVersion:1,allowance:{asOfMs:Date.now(),weekly:{usedPercent:100}}}
  assert.equal((await read()).left,0)
  for(const bad of ['1.4.20-R8619','1.4.20-R8619.0','unrelated tool 1.5.2','1.4.19','1.5.0\n1.4.0']){
    version=bad
    checks.length=0
    assert.equal((await read()).error,'cliVersion')
    assert.deepEqual(checks,['--version'])
  }
})

test('all registered monitors distinguish setup, access checks and actual readings',async t=>{
  const {paths}=fixture(t)
  const q=createQuotas(userFiles(paths.home),{},assert.fail,{clients:paths,codex:assert.fail,optional:assert.fail})
  assert.deepEqual(Object.keys(adapters).sort(),monitors.map(m=>m.id).sort())
  for(const monitor of monitors){
    const {id,auth,metric}=monitor
    for(const lang of ['en','zh'])assert.ok(connectionMethod(monitor,lang),id)
    if(auth==='key'){
      assert.equal(accountState(monitor,false,undefined,false),'canConnect',id)
      assert.equal(await q.refresh(id),'noKey',id)
      if(metric==='connectionOnly'){
        assert.ok(['zen','openai-api','anthropic','gemini','minimax','minimax-cn','qwen-cn','qwen-sg'].includes(id))
        assert.equal(accountState(monitor,true,{rows:[{models:[]}]},false),'connected')
      }
    }else if('optIn' in monitor||'sessionOnly' in monitor){
      assert.equal(await q.refresh(id),'noReadings')
      assert.equal(q.status().meters.find(m=>m.id===id),undefined)
    }
    assert.equal(accountState(monitor,true,{error:'serviceUnavailable'},false),'checkFailed',id)
  }
  for(const code of ['cliLaunch','cliMissing','cliVersion','clientTimeout','clientNoAllowance','clientStale','serviceUnavailable']){
    for(const lang of ['zh','en'])assert.ok(translate(lang,code))
  }
})

test('a timed poll behind a manual check still visits other clients and discards results on exit',async t=>{
  const {paths}=fixture(t)
  const pending=Promise.withResolvers()
  let checks=0
  const q=createQuotas(userFiles(paths.home),{},assert.fail,{clients:paths,
    codex:async()=>{checks++;return {rateLimits:{primary:{usedPercent:2}}}},
    optional:async()=>pending.promise})
  q.monitoring({uid:'monitor:grok',state:'connect'})
  const manual=q.refresh('grok')
  const timer=q.sync('timer')
  pending.resolve({left:null,error:'cliMissing'})
  assert.equal(await manual,'cliMissing')
  await timer
  assert.equal(checks,1)
  assert.equal(q.status().meters.find(m=>m.id==='grok').error,'cliMissing')
  const done=Promise.withResolvers()
  const other=createQuotas(userFiles(paths.home),{},assert.fail,{clients:paths,optional:()=>done.promise})
  const late=other.sync('timer','grok')
  other.stop()
  done.resolve({left:42,rows:[{period:'weekly',value:42}]})
  await late
  assert.equal(other.status().meters.find(m=>m.id==='grok'),undefined)
})

test('preserve the last successful timestamp without retaining stale model IDs or exposing service errors',async t=>{
  const {paths}=fixture(t)
  const storage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}
  let response=()=>new Response('\uFEFF'+JSON.stringify({data:[{id:'sample'}]}))
  const q=createQuotas(userFiles(paths.home),storage,async()=>response(),{codex:assert.fail})
  const id='openai-api'
  const read=()=>q.status().meters.find(m=>m.id===id)
  assert.equal(await q.save({id,key:'example-key'}),'saved')
  assert.deepEqual(read().rows[0].models,['sample'])
  const at=read().at
  for(const [status,code] of [[503,'serviceUnavailable'],[429,'tooManyChecks'],[403,'permissionDenied']]){
    response=()=>new Response('private',{status})
    assert.equal(await q.refresh(id),code)
    assert.equal(read().previousAt,at)
    assert.equal(read().rows,undefined)
    assert.doesNotMatch(JSON.stringify(read()),/private|example-key/)
  }
  assert.throws(()=>meter('deepseek',{balance_infos:[{total_balance:null}]}))
  assert.throws(()=>meter('openai-api',{success:false,data:[]}))
  const reset=Date.now()+90000
  assert.equal(meter('grok',{status:'ok',period:'weekly',usedPercent:32,resetsAt:String(reset)}).rows[0].reset,reset)
})

test('Kimi rejects expired millisecond grants and login changes before using the response',async t=>{
  const {paths,file}=fixture(t)
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const grant=expires_at=>file('.kimi-code/credentials/kimi-code.json',JSON.stringify({access_token:'fixture',expires_at}))
  grant(Date.now()-1)
  let calls=0
  const q=createQuotas(userFiles(paths.home),{},async()=>{
    calls++
    if(calls===1)grant(Date.now()-1)
    else t.mock.timers.tick(5000)
    return Response.json({usages:{limit_5h:{used_ratio:0}}})
  },{clients:paths,codex:assert.fail})
  assert.equal(await q.refresh('kimi-code'),'clientSignedOut')
  assert.equal(calls,0)
  grant(Date.now()+300000)
  assert.equal(await q.refresh('kimi-code'),'clientSignedOut')
  assert.equal(calls,1)
  grant(Math.floor(Date.now()/1000)+5)
  assert.equal(await q.refresh('kimi-code'),'clientSignedOut')
  assert.equal(calls,2)
})

test('Grok unified builds use the CLI version and ignore the public release number',async t=>{
  const {paths,file}=fixture(t)
  file('.local/bin/grok'+(process.platform==='win32'?'.exe':''))
  const checks=[]
  const read=version=>optionalUsage('grok',paths,assert.fail,()=>true,async(_,args)=>{
    checks.push(args)
    if(args[0]==='--version')return {stdout:version}
    return {stdout:JSON.stringify({status:'ok',period:'weekly',usedPercent:20,resetsAt:Date.now()+60000})}
  })
  assert.equal((await read('grok 2.0.31 (6601fc1d2a9d, public 1.0.122) [unified]\n')).left,80)
  assert.deepEqual(checks,[['--version'],['usage','--json']])
  for(const version of ['grok 3.0.0 (abc, public 2.0.31) [unified]','grok 2.0.31 [unknown]']){
    checks.length=0
    assert.equal((await read(version)).error,'cliVersion')
    assert.deepEqual(checks,[['--version']])
  }
})

test('an unavailable launcher never starts a command or requests quota',async t=>{
  const {paths,file}=fixture(t)
  let calls=0
  const unexpected=()=>{calls++;throw Error()}
  const read=()=>optionalUsage('grok',paths,unexpected,()=>true,unexpected)
  assert.equal((await read()).error,'cliMissing')
  assert.equal(calls,0)
  file('.grok/bin/grok'+(process.platform==='win32'?'.exe':''))
  let active=true
  const stopped=await optionalUsage('grok',paths,unexpected,()=>active,async()=>{
    calls++
    active=false
    return {stdout:'Grok Build TUI v2.0.25'}
  })
  assert.equal(stopped.rows,undefined)
  assert.equal(calls,1)
})
