// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createCatalog,parseCatalog} from '../src/main/catalog.ts'
import {userFiles} from '../src/main/storage.ts'
import {adapters,meter} from '../src/main/adapters.ts'
import {directory,keyChange,matchesModel,matchesProvider,monitors} from '../src/shared/connections.ts'

const model={
  id:'lab/model',name:'Alpha Vision',reasoning:true,tool_call:false,
  limit:{context:128000,output:8192},cost:{input:0,output:0.00004},
  modalities:{input:['text','image'],output:['text']}
}
function provider(id){
  return {id,name:'Remote Name',api:'https://invalid.example',env:['ignored'],auth:'key',
    models:{[model.id]:{...model,provider:{api:'ignored'}},partial:{
      id:'partial',tool_call:'false',reasoning:null,limit:{context:-1,output:1.2},
      cost:{input:-1,output:'0'},modalities:{input:[null]}
    }}}
}
const sample={openai:provider('openai'),external:provider('external')}
const day=86400000
function temporaryFiles(t){
  const root=mkdtempSync(join(tmpdir(),'lens-catalog-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return userFiles(root)
}

test('retain display metadata only and distinguish free, unsupported and unknown',()=>{
  const providers=parseCatalog({...sample,broken:null,mismatch:provider('another')})
  assert.deepEqual(Object.keys(providers),['openai','external'])
  assert.deepEqual(providers.openai.models[model.id],model)
  assert.deepEqual(JSON.parse(JSON.stringify(providers.external.models.partial)),{
    id:'partial',limit:{},cost:{},modalities:{}
  })
  assert.doesNotMatch(JSON.stringify(providers),/ignored|invalid\.example|auth/)
  for(const value of [null,[],{},'invalid',{x:{id:'x',models:{y:{id:'z'}}}}]){
    assert.throws(()=>parseCatalog(value))
  }
})

test('merge only exact IDs, retain local evidence and keep monitors independent of catalog names',()=>{
  const ref={provider:'openai',model:model.id}
  const entries=directory({history:[ref,ref],configuration:[ref,{provider:'custom'}],
    plugin:[{...ref,model:'local'}],warnings:[]},parseCatalog(sample))
  const find=id=>entries.find(e=>e.provider===id)
  const account=find('openai')
  assert.equal(account.models.size,3)
  assert.equal(account.name,'Codex')
  assert.equal(account.monitor.auth,'cli')
  assert.equal(account.online,true)
  assert.equal(matchesProvider(account,'remote name'),true)
  assert.equal(matchesProvider(account,'openai'),true)
  const listed=account.models.get(model.id)
  assert.deepEqual([...listed.sources],['configuration','history'])
  assert.equal(matchesModel(listed,'lab/'),true)
  assert.equal(matchesModel(listed,'vision'),true)
  assert.equal(account.models.get('local').info,undefined)
  assert.equal(find('external').models.get(model.id).sources.size,0)
  assert.equal(find('external').monitor,undefined)
  assert.equal(find('custom').online,false)
  assert.equal(keyChange({id:'external',key:'synthetic'}),undefined)
  assert.equal(keyChange({id:'openai',key:'synthetic'}),undefined)
  assert.throws(()=>meter('external',{balance_infos:[{}]}))
  assert.deepEqual(Object.keys(adapters).sort(),monitors.map(m=>m.id).sort())
  for(const m of monitors){
    const adapter=adapters[m.id]
    if(m.auth==='key')assert.match(adapter.url,/^https:\/\//)
    else if(m.id==='kimi-code')assert.equal(adapter.cn,'https://api.kimi.com/coding/v1')
    else if(m.auth==='client')assert.equal(adapter.client,m.id)
    else if(m.auth==='desktop'){
      assert.equal(m.id,'harness')
      for(const url of [adapter.wallet,adapter.profile])assert.equal(new URL(url).origin,'https://platform.deepseek.com')
    }else assert.equal(adapter.command,'codex')
  }
})

test('coalesce updates, reuse the sanitized cache for a day and allow manual refresh',async t=>{
  const files=temporaryFiles(t)
  let calls=0,now=day
  const request=async(url,options)=>{
    calls++
    assert.equal(url,'https://models.dev/api.json')
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.headers,undefined)
    assert.ok(options.signal instanceof AbortSignal)
    return Response.json(sample)
  }
  const catalog=createCatalog(files,request,()=>now)
  const first=catalog.refresh()
  assert.equal(catalog.status().updating,true)
  await Promise.all([first,catalog.refresh(),catalog.refresh(true)])
  assert.equal(calls,1)
  assert.deepEqual(catalog.status(),{at:day,failed:false,updating:false})
  assert.doesNotMatch(JSON.stringify(files.get('models-dev.json')),/ignored|invalid\.example/)
  const reopened=createCatalog(files,request,()=>now)
  assert.deepEqual(reopened.read(),catalog.read())
  now+=day-1
  await reopened.refresh()
  assert.equal(calls,1)
  now++
  await reopened.refresh()
  await reopened.refresh(true)
  assert.equal(calls,3)
})

test('keep the last good snapshot after network, validation and storage failures',async t=>{
  const files=temporaryFiles(t)
  let request=()=>Response.json(sample)
  let now=day
  const catalog=createCatalog(files,async()=>request(),()=>now)
  const good=await catalog.refresh()
  now+=day
  for(request of [()=>{throw Error('offline')},()=>new Response('bad'),()=>Response.json({}),
    ()=>new Response(null,{status:503}),()=>new Response(new Uint8Array(24*1024*1024+1))]){
    assert.equal(await catalog.refresh(),good)
    assert.deepEqual(catalog.status(),{at:day,failed:true,updating:false})
    assert.deepEqual(createCatalog(files).read(),good)
  }
  const readOnly=createCatalog({...files,put(){throw Error('Disk full')}},async()=>Response.json(sample),()=>now)
  assert.deepEqual(await readOnly.refresh(),good)
  assert.equal(readOnly.status().failed,true)
  request=()=>Response.json(sample)
  assert.equal((await catalog.refresh()).at,now)
  assert.equal(catalog.status().failed,false)
})

test('ignore corrupt and future caches and recover from an offline first run',async t=>{
  const files=temporaryFiles(t)
  for(const text of ['{',JSON.stringify({at:day+1,providers:sample}),JSON.stringify({at:1,providers:{}})]){
    writeFileSync(files.path('models-dev.json'),text)
    const catalog=createCatalog(files,async()=>{throw Error('offline')},()=>day)
    assert.deepEqual(await catalog.refresh(),{at:0,providers:{}})
    assert.equal(catalog.status().failed,true)
  }
  const recovered=createCatalog(files,async()=>Response.json(sample),()=>day)
  assert.equal((await recovered.refresh()).at,day)
})
