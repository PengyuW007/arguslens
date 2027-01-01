// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import childProcess from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{mkdtempSync,mkdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {join,sep,delimiter} from 'node:path'
import {tmpdir} from 'node:os'
import {cliFixture} from './cli-fixture.mjs'
import {localCodex} from '../src/main/codex-launcher.ts'
import {codex,codexCommand,codexModels,createQuotas} from '../src/main/quotas.ts'
import {project} from '../src/shared/desktop.ts'

const server=`require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method,params}=JSON.parse(line)
 if(method==='account/read'&&params?.refreshToken!==false)process.exit(1)
 if(method==='model/list'&&process.env.MODE==='models'&&id===3&&params?.includeHidden===false&&params.limit===100){
   return console.log(JSON.stringify({id,result:{data:[
     {id:'gpt-5.5'},{id:'gpt-5.5'},{id:'gpt-5.1',hidden:true},{id:'private'},{id:'gpt-5.4-mini'}
   ]}}))
 }
 if(!['initialize','initialized','account/read','account/rateLimits/read'].includes(method))process.exit(1)
 if(!id)return
 const mode=process.env.MODE
 if(method==='initialize'&&mode==='stray')console.log(JSON.stringify({id:3,error:{code:-1}}))
 if(method==='account/read'&&mode==='timeout')return
 if(method==='account/read'&&mode==='key')return console.log(JSON.stringify({id,result:{account:{type:'apiKey'}}}))
 if(method==='account/read'&&mode==='malformed')return console.log(JSON.stringify({id,result:{}}))
 if(method==='account/read'&&mode==='rpc')return console.log(JSON.stringify({id,error:{message:'synthetic-private-detail'}}))
 if(method==='account/rateLimits/read'&&mode==='empty')return console.log(JSON.stringify({id,result:{rateLimits:{primary:null,secondary:null}}}))
 if(method==='account/rateLimits/read'&&mode==='error')return console.log(JSON.stringify({id,error:{code:-1}}))
 const result=method==='account/read'?{account:mode==='out'?null:{type:'chatgpt',email:'example@example.org'}}:
 method==='account/rateLimits/read'?{rateLimits:{primary:{usedPercent:20,windowDurationMins:300,resetsAt:2000000000}}}:{}
 console.log(JSON.stringify({id,result}))
})
`

test('Desktop launches find NVM Node and distinguish Codex failures',async t=>{
 const {home,install:installCli}=cliFixture(t,'argus-cli-')
 const env={PATH:join(home,'empty'),NVM_DIR:join(home,'custom')}
 const data=new Map()
 const files={get:key=>data.get(key),put:(key,value)=>data.set(key,value),path:key=>join(home,key)}
 // Exercise the Unix resolver explicitly on Windows, then use its PATH to
 // run the selected mock through the native Windows app-server transport.
 const resolveNvm=environment=>codexCommand(home,environment,'linux')
 const quotas=createQuotas(files,{},assert.fail,{codex:async()=>{
   const launch=process.platform==='win32'?(await resolveNvm(env)).env:env
   return codex(home,launch)
 }})
 async function check(){
   await quotas.sync('manual','codex')
   return quotas.status().meters.find(m=>m.id==='codex')
 }
 const access=fs.accessSync
 t.mock.method(fs,'accessSync',(path,mode)=>{
   if(!path.startsWith(home+sep))throw Error('Outside fixture')
   access(path,mode)
 })
 assert.equal((await check()).error,'codexMissing')
 function install(version){
   const bin=join(env.NVM_DIR,'versions/node',version,'bin')
   mkdirSync(bin,{recursive:true})
   if(process.platform==='win32'){
     writeFileSync(join(bin,'node'),'')
     installCli('codex',server,bin)
     return bin
   }
   symlinkSync(process.execPath,join(bin,'node'))
   writeFileSync(join(bin,'codex'),`#!/usr/bin/env node
${server}`,{mode:0o755})
   return bin
 }
 const older=install('v24.9.0'),latest=install('v24.15.0')
 const selected=await resolveNvm(env)
 assert.deepEqual(localCodex(home,env,'linux'),selected)
 assert.equal(selected.exe,join(latest,'codex'))
 assert.equal(selected.env.PATH.split(delimiter)[0],latest)
 assert.equal((await resolveNvm({...env,NVM_BIN:older})).exe,join(older,'codex'))
 env.MODE='out'
 assert.equal((await check()).error,'codexSignedOut')
 env.MODE='error'
 assert.equal((await check()).error,'codexUnavailable')
 env.MODE='ok'
 assert.equal((await check()).left,80)
 const launch=process.platform==='win32'?selected.env:env
 assert.deepEqual(await codexModels(home,{...launch,MODE:'models'},()=>true),['gpt-5.5','gpt-5.4-mini'])
 await assert.rejects(codexModels(home,{...launch,MODE:'out'},()=>true),{code:'codexSignedOut'})
 assert.equal(env.PATH,join(home,'empty'))
})

