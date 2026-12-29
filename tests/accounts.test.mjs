// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accountModels,directory,keyChange,monitors,matchesProvider} from '../src/shared/connections.ts'
import {adapters,meter} from '../src/main/adapters.ts'
import {savedKeyAccess} from '../src/main/saved-key.ts'
import {queryAccount} from '../src/main/account-query.ts'
import {showReading} from '../src/renderer/quota-view.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {translate} from '../src/shared/i18n.ts'

const key='synthetic-test-secret'
const discovery={history:[{provider:'openai',model:'example'}],configuration:[],plugin:[],warnings:[]}
const list={data:[{id:'alpha',owner:key},{id:'alpha'},{id:'beta'}]}
const router={data:{usage:20,usage_daily:0,usage_weekly:2,usage_monthly:8,limit:10,
  limit_remaining:2,limit_reset:'monthly',effective_budget:{remaining_usd:1},
  free_model_daily_requests:{remaining:0},label:key}}
const kimi={code:0,status:true,data:{available_balance:3,cash_balance:-1,voucher_balance:3}}
const glm={code:200,success:true,data:{limits:[
  {type:'TOKENS_LIMIT',unit:3,number:5,percentage:40,nextResetTime:1893456000000},
  {type:'TOKENS_LIMIT',unit:6,number:1,percentage:97},
  {type:'TIME_LIMIT',unit:5,number:1,percentage:1},
  {type:'UNKNOWN',percentage:100}
]}}
const pool={model_name:'general',current_interval_status:1,current_interval_used_percent:'12.5%',
  end_time:1893456000000,current_weekly_status:2,current_weekly_used_percent:'99%'}
const plan=changes=>({base_resp:{status_code:0},model_remains:[{...pool,...changes}]})
const zen={opencode:{id:'opencode',name:key,models:{alpha:{id:'alpha',api:key}}},
  'opencode-go':{models:{hidden:{id:'hidden'}}}}

test('keep OpenAI API and Codex separate with shared discovery and unique selectors',()=>{
  const entries=directory(discovery)
  assert.equal(new Set(entries.map(e=>e.uid)).size,entries.length)
  const openai=entries.filter(e=>e.provider==='openai')
  assert.deepEqual(openai.map(e=>e.monitor.id),['codex','openai-api'])
  assert.ok(openai.every(e=>e.models.has('example')))
  const models=accountModels(openai[1].models,['example','api-only'])
  assert.equal(models.get('example').visible,true)
  assert.ok(models.get('example').sources.has('history'))
  assert.equal(openai[0].models.get('example').visible,undefined)
  assert.equal(openai[0].models.has('api-only'),false)
  for(const id of ['codex','openai','../openai-api','constructor','__proto__']){
    assert.equal(keyChange({id,key}),undefined)
  }
  assert.equal(keyChange({id:'zen',key:'bad\r\nheader'}),undefined)
  for(const monitor of monitors)for(const lang of ['en','zh'])assert.ok(translate(lang,monitor.metric))
})

