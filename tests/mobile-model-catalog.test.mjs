// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {parseCatalog} from '../src/main/catalog.ts'
import {compareModels, findModels, orderModels, orderOffers, suggestProviders} from '../src/mobile/model-catalog/catalog.ts'
import {labels} from '../src/mobile/model-catalog/labels.ts'
import {catalogHandler} from '../supabase/functions/model-catalog/handler.ts'
import {catalogJSON} from '../supabase/functions/model-catalog/json.ts'

const origin = 'https://mock.example.test'
const endpoint = origin + '/functions/v1/model-catalog'
const incoming = new Request(endpoint, {headers:{Authorization:'Bearer example', 'X-Private':'example'}})
const atlas = {
  id:'lab/atlas', name:'Sky Blue', limit:{context:128000,output:8192},
  cost:{input:0,output:1.25,cache_read:0,cache_write:0.000003}
}
const sample = {
  alpha:{id:'alpha', name:'Example Lab', models:{
    [atlas.id]:atlas, partial:{id:'partial', limit:{context:1.1,output:-5}, cost:{input:'0',output:0,cache_write:-1}},
    invalid:{id:'another'}
  }},
  beta:{id:'beta', models:{[atlas.id]:{id:atlas.id, limit:{context:127999}}}}
}

test('Public catalog accepts only fixed reads and does not forward request metadata or upstream settings', async () => {
  const calls = []
  const handler = catalogHandler(async (url, options) => {
    calls.push({url, options})
    return Response.json({...sample, other:{id:'mismatch'}, alpha:{
      ...sample.alpha, api:'private', env:['private'], models:{
        ...sample.alpha.models, [atlas.id]:{...atlas, provider:{url:'private'}, cost:{...atlas.cost, private:3}},
        unsafe:{id:'unsafe', name:{private:true}, cost:{input:{private:true}}}
      }
    }})
  })
  for (const [method,status] of [['POST',405],['DELETE',405],['OPTIONS',204]]) {
    assert.equal((await handler(new Request(endpoint,{method}))).status,status)
  }
  assert.equal((await handler(new Request(endpoint+'?url=https://example.test'))).status,400)
  assert.equal(calls.length,0)
  const response = await handler(incoming)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://models.dev/api.json')
  assert.deepEqual(Object.keys(calls[0].options).sort(),['credentials','redirect','signal'])
  assert.equal(calls[0].options.credentials,'omit')
  assert.equal(calls[0].options.redirect,'error')
  assert.ok(calls[0].options.signal instanceof AbortSignal)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*')
  assert.equal(response.headers.get('Access-Control-Allow-Credentials'),null)
  const data = await response.json()
  assert.doesNotMatch(JSON.stringify(data),/private|mismatch|another/)
  assert.deepEqual(data.providers.alpha.models.partial, {id:'partial',limit:{},cost:{output:0}})
  const providers = parseCatalog(data.providers)
  assert.deepEqual(providers.alpha.models[atlas.id],parseCatalog(sample).alpha.models[atlas.id])
  assert.deepEqual(providers.alpha.models.partial,parseCatalog(sample).alpha.models.partial)
})

test('Coalesce concurrent requests and expire the public response one hour after collection', async () => {
  let calls = 0, now = 1
  const handler = catalogHandler(async () => {
    calls++
    return calls === 2 ? Response.json({}) : Response.json(sample)
  },()=>now)
  const [a,b] = await Promise.all([handler(incoming),handler(incoming)])
  assert.deepEqual(await a.json(),await b.json())
  assert.equal(calls,1)
  now += 3599000
  const cached = await handler(incoming)
  assert.equal(cached.headers.get('Cache-Control'),'public, max-age=1')
  assert.equal((await cached.json()).at,1)
  now += 1000
  const failed = await handler(incoming)
  assert.equal(failed.status,502)
  assert.equal(failed.headers.get('Cache-Control'),'no-store')
  assert.equal((await (await handler(incoming)).json()).at,now)
  assert.equal(calls,3)
})

test('Reject malformed or excessive input and do not echo failure text', async () => {
  for (const response of [new Response('private'),new Response(null,{status:503}),Response.json([]),
    Response.json({x:{id:'x',models:{m:{id:'wrong'}}}})]) {
    const failure = await catalogHandler(async()=>response)(incoming)
    assert.equal(failure.status,502)
    assert.equal(await failure.text(),'')
  }
  let cancelled = false
  const chunk = new Uint8Array(1024*1024)
  const stream = new ReadableStream({pull(controller){controller.enqueue(chunk)},cancel(){cancelled=true}})
  await assert.rejects(catalogJSON(new Response(stream)),/too large/)
  assert.equal(cancelled,true)
})