test('Windows checks use only the existing account and distinguish missing, signed out and failed', {skip:process.platform!=='win32'},async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-client-'))
 t.after(async()=>{
   // Windows holds the working directory until every mock process exits.
   await Promise.all(closed)
   rmSync(home,{recursive:true,force:true})
 })
 const env={PATH:'',SystemRoot:home}
 const data=new Map()
 const files={get:key=>data.get(key),put:(key,value)=>data.set(key,value),path:key=>join(home,key)}
 const quotas=createQuotas(files,{},()=>assert.fail(),{codex:()=>codex(home,env)})
 const bin=join(home,'.local/bin')
 const exe=join(bin,'codex.exe')
 const spawn=childProcess.spawn
 const launches=[],closed=[]
 let deadline
 const bundle=join(home,'app/resources/codex.exe')
 let lookups=0
 t.mock.method(childProcess,'execFile',(_file,_args,_options,done)=>{
   lookups++
   if(env.MODE==='blocked')return done(Object.assign(Error('synthetic-private-detail'),{killed:true}))
   done(null,env.MODE==='missing'?'':home)
 })
 t.mock.method(childProcess,'spawn',(file,args,options)=>{
   launches.push([file,args])
   const child=options.env.MODE==='broken'&&file===exe?
     spawn(join(home,'absent.exe'),[],options):spawn(process.execPath,['-e',server],{...options,env:{MODE:options.env.MODE}})
   if(options.env.MODE==='timeout'){
     const write=child.stdin.write.bind(child.stdin)
     t.mock.method(child.stdin,'write',line=>{
       if(JSON.parse(line).method==='account/read')queueMicrotask(()=>deadline())
       return write(line)
     })
   }
   closed.push(new Promise(resolve=>child.once('close',resolve)))
   return child
 })
 syncBuiltinESMExports()
 t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports()})
 async function check(mode){
   env.MODE=mode
   await quotas.sync('manual','codex')
   return quotas.status().meters.find(m=>m.id==='codex')
 }
 const blocked=await check('blocked')
 assert.equal(blocked.previouslyConnected,undefined)
 assert.equal(blocked.error,'codexUnavailable')
 assert.equal(blocked.codexStep,'Get-AppxPackage')
 assert.equal(blocked.codexTimeout,true)
 assert.ok(!JSON.stringify(blocked).includes('synthetic-private-detail'))
 await assert.rejects(codex(home,env,()=>true,false),{step:'Get-AppxPackage'})
 assert.equal(lookups,1)
 assert.equal((await check('missing')).error,'codexMissing')
 mkdirSync(bin,{recursive:true})
 writeFileSync(exe,'')
 mkdirSync(join(home,'app/resources'),{recursive:true})
 writeFileSync(bundle,'')
 const broken=await check('broken')
 assert.equal(broken.left,80)
 assert.equal(broken.identity,'e•••@example.org')
 assert.doesNotMatch(JSON.stringify(data.get('codex.meter')),/example/)
 assert.deepEqual(launches.splice(0),[[exe,['app-server']],[bundle,['app-server']]])
 assert.equal(lookups,3)
 assert.equal((await check('out')).error,'codexSignedOut')
 assert.equal((await check('error')).error,'codexUnavailable')
 assert.equal((await check('ok')).left,80)
 const key=await check('key')
 assert.equal(key.error,'noQuotaSupport')
 assert.equal(key.codexStep,'apiKey')
 assert.equal((await check('malformed')).error,'invalidReading')
 assert.equal((await check('empty')).error,'invalidReading')
 const rpc=await check('rpc')
 assert.equal(rpc.error,'codexUnavailable')
 assert.equal(rpc.codexStep,'account/read')
 assert.equal(rpc.codexSource,'CLI')
 assert.ok(!JSON.stringify(rpc).includes('synthetic-private-detail'))
 assert.equal((await check('stray')).left,80)
 assert.deepEqual(launches,Array(8).fill([exe,['app-server']]))
 // A stalled account read must not start a second client or report sign-out.
 const timer=globalThis.setTimeout
 t.mock.method(globalThis,'setTimeout',(callback,delay,...args)=>{
   if(delay===12000)deadline=callback
   return timer(callback,delay,...args)
 })
 const timeout=await check('timeout')
 assert.equal(timeout.previouslyConnected,true)
 assert.equal(timeout.error,'codexUnavailable')
 assert.equal(timeout.codexTimeout,true)
 assert.equal(timeout.codexStep,'account/read')
 assert.equal(launches.length,9)
})

