// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{mkdtempSync,mkdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {codex,codexCommand,createQuotas} from '../src/main/quotas.ts'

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
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method}=JSON.parse(line)
 if(!id)return
 const mode=process.env.MODE
 if(method==='account/rateLimits/read'&&mode==='error')return console.log(JSON.stringify({id,error:{code:-1}}))
 const result=method==='account/read'?{account:mode==='out'?null:{type:'chatgpt'}}:
 method==='account/rateLimits/read'?{rateLimits:{primary:{usedPercent:20,windowDurationMins:300,resetsAt:2000000000}}}:{}
 console.log(JSON.stringify({id,result}))
})
`,{mode:0o755})
   return bin
 }
 const older=install('v24.9.0'),latest=install('v24.15.0')
 assert.equal(codexCommand(home,env).exe,join(latest,'codex'))
 assert.equal(codexCommand(home,{...env,NVM_BIN:older}).exe,join(older,'codex'))
 env.MODE='out'
 assert.equal((await check()).error,'codexSignedOut')
 env.MODE='error'
 assert.equal((await check()).error,'codexUnavailable')
 env.MODE='ok'
 assert.equal((await check()).left,80)
 assert.equal(env.PATH,join(home,'empty'))
})