test('query registered HTTPS endpoints with key headers and no redirects or inference',async()=>{
  const fixtures=[
    ['zen','opencode.ai/console/api/v1/models',zen],
    ['openai-api','api.openai.com/v1/models',list],
    ['anthropic','api.anthropic.com/v1/models?limit=1000',list,{'x-api-key':key,'anthropic-version':'2023-06-01'}],
    ['gemini','generativelanguage.googleapis.com/v1beta/models?pageSize=1000',{models:[{name:'models/alpha'}]}, {'x-goog-api-key':key}],
    ['moonshotai','api.moonshot.ai/v1/users/me/balance',kimi],
    ['moonshotai-cn','api.moonshot.cn/v1/users/me/balance',kimi],
    ['zhipuai-coding-plan','open.bigmodel.cn/api/monitor/usage/quota/limit',glm,{Authorization:key}],
    ['zai-coding-plan','api.z.ai/api/monitor/usage/quota/limit',glm,{Authorization:key}],
    ['minimax-cn-coding-plan','api.minimax.cn/backend/account/token_plan/remains_percent',plan()],
    ['minimax-coding-plan','api.minimax.io/backend/account/token_plan/remains_percent',plan()],
    ['minimax-cn','api.minimax.cn/v1/models',list],
    ['minimax','api.minimax.io/v1/models',list]
  ]
  for(const [id,path,data,headers={Authorization:'Bearer '+key}] of fixtures){
    let calls=0
    const result=await queryAccount(id,key,async(url,options)=>{
      calls++
      assert.equal(url,'https://'+path)
      assert.equal(options.method,'GET')
      assert.equal(options.redirect,'error')
      assert.equal(options.credentials,'omit')
      assert.ok(options.signal instanceof AbortSignal)
      assert.equal(options.body,undefined)
      assert.deepEqual(options.headers,headers)
      return Response.json(data)
    })
    assert.equal(calls,1)
    assert.ok(!JSON.stringify(result).includes(key))
  }
})

test('distinguish visible models, empty access and malformed replies',()=>{
  assert.deepEqual(meter('zen',zen).rows[0].models,['alpha'])
  assert.deepEqual(meter('openai-api',list).rows[0].models,['alpha','beta'])
  assert.deepEqual(meter('anthropic',{data:[],has_more:true}),{left:null,rows:[{models:[],partial:true}]})
  assert.deepEqual(meter('gemini',{models:[{name:'models/a'}],nextPageToken:key}).rows,[{models:['a'],partial:true}])
  assert.throws(()=>meter('zen',{data:[]}))
  assert.throws(()=>meter('openai-api',{data:[{}]}))
  assert.throws(()=>meter('gemini',{models:[{name:'bad'}]}))
  assert.throws(()=>meter('minimax',{data:[],base_resp:{status_code:1003}}))
})

test('report only the matching region, currency and documented subscription windows',()=>{
  assert.deepEqual(meter('moonshotai-cn',kimi),{left:true,rows:[{currency:'CNY',value:3,cash:-1,voucher:3}]})
  assert.equal(meter('moonshotai',kimi).rows[0].currency,'USD')
  assert.equal(meter('moonshotai',{code:0,status:true,data:{available_balance:0,cash_balance:0,voucher_balance:0}}).left,false)
  assert.throws(()=>meter('moonshotai',{...kimi,status:false}))
  assert.throws(()=>meter('moonshotai',{code:0,data:{}}))
  const limits=meter('zai-coding-plan',glm)
  assert.deepEqual(limits.rows.map(r=>[r.period,r.value]),[['hours',60],['weekly',3],['mcpQuota',99]])
  assert.equal(limits.left,3)
  assert.throws(()=>meter('zai-coding-plan',{data:{limits:[]}}))
  assert.throws(()=>meter('zai-coding-plan',{data:{limits:[{type:'TOKENS_LIMIT',unit:6,percentage:101}]}}))
  const mini=data=>meter('minimax-coding-plan',data)
  assert.equal(mini(plan()).left,0)
  assert.equal(mini(plan({current_weekly_status:3})).left,87.5)
  assert.equal(mini(plan({current_weekly_status:3,current_interval_status:3})).left,null)
  assert.throws(()=>mini(plan({current_interval_used_percent:'bad'})))
  assert.throws(()=>mini({base_resp:{status_code:1003}}),{code:'permissionDenied'})
  assert.throws(()=>mini({base_resp:{status_code:1016}}),{code:'invalidKey'})
})

