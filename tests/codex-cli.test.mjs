// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import childProcess from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{mkdtempSync,mkdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {codex,codexCommand,createQuotas} from '../src/main/quotas.ts'

const server=`require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method,params}=JSON.parse(line)
 if(method==='account/read'&&params?.refreshToken!==false)process.exit(1)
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
 const result=method==='account/read'?{account:mode==='out'?null:{type:'chatgpt'}}:
 method==='account/rateLimits/read'?{rateLimits:{primary:{usedPercent:20,windowDurationMins:300,resetsAt:2000000000}}}:{}
 console.log(JSON.stringify({id,result}))
})
`

test('Desktop launches find NVM Node and distinguish Codex failures',{skip:process.platform==='win32'},async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-cli-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const env={PATH:join(home,'empty'),NVM_DIR:join(home,'custom')}
 const data=new Map()
 const files={get:key=>data.get(key),put:(key,value)=>data.set(key,value),path:key=>join(home,key)}
 const quotas=createQuotas(files,{},fetch,{codex:()=>codex(home,env)})
 async function check(){
   await quotas.sync('manual','codex')
   return quotas.status().meters.find(m=>m.id==='codex')
 }
 const access=fs.accessSync
 t.mock.method(fs,'accessSync',(path,mode)=>{
   if(!path.startsWith(home+'/'))throw Error('Outside fixture')
   access(path,mode)
 })
 assert.equal((await check()).error,'codexMissing')
 function install(version){
   const bin=join(env.NVM_DIR,'versions/node',version,'bin')
   mkdirSync(bin,{recursive:true})
   symlinkSync(process.execPath,join(bin,'node'))
   writeFileSync(join(bin,'codex'),`#!/usr/bin/env node
${server}`,{mode:0o755})
   return bin
 }
 const older=install('v24.9.0'),latest=install('v24.15.0')
 assert.equal((await codexCommand(home,env)).exe,join(latest,'codex'))
 assert.equal((await codexCommand(home,{...env,NVM_BIN:older})).exe,join(older,'codex'))
 env.MODE='out'
 assert.equal((await check()).error,'codexSignedOut')
 env.MODE='error'
 assert.equal((await check()).error,'codexUnavailable')
 env.MODE='ok'
 assert.equal((await check()).left,80)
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