test('Search model and provider names and IDs together and distinguish missing prices from zero', () => {
  const providers = parseCatalog(sample)
  const ids = (query='',provider='') =>
    findModels(providers,query,provider).map(row=>row.provider+'/'+row.model.id)
  const only = ['alpha/lab/atlas']
  assert.deepEqual(ids('  EXAMPLE   Blue '),only)
  assert.deepEqual(ids('ALPHA lab/ATLAS'),only)
  assert.deepEqual(ids('atlas','beta'),['beta/lab/atlas'])
  assert.deepEqual(ids('missing'),[])
  assert.deepEqual(suggestProviders(providers,'ex'),[{id:'alpha',name:'Example Lab'}])
  assert.deepEqual(suggestProviders(providers,'ALPHA'),[{id:'alpha',name:'Example Lab'}])
  assert.deepEqual(suggestProviders(providers,''),[])
  assert.deepEqual(Object.keys(labels.en),Object.keys(labels.zh))
  for (const text of Object.values(labels.zh)) assert.match(text,/\p{Script=Han}/u)
})

test('Rank exact models and providers ahead of unrelated listings without hiding alternatives', () => {
  const providers = parseCatalog({
    relay:{id:'relay',models:{first:{id:'first',name:'Relay Sky'}, second:{id:'second',name:'Sky Blue'}}},
    source:{id:'source',name:'Sky',models:{third:{id:'third',name:'Blue'}}},
    other:{id:'other',models:{sky:{id:'sky'}}}
  })
  const models = query => findModels(providers,query,'').map(item=>item.model.id)
  assert.deepEqual(models(''),['first','second','third','sky'])
  assert.deepEqual(models(' SKY '),['sky','third','second','first'])
  assert.deepEqual(models('Sky Blue'),['third','second'])
  assert.deepEqual(models('source Blue'),['third'])
  assert.deepEqual(models('sk'),['second','sky','first','third'])
})

test('A named provider and model surface together before resellers and model variants', () => {
  const providers = parseCatalog({
    relay:{id:'relay',models:{'sky-v1':{id:'sky-v1',name:'Sky V1'}}},
    sky:{id:'sky',models:{'sky-v1-mini':{id:'sky-v1-mini'},'sky-v1':{id:'sky-v1',name:'Sky V1'}}}
  })
  for (const query of ['Sky V1','sky-v1','Sky sky-v1']) {
    const [first] = findModels(providers,query,'')
    assert.equal(first.provider,'sky')
    assert.equal(first.model.id,'sky-v1')
  }
})

test('Compare matching names and known owner paths without merging dated or unrelated IDs', () => {
  const spec = {id:'nova-4', name:'Nova 4'}
  const providers = parseCatalog({
    lab:{id:'lab',models:{'nova-4':spec}},
    relay:{id:'relay',models:{
      'lab/nova-4':{id:'lab/nova-4',name:'NOVA-4'},
      'other/nova-4':{id:'other/nova-4',name:'Nova 4'},
      'nova-4-1201':{id:'nova-4-1201',name:'Nova 4'}
    }},
    dated:{id:'dated',models:{'nova-4':{...spec,name:'Nova 4 1201'}}}
  })
  const groups = compareModels(providers,'','')
  assert.equal(groups.length,4)
  assert.deepEqual(groups[0].offers.map(row=>row.provider),['lab','relay'])
  assert.equal(groups.find(row=>row.offers[0].model.id==='nova-4-1201').variant,'nova-4-1201')
  assert.equal(compareModels(providers,'nova','lab')[0].offers.length,1)
})

test('Preview a familiar publisher and gateway for each family regardless of feed order', () => {
  for (const [id,provider] of [
    ['kimi-k3','moonshotai'],['gpt-4o','openai'],['claude-sonnet-5','anthropic'],
    ['deepseek-v4-pro','deepseek'],['gemini-3.8-flash','google'],['glm-5.3','zai']
  ]) {
    const offers = ['first','vercel','openrouter',provider].map(key=>({
      provider:key,model:{id:key==='openrouter' ? provider+'/'+id : id,cost:{input:2,output:4}}
    }))
    const preview = rows=>orderOffers(rows,null).slice(0,2).map(row=>row.provider)
    assert.deepEqual(preview(offers),[provider,'openrouter'])
    assert.deepEqual(preview([...offers].reverse()),[provider,'openrouter'])
    assert.equal(offers[0].provider,'first')
  }
})

