// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {meter} from '../src/main/adapters.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {connectionState,directory,monitors} from '../src/shared/connections.ts'

const kimi={code:0,status:true,data:{available_balance:4.25,cash_balance:-2,voucher_balance:4.25}}
const key={limit:10,limit_remaining:3.25,limit_reset:'weekly',usage:120.75,label:'private'}
const gateway={balance:'0.00',total_used:'83.20',token_pass:{remaining:'100'}}
const examples={
  openrouter:['https://openrouter.ai/api/v1/key',{data:key}],
  'moonshotai-cn':['https://api.moonshot.cn/v1/users/me/balance',kimi],
  moonshotai:['https://api.moonshot.ai/v1/users/me/balance',kimi],
  vercel:['https://ai-gateway.vercel.sh/v1/credits',gateway]
}

test('keep per-key limits separate from lifetime spend, account credits and other budgets',()=>{
  const parse=fields=>meter('openrouter',{data:{...key,...fields}})
  assert.deepEqual(parse({total_credits:500,effective_budget:{remaining_usd:1}}),{
    rows:[{currency:'USD',value:3.25,cap:10,window:'weekly',spent:120.75,effective:1,daily:undefined,weekly:undefined,monthly:undefined,freeRequests:undefined}],left:true
  })
  assert.equal(parse({limit_remaining:0}).left,false)
  assert.equal(parse({limit_reset:null}).rows[0].window,'allTime')
  const unlimited=parse({limit:null,limit_remaining:null,limit_reset:null,usage:0})
  assert.deepEqual(unlimited,{rows:[{currency:'USD',value:null,spent:0,effective:undefined,daily:undefined,weekly:undefined,monthly:undefined,freeRequests:undefined}],left:null})
  assert.equal(connectionState(monitors.find(m=>m.id==='openrouter'),true,unlimited),'connected')
  for(const data of [{limit_remaining:null},{limit:null},{limit_remaining:11},{limit_reset:'unknown'},
    {usage:null},{usage:-1},{usage:Infinity},{limit_remaining:'0'},{limit_remaining:undefined}]){
    assert.throws(()=>parse(data))
  }
})

test('use the reported Kimi balance even when cash is negative and enforce regional currencies',()=>{
  for(const [id,currency] of [['moonshotai-cn','CNY'],['moonshotai','USD']]){
    assert.deepEqual(meter(id,kimi),{rows:[{currency,value:4.25,cash:-2,voucher:4.25}],left:true})
    assert.equal(meter(id,{...kimi,data:{available_balance:0,cash_balance:-1,voucher_balance:0}}).left,false)
    for(const invalid of [{code:1},{status:false},{data:{}},{data:{...kimi.data,voucher_balance:-1}},
      {data:{...kimi.data,available_balance:null}},{data:{...kimi.data,cash_balance:NaN}}]){
      assert.throws(()=>meter(id,{...kimi,...invalid}))
    }
  }
})

test('keep team credits independent of Token Pass and lifetime spend',()=>{
  assert.deepEqual(meter('vercel',gateway),{rows:[{currency:'USD',value:0,spent:83.2}],left:false})
  assert.equal(meter('vercel',{...gateway,balance:'0.000001'}).left,true)
  for(const balance of [null,false,'',' ','1 USD','0x10','1e2','Infinity','9'.repeat(400)]){
    assert.throws(()=>meter('vercel',{...gateway,balance}))
  }
  assert.throws(()=>meter('vercel',{balance:'3'}))
})

test('use only local endpoints and separate key files through save, refresh, failure and removal',async t=>{
  const root=mkdtempSync(join(tmpdir(),'lens-monitors-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const files=userFiles(root)
  const storage={
    isEncryptionAvailable:()=>true,
    encryptString:key=>Buffer.from(key).reverse(),
    decryptString:bytes=>bytes.reverse().toString()
  }
  const calls=[]
  let failure,cliCalls=0
  const quotas=createQuotas(files,storage,async(url,options)=>{
    if(url==='https://openrouter.ai/api/v1/credits')return new Response(null,{status:403})
    calls.push({url,options})
    const [,response]=Object.values(examples).find(([endpoint])=>endpoint===url)
    return failure??Response.json(response)
  },{codex:async()=>{cliCalls++;return {rateLimits:{primary:{usedPercent:30}}}}})
  const find=id=>quotas.status().meters.find(m=>m.id===id)
  const catalog={openrouter:{id:'openrouter',name:'Fake',api:'https://invalid.example',models:{}},
    other:{id:'other',name:'OpenRouter',auth:'key',models:{}}}
  const entries=directory({history:[],plugin:[],configuration:[],warnings:[]},catalog)
  assert.equal(entries.find(e=>e.provider==='other').monitor,undefined)
  assert.equal(entries.find(e=>e.provider==='openrouter').name,'OpenRouter')
  for(const id of ['other','../go','constructor','siliconflow']){
    assert.equal(await quotas.save({id,key:'fixture-secret'}),'failed')
    assert.equal(await quotas.refresh(id),'failed')
  }
  assert.equal(calls.length,0)
  for(const [id,[endpoint]] of Object.entries(examples)){
    assert.equal(find(id),undefined)
    const key='fixture-secret-'+id
    assert.equal(await quotas.save({id,key,url:'https://invalid.example'}),'saved')
    assert.equal(calls.length,1)
    const {url,options}=calls.pop()
    assert.equal(url,endpoint)
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.ok(options.signal instanceof AbortSignal)
    assert.deepEqual(options.headers,{Authorization:'Bearer '+key})
    assert.equal(quotas.status().savedKeys[id],true)
    assert.notEqual(readFileSync(files.path(id+'.key'),'utf8'),key)
    assert.ok(find(id).rows.length)
    assert.doesNotMatch(JSON.stringify(quotas.status()),/private|fixture-secret/)
  }
  await quotas.syncRouting()
  assert.equal(calls.length,0)
  assert.equal(cliCalls,1)
  await Promise.all([quotas.sync(),quotas.sync()])
  assert.equal(calls.length,4)
  assert.equal(cliCalls,2)
  calls.length=0
  for(failure of [new Response('private',{status:403}),Response.json({error:'private'}),new Response('bad')]){
    await quotas.refresh('openrouter')
    assert.equal(find('openrouter').error,failure.status===403?'permissionDenied':'invalidReading')
    assert.equal(find('openrouter').left,null)
    assert.equal(find('openrouter').rows,undefined)
    assert.doesNotMatch(JSON.stringify(files.get('openrouter.meter')),/private|fixture-secret/)
  }
  failure=undefined
  assert.equal(await quotas.save({id:'openrouter',key:'replacement'}),'saved')
  assert.equal(calls.at(-1).options.headers.Authorization,'Bearer replacement')
  assert.ok(find('openrouter').left)
  assert.equal(await quotas.save({id:'openrouter',remove:true}),'saved')
  assert.equal(calls.length,4)
  assert.equal(existsSync(files.path('openrouter.key')),false)
  assert.equal(find('openrouter'),undefined)
  assert.ok(find('moonshotai').left)
})