test('keep Codex credit and plan details in memory and separate from routing and mobile',async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-codex-details-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 t.mock.timers.enable({apis:['Date'],now:Date.now()})
 const saved=new Map()
 const files={path:key=>join(home,key),put:(key,value)=>saved.set(key,value),get:key=>saved.get(key)}
 const credits={balance:'0',hasCredits:false,unlimited:false}
 const limits={planType:'prolite',secondary:{windowDurationMins:10080,usedPercent:23},credits}
 let response={rateLimitsByLimitId:{codex:limits},identity:'e...@example.org'}
 const q=createQuotas(files,{},assert.fail,{codex:async()=>response})
 const read=()=>q.status().meters.find(m=>m.id==='codex')
 const sync=async()=>{await q.refresh('codex');return read()}
 const first=await sync()
 assert.equal(first.left,77)
 assert.equal(first.codexCredits,'0')
 assert.equal(first.planName,'prolite')
 assert.equal(first.identity,response.identity)
 for(const data of [saved.get('codex.meter'),project([first],[],1)]){
   assert.doesNotMatch(JSON.stringify(data),/prolite|example|identity|codexCredits/)
 }
 t.mock.timers.tick(60000)
 assert.equal(read().identity,undefined)
 assert.equal(read().codexCredits,undefined)
 credits.balance='3.125'
 credits.hasCredits=true
 assert.equal((await sync()).codexCredits,'3.125')
 for(const invalid of [null,'','invalid','-2',42]){
   credits.balance=invalid
   assert.equal((await sync()).codexCredits,undefined)
   assert.equal(read().left,77)
 }
 credits.unlimited=true
 credits.balance='0'
 assert.equal((await sync()).codexCredits,undefined)
 response={}
 assert.equal((await sync()).identity,undefined)
 assert.equal(read().planName,undefined)
})

test('Desktop Codex is a fallback for empty launch paths on Windows and macOS',async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-desktop-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const access=fs.accessSync
 t.mock.method(fs,'accessSync',(file,mode)=>{
   if(!file.startsWith(home))throw Error('Outside fixture')
   access(file,mode)
 })
 function install(path){
   const file=join(home,path)
   mkdirSync(join(file,'..'),{recursive:true})
   writeFileSync(file,'',{mode:0o755})
   return file
 }
 const env={PATH:''}
 const missing={code:'codexMissing'}
 await assert.rejects(codexCommand(home,env,'win32',async()=>undefined),missing)
 await assert.rejects(codexCommand(home,env,'darwin'),missing)
 await assert.rejects(codexCommand(home,env,'win32',async()=>home),missing)
 const bundled=install('app/resources/codex.exe')
 assert.equal(localCodex(home,env,'win32'),undefined)
 assert.equal((await codexCommand(home,env,'win32',async()=>home)).exe,bundled)
 const standalone=install('bin/codex.exe')
 assert.equal((await codexCommand(home,{Path:join(home,'bin')},'win32',async()=>assert.fail())).exe,standalone)
 const mac=install('Applications/Codex.app/Contents/Resources/codex')
 assert.equal((await codexCommand(home,env,'darwin')).exe,mac)
 const macBundled=install('Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex')
 assert.equal((await codexCommand(home,env,'darwin')).exe,macBundled)
 const nested=install('Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex')
 assert.equal((await codexCommand(home,env,'darwin')).exe,macBundled)
 fs.rmSync(macBundled)
 assert.deepEqual(localCodex(home,env,'darwin'),{exe:nested,env,bundled:true})
 assert.equal((await codexCommand(home,env,'darwin')).exe,nested)
 fs.rmSync(nested)
 const legacyChatGPT=install('Applications/ChatGPT.app/Contents/Resources/codex')
 assert.equal((await codexCommand(home,env,'darwin')).exe,legacyChatGPT)
 fs.rmSync(legacyChatGPT)
 const cli=install('.local/bin/codex')
 install('.local/bin/node')
 const command=await codexCommand(home,env,'darwin')
 assert.equal(command.exe,cli)
 assert.ok(command.env.PATH.startsWith(join(home,'.local/bin')))
 assert.equal(env.PATH,'')
})