test('Only rank available, comparable offers and let manual price order override the preview', () => {
  const offer = (provider,input,output)=>({provider,model:{id:'kimi-k3',cost:{input,output}}})
  const rows = [offer('other',1,1),offer('moonshotai',2,4),offer('vercel',3,5),
    offer('openrouter',0,3),offer('moonshotai-cn',1,2)]
  const pair = (list,sort=null)=>orderOffers(list,sort).slice(0,2).map(row=>row.provider)
  assert.deepEqual(pair(rows),['moonshotai','openrouter'])
  assert.deepEqual(pair(rows,{field:'output',descending:false}),['other','moonshotai-cn'])
  assert.deepEqual(pair(rows,{field:'input',descending:true}),['vercel','moonshotai'])
  assert.deepEqual(pair(rows.slice(0,3)),['moonshotai','vercel'])
  assert.deepEqual(pair(rows.slice(2)),['openrouter','moonshotai-cn'])
  assert.deepEqual(pair([offer('openrouter',0),offer('moonshotai',2),rows[0],rows[2]]),['vercel','other'])
  assert.deepEqual(pair([offer('openai',2,4),offer('moonshotai-plan',3,4),...rows.slice(2,4)]),
    ['openrouter','vercel'])
  assert.deepEqual(pair([offer('z',3,4),offer('a',3,4),offer('b',3,4)]),['z','a'])
})

test('Fill preview slots with the latest complete pins, then use the existing provider order', () => {
  const offer = (provider,input,output)=>({provider,model:{id:'deepseek-demo',cost:{input,output}}})
  const list = [offer('other',1,2),offer('openrouter',2,3),offer('deepseek',3,4),
    offer('a',4,0),offer('b',0,5),offer('c',6,7),offer('partial',1),offer('unpriced')]
  const pins = new Map(['absent','unpriced','partial','b','c','a'].map((id,index)=>[id,index]))
  const preview = (rows,sort=null)=>orderOffers(rows,sort,pins).slice(0,2).map(row=>row.provider)
  assert.deepEqual(preview(list),['b','c'])
  assert.deepEqual(preview(list.filter(row=>row.provider!=='c')),['b','a'])
  assert.deepEqual(preview(list.slice(0,4)),['a','deepseek'])
  assert.deepEqual(preview(list.filter(row=>!['a','b','c'].includes(row.provider))),['deepseek','openrouter'])
  assert.deepEqual(preview(list,{field:'output',descending:false}),['a','other'])
  assert.deepEqual(preview(list,{field:'input',descending:true}),['c','a'])
  assert.deepEqual(preview(list),['b','c'])
  assert.equal(orderOffers(list,null,pins).length,list.length)
})

function preferenceClient(fetch) {
  const {outputFiles} = buildSync({
    entryPoints:['src/mobile/model-catalog/account-pins.ts'], platform:'browser', bundle:true,
    format:'cjs', write:false, define:{SERVICE:JSON.stringify(origin),PUBLIC_KEY:'"test-key"'}
  })
  const module = {}
  new Function('module','fetch',outputFiles[0].text)(module,fetch)
  return module.exports
}

const first = {owner:'alpha',access:'phone',expires:Date.now()+600000}
const second = {...first,access:'tablet'}
const another = {...first,access:'other',owner:'beta'}
const preference = 'arguslens_catalog_pins_v1'

test('Share ordered pins across sessions of one account and preserve remote edits', async () => {
  const profiles = {alpha:{color:'green'},beta:{}}
  let writes = 0
  const {accountPins} = preferenceClient(async (url,options)=>{
    assert.equal(url,origin+'/auth/v1/user')
    assert.equal(options.headers.apikey,'test-key')
    assert.equal(options.cache,'no-store')
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.ok(options.signal instanceof AbortSignal)
    const user = [first,second,another].find(session=>'Bearer '+session.access === options.headers.Authorization)
    const metadata = profiles[user.owner]
    if (options.method === 'PUT') {
      const body = JSON.parse(options.body)
      assert.deepEqual(Object.keys(body),['data'])
      assert.deepEqual(Object.keys(body.data),[preference])
      Object.assign(metadata,body.data)
      writes++
    } else {
      assert.equal(options.method,'GET')
      assert.equal(options.body,undefined)
    }
    return Response.json({id:user.owner,user_metadata:metadata})
  })
  const update = (session,change)=>accountPins(session,new AbortController().signal,change)
  assert.deepEqual(await update(second),[])
  assert.deepEqual(await update(first,{add:['a','b']}),['a','b'])
  assert.deepEqual(await update(second,{add:['c','a']}),['c','a','b'])
  assert.deepEqual(await update(first),['c','a','b'])
  assert.deepEqual(await update(another),[])
  await update(another,{add:['d']})
  assert.deepEqual(await update(second,{remove:'a'}),['c','b'])
  assert.deepEqual(await update(first,{remove:'a'}),['c','b'])
  assert.deepEqual(await update(second,{add:['b']}),['c','b'])
  assert.equal(writes,4)
  await update(first,{remove:'b'})
  assert.deepEqual(await update(second,{remove:'c'}),[])
  assert.deepEqual(profiles,{alpha:{color:'green',[preference]:[]},beta:{[preference]:['d']}})
})