test('keep OpenRouter spend, key caps, effective budget and account credits independent',async()=>{
  const calls=[]
  const result=await queryAccount('openrouter',key,async(url,options)=>{
    calls.push([url,options.headers.Authorization,options.redirect,options.method])
    return Response.json(calls.length===1?router:{data:{total_credits:20,total_usage:19.9}})
  })
  assert.deepEqual(calls,['key','credits'].map(path=>['https://openrouter.ai/api/v1/'+path,'Bearer '+key,'error','GET']))
  assert.deepEqual(result.account,{balance:0.1,spent:19.9})
  assert.deepEqual(result.rows,[{currency:'USD',spent:20,cap:10,value:2,window:'monthly',effective:1,freeRequests:0,daily:0,weekly:2,monthly:8}])
  assert.equal(meter('openrouter',{data:{usage:0,limit:null,limit_remaining:null}}).rows[0].value,null)
  assert.throws(()=>meter('openrouter',{data:{usage:'0',limit:10}}))
  assert.throws(()=>meter('openrouter',{data:{usage:0,limit:1,limit_remaining:2}}))
})

function setup(t,request){
  const root=mkdtempSync(join(tmpdir(),'lens-accounts-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const files=userFiles(root)
  const storage={isEncryptionAvailable:()=>true,encryptString:k=>Buffer.from(k).reverse(),
    decryptString:bytes=>bytes.reverse().toString()}
  const cli=async()=>({rateLimits:{primary:{usedPercent:30}}})
  const quotas=createQuotas(files,storage,request,{codex:cli})
  return {files,...quotas,get:id=>quotas.status().meters.find(m=>m.id===id)}
}

test('skip missing keys, separate manual checks from timers and isolate routing',async t=>{
  const calls=[]
  const q=setup(t,async url=>{
    calls.push(url)
    if(url.endsWith('/credits'))return new Response(key,{status:403})
    return Response.json(url.endsWith('/key')?router:zen)
  })
  await q.sync()
  assert.deepEqual(q.status().meters.map(m=>m.id),['go','codex'])
  assert.equal(await q.refresh('https://invalid.example'),'failed')
  assert.equal(await q.save({id:'../zen',key}),'failed')
  assert.deepEqual(calls,[])
  await q.save({id:'zen',key})
  await q.save({id:'openrouter',key})
  assert.equal(q.get('openrouter').creditError,'permissionDenied')
  assert.equal(q.get('openrouter').rows[0].value,2)
  assert.equal(q.get('codex').left,70)
  assert.ok(!JSON.stringify(q.status()).includes(key))
  calls.length=0
  await q.sync('routing')
  assert.deepEqual(calls,[])
  await Promise.all([q.sync('timer'),q.sync('timer')])
  assert.deepEqual(calls,[adapters.openrouter.url])
  await q.refresh('zen')
  assert.equal(calls.at(-1),adapters.zen.url)
  await q.refresh('openrouter')
  assert.ok(calls.at(-1).endsWith('/credits'))
  await q.save({id:'zen',remove:true})
  assert.equal(q.get('zen'),undefined)
  assert.ok(!existsSync(q.files.path('zen.key'))&&!existsSync(q.files.path('zen.meter')))
})

test('discard failed responses, oversized bodies, reflected keys and prior readings',async t=>{
  let reply=()=>Response.json(list)
  const q=setup(t,async()=>reply())
  await q.save({id:'openai-api',key})
  assert.equal(q.get('openai-api').rows[0].models.length,2)
  for(const [code,response] of [
    ['invalidKey',()=>new Response(key,{status:401})],
    ['permissionDenied',()=>new Response(key,{status:403})],
    ['tooManyChecks',()=>new Response(key,{status:429})],
    ['checkKey',()=>Response.redirect('https://invalid.example')],
    ['checkKey',()=>{throw Error(key)}],
    ['invalidReading',()=>Response.json({data:[{id:key}]})],
    ['invalidReading',()=>new Response(new Uint8Array(8*1024*1024+1))],
    ['invalidReading',()=>new Response('unexpected')]
  ]){
    reply=response
    await q.refresh('openai-api')
    const result=q.get('openai-api')
    assert.equal(result.error,code)
    assert.equal(result.left,null)
    assert.equal(result.rows,undefined)
    assert.ok(!JSON.stringify(q.status()).includes(key))
    for(const lang of ['en','zh'])assert.ok(translate(lang,code))
  }
})

test('persist exclusions independently and discard a late CLI response across pause and resume',async t=>{
  const calls=[]
  const q=setup(t,async url=>{calls.push(url);return Response.json(list)})
  await q.save({id:'openai-api',key})
  const change=(id,state)=>q.monitoring({uid:'monitor:'+id,state})
  const deferred=Promise.withResolvers()
  let checks=0
  const restart=()=>createQuotas(q.files,{},()=>assert.fail(),{codex:()=>{checks++;return deferred.promise}})
  const old=restart().syncRouting()
  assert.equal(change('codex','monitorPaused'),'monitorUpdated')
  assert.equal(change('../bad','monitorPaused'),'failed')
  assert.equal(change('codex','enabled'),'failed')
  assert.equal(await q.refresh('codex'),'failed')
  assert.equal(q.get('codex'),undefined)
  assert.equal(q.files.get('codex.meter').left,null)
  await q.sync()
  assert.equal(calls.length,2)
  const next=restart()
  await next.syncRouting()
  await next.sync('timer')
  assert.equal(checks,1)
  assert.equal(next.status().excluded['monitor:codex'],'monitorPaused')
  change('codex','restore')
  deferred.resolve({rateLimits:{primary:{usedPercent:10}}})
  await old
  assert.equal(q.get('codex').rows,undefined)
  await next.syncRouting()
  assert.equal(q.get('codex').left,90)
  change('openai-api','monitorPaused')
  await q.refresh()
  assert.equal(calls.length,2)
  assert.equal(q.get('openai-api'),undefined)
  assert.ok(existsSync(q.files.path('openai-api.key')))
  change('openai-api','restore')
  await q.refresh('openai-api')
  assert.equal(calls.length,3)
})

test('ignore local detections without creating a credential or initiating login on restore',async t=>{
  const q=setup(t,()=>assert.fail())
  let reads=0
  const create=()=>createQuotas(q.files,{},()=>assert.fail(),{clients:{},cursor:async()=>{
    reads++
    return {notice:'cachedAccount'}
  }})
  for(const uid of ['monitor:cursor','provider:local','monitor:zen']){
    assert.equal(q.monitoring({uid,state:'monitorIgnored'}),'monitorUpdated')
  }
  const restarted=create()
  await restarted.sync('startup','cursor')
  assert.equal(reads,0)
  assert.equal(restarted.status().excluded['provider:local'],'monitorIgnored')
  for(const uid of Object.keys(restarted.status().excluded))restarted.monitoring({uid,state:'restore'})
  assert.equal(reads,0)
  assert.equal(restarted.status().savedKeys.zen,false)
  await restarted.refresh('cursor')
  assert.equal(reads,1)
})

test('pause between OpenRouter requests prevents the follow-up credit check',async t=>{
  let calls=0
  const q=setup(t,async()=>{
    calls++
    q.monitoring({uid:'monitor:openrouter',state:'monitorPaused'})
    return Response.json(router)
  })
  await q.save({id:'openrouter',key})
  assert.equal(calls,1)
  assert.equal(q.get('openrouter'),undefined)
})

test('show configured or previously connected accounts without discovery placeholders',()=>{
  for(const meter of [{id:'go',error:'noKey'},{id:'codex'},{id:'codex',error:'codexSignedOut'},
    {id:'codex',error:'codexUnavailable'},{id:'cursor',notice:'cachedAccount',cursorEnabled:false},
    {id:'claude-code',notice:'statusLineWaiting'},{id:'harness',error:'harnessSignedOut'}]){
    assert.equal(showReading(meter,false),false)
  }
  assert.equal(showReading({id:'go',error:'invalidKey'},true),true)
  assert.equal(showReading({id:'cursor',cursorEnabled:true,error:'cursorExpired'},false),true)
  assert.equal(showReading({id:'codex',error:'codexUnavailable',previouslyConnected:true},false),true)
  assert.equal(showReading({id:'codex',error:'invalidReading',codexStep:'account/rateLimits/read'},false),true)
})

const workspace='llm-example123'
const quota={workspace_id:workspace,model:'qwen-plus',model_limit:{request_limit:30,request_limit_period:60},
  workspace_limit:{usage_limit:10000,usage_limit_field:'total_tokens',usage_limit_period:6}}
const limits=(quotas=[quota],page_no=1,total=quotas.length)=>({success:true,output:{quotas,page_no,total}})

test('DashScope queries only the selected workspace and keeps rate ceilings distinct from balances',async()=>{
  const entries=directory(discovery)
  // Localized names for Bailian, Tongyi Qianwen and Qianwen.
  for(const alias of ['qwen','dashscope','\u767e\u70bc','\u901a\u4e49\u5343\u95ee','\u5343\u95ee']){
    assert.deepEqual(entries.filter(e=>matchesProvider(e,alias)).map(e=>e.monitor.id),
      alias==='\u767e\u70bc'?['bailian','qwen-cn','qwen-sg']:['qwen-cn','qwen-sg'])
  }
  for(const [id,region] of [['qwen-cn','cn-beijing'],['qwen-sg','ap-southeast-1']]){
    let page=0
    const result=await queryAccount(id,key,async(url,options)=>{
      page++
      assert.equal(url,'https://'+workspace+'.'+region+'.maas.aliyuncs.com/api/v1/models/limits?page_no='+page+'&page_size=100')
      assert.equal(options.method,'GET')
      assert.equal(options.redirect,'error')
      assert.equal(options.credentials,'omit')
      assert.equal(options.headers.Authorization,'Bearer '+key)
      return Response.json(limits([{...quota,model:'qwen-'+page,private:key}],page,2))
    },true,workspace)
    assert.equal(page,2)
    assert.equal(result.left,null)
    assert.deepEqual(result.rows[0].models,['qwen-1','qwen-2'])
    assert.deepEqual(result.rows[0].limits[0],{account:[{amount:30,period:60,unit:'requests'}],
      workspace:[{amount:10000,period:6,unit:'tokens'}]})
    assert.doesNotMatch(JSON.stringify(result),/synthetic-test|llm-example|balance|remaining/)
  }
})

test('reject malformed workspaces, plan keys and mismatched DashScope responses',async()=>{
  const id='qwen-cn'
  for(const invalid of ['','llm-','llm-x.bad','llm-x/','llm-x@host','https://example.org',undefined]){
    assert.equal(keyChange({id,key,workspace:invalid}),undefined)
    await assert.rejects(queryAccount(id,key,()=>assert.fail(),true,invalid),{code:'checkKey'})
  }
  assert.equal(keyChange({id,workspace,key:'sk-sp-example'}),undefined)
  for(const data of [{success:false},limits([{...quota,workspace_id:'llm-other'}]),limits([quota,quota]),
    limits([{...quota,model:key}]),limits([{...quota,model_limit:{request_limit:1,request_limit_period:0}}])]){
    await assert.rejects(queryAccount(id,key,async()=>Response.json(data),true,workspace),{code:'invalidReading'})
  }
})

test('DashScope stores the key and workspace together and never reveals workspace metadata as the key',async t=>{
  const id='qwen-sg'
  let calls=0
  const q=setup(t,async()=>{calls++;return Response.json(limits())})
  const access=savedKeyAccess(q.files,{decryptString:b=>b.reverse().toString()},{}).access
  assert.equal(await q.save({id,key,workspace}),'saved')
  assert.equal(q.get(id).rows[0].models[0],'qwen-plus')
  assert.deepEqual(access({id,action:'reveal'}),{key})
  await q.sync('timer')
  assert.equal(calls,1)
  await q.refresh(id)
  assert.equal(calls,2)
  assert.equal(await q.save({id,remove:true}),'saved')
  assert.equal(q.get(id),undefined)
  assert.equal(access({id,action:'reveal'}),'failed')
})
