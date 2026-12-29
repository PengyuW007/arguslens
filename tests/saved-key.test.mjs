// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {isDashScope,monitors} from '../src/shared/connections.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {savedKeyAccess} from '../src/main/saved-key.ts'
import {userFiles} from '../src/main/storage.ts'

function setup(t){
 const root=mkdtempSync(join(tmpdir(),'argus-saved-key-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 t.mock.timers.enable({apis:['setTimeout']})
 const files=userFiles(root)
 const storage={
   isEncryptionAvailable:()=>true,
   encryptString:key=>Buffer.from(key).reverse(),
   decryptString:bytes=>bytes.reverse().toString()
 }
 const clipboard={
   text:'previous',formats:['text/plain'],
   availableFormats:()=>[...clipboard.formats],
   writeText:text=>{clipboard.text=text},
   readText:()=>clipboard.text,
   clear:()=>{clipboard.text=''}
 }
 const keys=savedKeyAccess(files,storage,clipboard)
 const quotas=createQuotas(files,storage,async()=>new Response(null,{status:401}))
 return {files,storage,clipboard,quotas,...keys}
}

test('reveal and copy existing per-monitor files without modifying them or disclosing keys to the dashboard',t=>{
 const {files,storage,clipboard,access,quotas}=setup(t)
 for(const {id,auth} of monitors){
   if(auth!=='key')continue
   const key=id==='huggingface-org'?'hf_fixture':'synthetic-'+id
   const encrypted=storage.encryptString(id==='huggingface-org'?JSON.stringify({key,workspace:'fixture-org'}):
     isDashScope(id)?JSON.stringify({key,workspace:'llm-test'}):key)
   writeFileSync(files.path(id+'.key'),encrypted)
   assert.deepEqual(access({id,action:'reveal'}),{key})
   assert.notEqual(clipboard.text,key)
   assert.equal(access({id,action:'copy'}),'copied')
   assert.equal(clipboard.text,key)
   assert.deepEqual(readFileSync(files.path(id+'.key')),encrypted)
 }
 assert.doesNotMatch(JSON.stringify(quotas.status()),/synthetic-|hf_fixture|fixture-org/)
})

test('read the latest saved key after replacement or restart and honor removal even after a failed sync',async t=>{
 const {files,storage,clipboard,quotas}=setup(t)
 const id='openai-api'
 await quotas.save({id,key:'first'})
 const {access}=savedKeyAccess(files,storage,clipboard)
 assert.deepEqual(access({id,action:'reveal'}),{key:'first'})
 await quotas.save({id,key:'second'})
 assert.equal(access({id,action:'copy'}),'copied')
 assert.equal(clipboard.text,'second')
 await quotas.save({id,remove:true})
 assert.equal(access({id,action:'reveal'}),'failed')
 assert.equal(access({id,action:'copy'}),'failed')
})

test('reject invalid actions, unregistered paths, client accounts and decryption failures',t=>{
 const {files,storage,access,clipboard}=setup(t)
 for(const id of ['codex','harness','cursor','openai','unknown','go']){
   writeFileSync(files.path(id+'.key'),storage.encryptString('synthetic'))
 }
 for(const id of ['codex','harness','cursor','openai','unknown','./go','../go',['go'],null]){
   for(const action of ['reveal','copy'])assert.equal(access({id,action}),'failed')
 }
 for(const input of [undefined,'go',{}, {id:'go',action:'export'}])assert.equal(access(input),'failed')
 storage.decryptString=()=>{throw Error('private diagnostic')}
 for(const action of ['reveal','copy'])assert.equal(access({id:'go',action}),'failed')
 assert.equal(clipboard.text,'previous')
})

test('restart the 30 second timer on recopy, preserve later clipboard contents and clean up at exit',t=>{
 const {files,storage,clipboard,access,clearCopy}=setup(t)
 writeFileSync(files.path('go.key'),storage.encryptString('synthetic'))
 const copy=()=>assert.equal(access({id:'go',action:'copy'}),'copied')
 copy()
 t.mock.timers.tick(20000)
 copy()
 t.mock.timers.tick(29999)
 assert.equal(clipboard.text,'synthetic')
 t.mock.timers.tick(1)
 assert.equal(clipboard.text,'')
 copy()
 clipboard.text='later'
 t.mock.timers.tick(30000)
 assert.equal(clipboard.text,'later')
 copy()
 clipboard.formats.push('text/html')
 t.mock.timers.tick(30000)
 assert.equal(clipboard.text,'synthetic')
 copy()
 clearCopy()
 assert.equal(clipboard.text,'')
})

test('handle clipboard errors without returning a secret or losing scheduled cleanup',t=>{
 const {files,storage,clipboard,access}=setup(t)
 writeFileSync(files.path('go.key'),storage.encryptString('synthetic'))
 const copy=()=>access({id:'go',action:'copy'})
 const read=clipboard.readText
 clipboard.readText=()=>{throw Error('busy')}
 assert.equal(copy(),'failed')
 clipboard.readText=read
 t.mock.timers.tick(30000)
 assert.equal(clipboard.text,'')
 clipboard.writeText=()=>{throw Error('busy')}
 assert.equal(copy(),'failed')
})