test('Do not write after failed, stale, expired or malformed account reads', async ()=>{
  let calls = 0
  let reply
  const controller = new AbortController()
  const {accountPins,PinLimit} = preferenceClient(async (_,options)=>{
    calls++
    assert.equal(options.method,'GET')
    return reply()
  })
  const pin = (session=first,ids=['a'])=>accountPins(session,controller.signal,{add:ids})
  await assert.rejects(pin({...first,expires:Date.now()}),/expired/)
  assert.equal(calls,0)
  reply = ()=>new Response(null,{status:401})
  await assert.rejects(pin(),/unavailable/)
  reply = ()=>Response.json({id:'beta',user_metadata:{}})
  await assert.rejects(pin(),/changed/)
  for (const bad of [null, {}, 3, ['a',null], ['x\n']]) {
    reply = ()=>Response.json({id:'alpha',user_metadata:{[preference]:bad}})
    await assert.rejects(pin(),/Invalid/)
  }
  reply = ()=>Response.json({id:'alpha',user_metadata:{}})
  await assert.rejects(pin(first,['x'.repeat(512),'y'.repeat(512)]),PinLimit)
  reply = ()=>{controller.abort(); return Response.json({id:'alpha',user_metadata:{}})}
  await assert.rejects(pin(),{name:'AbortError'})
  await assert.rejects(pin(),{name:'AbortError'})
  assert.equal(calls,9)
})

test('Require confirmation and retry a lost write response without toggling twice', async ()=>{
  let mode = 'wrong'
  let writes = 0
  let metadata = {}
  const {accountPins} = preferenceClient(async (_,options)=>{
    if (options.method === 'PUT') {
      writes++
      if (mode === 'lost') {
        metadata = JSON.parse(options.body).data
        throw Error('network')
      }
    }
    return Response.json({id:'alpha',user_metadata:metadata})
  })
  const pin = ()=>accountPins(first,new AbortController().signal,{add:['a']})
  await assert.rejects(pin(),/Unconfirmed/)
  mode = 'lost'
  await assert.rejects(pin(),/network/)
  assert.deepEqual(await pin(),['a'])
  assert.equal(writes,2)
})

test('Sort prices numerically within a model and keep zero distinct from missing in both directions', () => {
  const offers = [[10,2],[2,10],[0,1],[undefined,3],[1,undefined]].map(([input,output])=>({provider:'other',model:{id:'nova',cost:{input,output}}}))
  const prices = (field,descending) => orderOffers(offers,{field,descending}).map(row=>row.model.cost[field])
  assert.deepEqual(prices('input',false),[0,1,2,10,undefined])
  assert.deepEqual(prices('output',true),[10,3,2,1,undefined])
  assert.deepEqual(orderOffers(offers,null),offers)
  const singles = offers.map(entry=>({offers:[entry]}))
  assert.equal(orderModels(singles,{field:'input',descending:true})[0],singles[0])
  assert.equal(orderModels(singles,{field:'input',descending:false})[0],singles[2])
  const mixed = [...singles,{offers}]
  assert.equal(orderModels(mixed,{field:'input',descending:false}),mixed)
})

test('Browser bundle retains the pure parser without desktop I/O and sends no session to the function', async () => {
  const bundle = buildSync({
    entryPoints:['src/mobile/model-catalog/catalog.ts'], platform:'browser', bundle:true, format:'cjs',
    define:{SERVICE:JSON.stringify(origin)}, write:false, metafile:true
  })
  const code = bundle.outputFiles[0].text
  assert.doesNotMatch(code,/node:|electron|Buffer\.concat|models-dev\.json|models\.dev\/api\.json|userFiles/)
  assert.ok(Object.hasOwn(bundle.metafile.inputs,'src/main/catalog.ts'))
  let response
  const module = {}
  const request = async (url, options) => {
    assert.equal(url,endpoint)
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers,undefined)
    assert.ok(options.signal instanceof AbortSignal)
    return response
  }
  new Function('module','fetch',code)(module,request)
  const read = () => module.exports.loadCatalog(new AbortController().signal)
  for (const at of [null,0,-1,1.3,Date.now()+3600000]) {
    response = Response.json({at,providers:sample})
    await assert.rejects(read(),/timestamp/)
  }
  response = Response.json({at:1,providers:{}})
  await assert.rejects(read(),/Empty catalog/)
  response = Response.json({at:1,providers:sample})
  assert.deepEqual((await read()).providers,parseCatalog(sample))
})