test('Mac discovery rejects desktop GUI aliases but accepts the nested Codex CLI', {skip:process.platform==='win32'},async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-codex-gui-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const access=fs.accessSync
 t.mock.method(fs,'accessSync',(file,mode)=>{
   if(!file.startsWith(home+sep))throw Error('Outside fixture')
   access(file,mode)
 })
 const gui=join(home,'Applications/Codex.app/Contents/MacOS')
 const cli=join(home,'Applications/Codex.app/Contents/Resources/codex-cli')
 const bin=join(home,'.local/bin')
 const env={PATH:gui}
 for(const dir of [gui,bin,join(cli,'bin')])mkdirSync(dir,{recursive:true})
 writeFileSync(join(gui,'codex'),'GUI',{mode:0o755})
 symlinkSync(join(gui,'codex'),join(bin,'codex'))
 symlinkSync(join(gui,'codex'),join(cli,'bin/codex'))
 assert.equal(localCodex(home,env,'darwin'),undefined)
 await assert.rejects(codexCommand(home,env,'darwin'),{code:'codexMissing'})
 const native=join(cli,'CodexCLI.app/Contents/MacOS')
 mkdirSync(native,{recursive:true})
 writeFileSync(join(native,'codex'),'CLI',{mode:0o755})
 const command=localCodex(home,env,'darwin')
 assert.equal(command.exe,join(native,'codex'))
 assert.equal(command.bundled,true)
 assert.deepEqual(await codexCommand(home,env,'darwin'),command)
})

test('Windows Codex ignores remote and relative paths and accepts quoted local paths',async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-codex-path-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const bin=join(home,'Local Tools')
 mkdirSync(bin)
 const env={Path:';relative;.;"//server/share";"'+bin+'"',LOCALAPPDATA:'//server/shared'}
 const access=fs.accessSync,checked=[]
 t.mock.method(fs,'accessSync',(file,mode)=>{
   checked.push(file)
   if(!file.startsWith(home+sep))throw Error('Outside fixture')
   access(file,mode)
 })
 writeFileSync(join(bin,'codex.cmd'),'shim')
 assert.equal(localCodex(home,env,'win32'),undefined)
 await assert.rejects(codexCommand(home,env,'win32',async()=>'//server/store'),{code:'codexMissing'})
 const exe=join(bin,'codex.exe')
 writeFileSync(exe,'native',{mode:0o755})
 const command=localCodex(home,env,'win32')
 assert.equal(command.exe,exe)
 assert.deepEqual(await codexCommand(home,env,'win32',assert.fail),command)
 // The Store resolver may recheck a cached executable from a removed fixture.
 assert.ok(checked.every(file=>file.startsWith(tmpdir()+sep)))
})

for(const arch of ['x64','arm64']){
 test('Windows Codex validates the '+arch+' npm package before using its native executable',async t=>{
   t.mock.property(process,'arch',arch)
   const home=mkdtempSync(join(tmpdir(),'argus-codex-npm-'))
   t.after(()=>rmSync(home,{recursive:true,force:true}))
   const env={APPDATA:home,PATH:''}
   const owner='@openai/codex',name=owner+'-win32-'+arch
   const base=join(home,'npm/node_modules',owner)
   const child=join(base,'node_modules',name)
   const target=(arch==='x64'?'x86_64':'aarch64')+'-pc-windows-msvc'
   const dir=join(child,'vendor',target,'bin')
   mkdirSync(dir,{recursive:true})
   const exe=join(dir,'codex.exe')
   writeFileSync(exe,'native',{mode:0o755})
   const version='1.2.3',platformVersion=version+'-win32-'+arch
   const parent={name:owner,version,optionalDependencies:{[name]:'npm:'+owner+'@'+platformVersion}}
   const pkg={name:owner,version:platformVersion,os:['win32'],cpu:[arch]}
   writeFileSync(join(base,'package.json'),JSON.stringify(parent))
   const find=()=>localCodex(home,env,'win32')
   assert.equal(find(),undefined)
   for(const invalid of [{name:'unknown'},{version:'1.2.2'},{os:['linux']},{cpu:['arm']}]){
     writeFileSync(join(child,'package.json'),JSON.stringify({...pkg,...invalid}))
     assert.equal(find(),undefined)
   }
   writeFileSync(join(child,'package.json'),JSON.stringify(pkg))
   assert.equal(find().exe,exe)
   assert.deepEqual(await codexCommand(home,env,'win32',assert.fail),find())
   if(process.platform!=='win32'){
     rmSync(exe)
     const outside=join(home,'other.exe')
     writeFileSync(outside,'untrusted',{mode:0o755})
     symlinkSync(outside,exe)
     assert.equal(find(),undefined)
   }
 })
}
