// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {providerRead} from '../supabase/functions/provider-read/handler.ts'
import {connection} from '../src/mobile/direct/client.ts'
import {checkAvailability} from '../src/mobile/direct/availability.ts'

const origin = 'https://mobile.example'
const url = 'https://backend.example'
const owner = randomUUID(), session = randomUUID(), team = randomUUID()
const app = {slug:'sample-app',client:'sample-client'}
const goKey = 'oc_sk_'+'a'.repeat(36), xKey = 'xai-'+'b'.repeat(36)
const client = {go:{provider:'go',key:goKey,action:'connect'},xai:{provider:'xai',key:xKey,action:'connect'}}
const permission = 'team-token:endpoint:ListPrepaidBalanceChanges'
const me = {credential:{kind:'personal_key'},permissions:'restricted',scopes:['usage:read']}
const access = {scope:'SCOPE_TEAM',scopeId:team,teamId:team,acls:[permission]}
const meter = {percent:22, status:'ok', resetsAt:'2031-05-01T03:04:00Z'}
const usage = {rolling:meter,weekly:{...meter,status:'rate-limited',percent:100},monthly:meter}
const device = {device_code:'c'.repeat(40),user_code:'TEST-ABCD',interval:5,expires_in:900}
const appData = {client_id:app.client,permissions:{plan:'read',metadata:'read'}}
const token = 'ghu_'+'d'.repeat(36)
function fixture(config={},authUser={id:owner}) {
  const calls = [], responses = []
  const handler = providerRead({url,anon:'public',origin,enabled:'go,xai,copilot',secret:randomBytes(32).toString('base64'),app,...config},
    async (path,init)=>{
      assert.equal(init.redirect,'error')
      assert.equal(init.credentials,'omit')
      assert.equal(init.cache,'no-store')
      if (path === url+'/auth/v1/user') {
        assert.equal(init.headers.apikey,'public')
        return Response.json(authUser)
      }
      calls.push({path,...init})
      const next = responses.shift()
      assert.ok(next,'Unexpected request to '+path)
      return next instanceof Response ? next : Response.json(next)
    })
  async function run(payload,status=200,sid=session,reason) {
    const jwt = 'test.'+Buffer.from(JSON.stringify({sub:owner,session_id:sid})).toString('base64url')+'.mock'
    const response = await handler(new Request(url,{method:'POST',body:JSON.stringify(payload),
      headers:{origin,authorization:'Bearer '+jwt,'Content-Type':'application/json'}}))
    assert.equal(response.status,status)
    assert.equal(response.headers.get('Cache-Control'),'no-store')
    const text = await response.text()
    for (const secret of [goKey,xKey,token,device.device_code,team,'private invoice','private login']) assert.ok(!text.includes(secret))
    if (status !== 200) assert.deepEqual(JSON.parse(text),reason ? {reason} : {})
    return JSON.parse(text)
  }
  return {run,calls,responses,handler}
}

test('Only authenticated calls from the configured mobile origin reach the provider', async ()=>{
  const {run,calls,handler} = fixture()
  for (const [headers,status] of [[{},403],[{origin:'https://other.example'},403],[{origin},401]]) {
    const r = await handler(new Request(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'}}))
    assert.equal(r.status,status)
  }
  assert.equal((await handler(new Request(url,{method:'OPTIONS',headers:{origin}}))).status,204)
  assert.deepEqual(await run({action:'available'}),{owner,providers:['go','xai','copilot']})
  await run(client.go,401,'bad-session')
  for (const user of [{id:owner,is_anonymous:true},{id:randomUUID()}]) {
    const denied = fixture({},user)
    await denied.run(client.go,401)
    assert.deepEqual(denied.calls,[])
  }
  await run({action:'connect',provider:'unknown',url:'https://example.com'},400)
  await run({...client.go,key:xKey},400)
  await run({...client.xai,key:'a'.repeat(5000)},413)
  await run({action:'connect',provider:'copilot',key:token},400)
  assert.deepEqual(calls,[])
})

test('Mobile discovery distinguishes empty lists, disabled providers, sign-in and failed checks',async t=>{
  // Supply the two constants normally injected by the mobile build.
  globalThis.SERVICE=url
  globalThis.PUBLIC_KEY='public'
  t.after(()=>{
    delete globalThis.SERVICE
    delete globalThis.PUBLIC_KEY
  })
  let response
  const requests=t.mock.method(globalThis,'fetch',async()=>response)
  const signedIn={owner,access:'sample',expires:Date.now()+60000}
  const signal=new AbortController().signal
  for (const [status,body,expected] of [
    [200,{owner,providers:[]},{status:'ready',enabled:[]}],
    [200,{owner,providers:['unknown']},{status:'ready',enabled:[]}],
    [200,{owner,providers:['xai','go','go','unknown']},{status:'ready',enabled:['go','xai']}],
    [503,{reason:'providers_disabled'},{status:'disabled'}],
    [503,{reason:'setup_incomplete'},{status:'failed',issue:'setup_incomplete'}],
    [503,{},{status:'failed',issue:undefined}],
    [200,{owner,providers:[null]},{status:'failed',issue:undefined}],
    [200,{owner},{status:'failed',issue:undefined}],
    [200,{owner:randomUUID(),providers:['go']},{status:'signin'}],
    [401,{},{status:'signin'}]
  ]) {
    response=Response.json(body,{status})
    assert.deepEqual(await checkAvailability(signedIn,signal),expected)
    const [path,init]=requests.mock.calls.at(-1).arguments
    assert.equal(path,url+'/functions/v1/provider-read')
    assert.deepEqual(JSON.parse(init.body),{action:'available'})
  }
  const count=requests.mock.callCount()
  assert.deepEqual(await checkAvailability({...signedIn,expires:0},signal),{status:'signin'})
  assert.equal(requests.mock.callCount(),count)
})

test('Rollout defaults to off and applies to discovery, new connections and outstanding tickets',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  t.after(()=>t.mock.timers.reset())
  const secret = randomBytes(32).toString('base64')
  const full = fixture({secret})
  const start = {action:'connect',provider:'copilot'}
  full.responses.push(me,{usage},appData,device)
  const connected = await full.run(client.go)
  const pending = await full.run(start)
  t.mock.timers.tick(6000)
  for (const enabled of [undefined,'','*','unknown','xai']) {
    const {run,calls} = fixture({enabled,secret})
    const reason=enabled==='xai' ? undefined : 'providers_disabled'
    if (enabled === 'xai') assert.deepEqual(await run({action:'available'}),{owner,providers:['xai']})
    else await run({action:'available'},503,session,reason)
    await run(client.go,503,session,reason)
    await run(start,503,session,reason)
    await run({action:'poll',ticket:pending.ticket},503,session,reason)
    await run({action:'refresh',ticket:connected.ticket},503,session,reason)
    assert.deepEqual(calls,[])
  }
  const {run} = fixture({app:{slug:'',client:''},enabled:'copilot, go, go'})
  assert.deepEqual(await run({action:'available'}),{owner,providers:['go']})
  await run(start,503)
})

const starts = {...client,copilot:{action:'connect',provider:'copilot'}}
for (const provider of Object.keys(starts)) {
  test(`Enable ${provider} alone and reject its tickets after withdrawal`,async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,9,10)})
    t.after(()=>t.mock.timers.reset())
    const secret = randomBytes(32).toString('base64')
    const {run,calls,responses} = fixture({secret,enabled:provider})
    const others = Object.keys(starts).filter(id=>id!==provider)
    assert.deepEqual(await run({action:'available'}),{owner,providers:[provider]})
    for (const id of others) await run(starts[id],503)
    assert.equal(calls.length,0)

    const login = 'fixture-user'
    const reads = {
      go:[me,{usage}],
      xai:[access,{total:{val:'0'},changes:['private invoice']}],
      copilot:[appData,{login},{user:login,timePeriod:{year:2026,month:10},usageItems:[]}]
    }
    const withdrawn = fixture({secret,enabled:others.join(',')})
    responses.push(...(provider==='copilot' ? [appData,device] : reads[provider]))
    let result = await run(starts[provider])
    if (provider==='copilot') {
      t.mock.timers.tick(5000)
      const poll = {action:'poll',ticket:result.ticket}
      await run(poll,410,randomUUID())
      await withdrawn.run(poll,503)
      responses.push({access_token:token},...reads.copilot)
      result = await run(poll)
    }
    assert.equal(result.reading.provider,provider)
    if (provider==='xai') assert.equal(result.reading.cents,0)
    if (provider==='copilot') assert.equal(result.reading.used,null)

    t.mock.timers.tick(60000)
    responses.push(...reads[provider])
    const updated = await run({action:'refresh',ticket:result.ticket})
    assert.equal(updated.until,result.until)
    assert.deepEqual(updated.reading,result.reading)
    assert.equal(responses.length,0)
    const refresh = {action:'refresh',ticket:updated.ticket}
    const before = calls.length
    await run(refresh,410,randomUUID())
    await withdrawn.run(refresh,503)
    assert.equal(calls.length,before)
    assert.deepEqual(withdrawn.calls,[])

    // GitHub checks the public app before requesting the user with the revoked token.
    if (provider==='copilot') responses.push(appData)
    responses.push(new Response('private invoice',{status:401}))
    await run(refresh,403)
    assert.equal(responses.length,0)
  })
}

test('Only authenticated owners receive setup guidance, without inspecting credentials or contacting providers',async()=>{
  for (const [config,reason] of [
    [{enabled:''},'providers_disabled'],
    [{enabled:'copilot',app:{slug:'bad/slug',client:'example'}},'setup_incomplete'],
    [{enabled:'copilot',app:{slug:'sample',client:' '}},'setup_incomplete'],
    [{secret:'bad'},'setup_incomplete']
  ]) {
    const {run,calls,handler}=fixture(config)
    const unauthenticated=await handler(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'}}))
    assert.equal(unauthenticated.status,401)
    assert.deepEqual(await unauthenticated.json(),{})
    await fixture(config,{id:owner,is_anonymous:true}).run({action:'available'},401)
    await run({action:'available'},401,'bad-session')
    await run({action:'available'},503,session,reason)
    await run({...client.go,key:'x'.repeat(5000)},503,session,reason)
    assert.deepEqual(calls,[])
  }
  const mixed=fixture({enabled:'copilot,xai',app:{slug:'bad/slug',client:'example'}})
  assert.deepEqual(await mixed.run({action:'available'}),{owner,providers:['xai']})
  assert.deepEqual(mixed.calls,[])
})

test('Go reads only three quota windows and rechecks scopes for the same session on refresh',async ()=>{
  const {run,calls,responses} = fixture()
  responses.push(me,{usage})
  const first = await run(client.go)
  assert.deepEqual(connection('go',first).reading.windows.map(w=>w.remaining),[78,0,78])
  assert.deepEqual(calls.map(c=>c.path),['https://opencode.ai/console/api/v2/me','https://opencode.ai/inference/go/v1/usage'])
  assert.ok(calls.every(c=>c.method==='GET' && c.headers.Authorization==='Bearer '+goKey))
  const refresh = {action:'refresh',ticket:first.ticket}
  await run(refresh,410,randomUUID())
  await run({...refresh,ticket:'bad'+refresh.ticket},410)
  await run({...refresh,action:'poll'},400)
  assert.equal(calls.length,2)
  responses.push(me,{usage})
  const next = await run(refresh)
  assert.equal(next.until,first.until)
  assert.notEqual(next.ticket,first.ticket)
  responses.push({...me,scopes:['usage:read','models:request']})
  await run(refresh,403)
  assert.equal(calls.length,5)
})

test('Mobile refresh rejects repeated or older observations, provider swaps and changed ticket deadlines',()=>{
  const at=Date.now()-5000
  const previous={at,until:at+600000,ticket:'first',reading:{provider:'xai',cents:1499}}
  const next={...previous,at:at+2000,ticket:'second',reading:{provider:'xai',cents:998}}
  assert.deepEqual(connection('xai',next,previous),next)
  for (const change of [{at},{at:at-1},{until:next.until+1},{until:next.until-1},
    {reading:{provider:'copilot',period:'2026-12',used:1}}]) {
    assert.throws(()=>connection('xai',{...next,...change},previous),error=>error===502)
  }
  assert.equal(previous.reading.cents,1499)
  assert.equal(previous.at,at)
})

test('Mobile readings require active Go windows and a matching UTC credit month',()=>{
  const at=Date.now()
  const grant={at,until:at+600000,ticket:'sample'}
  const meter={remaining:80,reset:at+1000}
  const go=reset=>connection('go',{...grant,reading:{provider:'go',windows:[meter,meter,{...meter,reset}]}})
  assert.equal(go(at+1).reading.windows.length,3)
  assert.throws(()=>go(at),error=>error===502)
  const credits=period=>connection('copilot',{...grant,reading:{provider:'copilot',period,used:null}})
  assert.equal(credits(new Date(at).toISOString().slice(0,7)).reading.used,null)
  assert.throws(()=>credits(new Date(at-32*86400000).toISOString().slice(0,7)),error=>error===502)
})

test('Reject excess privileges, sessions, unknown scopes and malformed readings',async ()=>{
  const {run,calls,responses} = fixture()
  for (const wrong of [{...me,permissions:'all'},{...me,scopes:[]},{...me,credential:{kind:'session'}}]) {
    responses.push(wrong)
    await run(client.go,403)
  }
  for (const wrong of [{...access,scopeId:randomUUID()},{...access,acls:[permission,'team-token:endpoint:*']},
      {...access,acls:['team-token:endpoint:TopUpOrGetExistingPendingChange']}]) {
    responses.push(wrong)
    await run(client.xai,403)
  }
  assert.equal(calls.length,6)
  responses.push(me,{usage:{...usage,monthly:{...meter,percent:-1}}},access,{total:{val:'1.5'}})
  await run(client.go,502)
  await run(client.xai,502)
  responses.push(new Response(goKey,{status:429}))
  await run(client.go,429)
})

test('Prepaid USD uses signed ledger cents and never returns billing history',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  t.after(()=>t.mock.timers.reset())
  const {run,calls,responses} = fixture()
  responses.push(access,{total:{val:'-1234'},changes:['private invoice']})
  const result = await run(client.xai)
  assert.deepEqual(result.reading,{provider:'xai',cents:1234})
  assert.equal(calls[1].path,'https://management-api.x.ai/v1/billing/teams/'+team+'/prepaid/balance')
  assert.ok(calls.every(c=>c.method==='GET' && c.headers.Authorization==='Bearer '+xKey))
  t.mock.timers.tick(3600001)
  await run({action:'refresh',ticket:result.ticket},410)
  assert.equal(calls.length,2)
})

test('Copilot accepts only a dedicated Plan reader, honors device polling and displays usage, never a balance',async t=>{
  const now = Date.UTC(2026,9,10)
  t.mock.timers.enable({apis:['Date'],now})
  t.after(()=>t.mock.timers.reset())
  const {run,calls,responses} = fixture()
  const connect = {action:'connect',provider:'copilot'}
  for (const permissions of [{plan:'write'},{plan:'read',contents:'read'},{}]) {
    responses.push({...appData,permissions})
    await run(connect,403)
  }
  responses.push(appData,device)
  let result = await run(connect)
  assert.equal(result.code,device.user_code)
  const poll = ()=>run({action:'poll',ticket:result.ticket})
  await run({action:'refresh',ticket:result.ticket},400)
  result = await poll()
  assert.equal(calls.length,5)
  t.mock.timers.tick(5000)
  responses.push({error:'slow_down'})
  result = await poll()
  assert.equal(result.wait,10)
  t.mock.timers.tick(10000)
  const report = {timePeriod:{year:2026,month:10},user:'sample-account',usageItems:[
    {product:'Copilot AI Credits',unitType:'ai-credits',grossQuantity:13},{product:'Other',grossQuantity:200}]}
  responses.push({access_token:token},appData,{login:report.user},report)
  result = await poll()
  assert.deepEqual(result.reading,{provider:'copilot',used:13,period:'2026-10'})
  assert.equal(calls.at(-1).path,'https://api.github.com/users/sample-account/settings/billing/ai_credit/usage?year=2026&month=10')
  assert.equal(calls.at(-1).headers.Authorization,'Bearer '+token)
  responses.push(appData,{login:report.user},{...report,usageItems:[]})
  const refreshed = await run({action:'refresh',ticket:result.ticket})
  assert.equal(refreshed.reading.used,null)
  const refresh={action:'refresh',ticket:refreshed.ticket}
  responses.push(appData,{login:report.user},{...report,usageItems:[{...report.usageItems[0],grossQuantity:0}]})
  assert.equal((await run(refresh)).reading.used,0)
  for (const [response,status] of [[{...report,usageItems:null},502],[{...report,user:'other'},502],
    [new Response('private invoice',{status:403}),403],
    [new Response('private invoice',{status:403,headers:{'x-ratelimit-remaining':'0'}}),429]]) {
    responses.push(appData,{login:report.user},response)
    await run(refresh,status)
  }
  assert.ok(calls.filter(c=>c.method==='POST').every(c=>c.path.startsWith('https://github.com/login/')))
})

test('Copilot rejects app substitution and invalidates existing tickets after a registration change',async ()=>{
  const secret = randomBytes(32).toString('base64')
  const {run,calls,responses} = fixture({secret})
  const start = {action:'connect',provider:'copilot'}
  responses.push({...appData,client_id:'other-client'})
  await run(start,403)
  assert.equal(calls.length,1)
  responses.push(appData,device)
  const {ticket} = await run(start)
  const changed = fixture({secret,app:{...app,client:'other-client'}})
  await changed.run({action:'poll',ticket},410)
  assert.deepEqual(changed.calls,[])
})

test('Rotating the ticket key rejects existing connections before making any provider requests',async ()=>{
  const first = fixture()
  first.responses.push(me,{usage})
  const {ticket} = await first.run(client.go)
  const rotated = fixture()
  await rotated.run({action:'refresh',ticket},410)
  assert.deepEqual(rotated.calls,[])
})

test('Local Copilot entry honors GitHub polling and never exposes tokens or queries account data',async ()=>{
  const {begin} = await import('../scripts/test-copilot-device.mjs')
  for (const [result,state] of [[{error:'access_denied'},'denied'],[{access_token:token},'authorized'],
    [{error:'expired_token'},'expired'],[{access_token:'invalid'},'failed']]) {
    let now=0
    const registration={...appData,client_id:'Iv23limdmSjbJf5WJDGV'}
    const replies=[registration,{...device,verification_uri:'https://github.com/login/device'},
      {error:'slow_down'},result,registration]
    const flow=await begin(async(path,init)=>{
      assert.ok(['https://api.github.com/apps/arguslens-quota-reader','https://github.com/login/device/code',
        'https://github.com/login/oauth/access_token'].includes(path))
      assert.ok(!new Headers(init.headers).has('Authorization'))
      return replies.shift()
    },()=>now)
    assert.deepEqual(flow.status(),{state:'waiting',code:device.user_code,until:900000})
    now=5000
    await flow.poll()
    now=14999
    await flow.poll()
    assert.equal(replies.length,2)
    now=15000
    await flow.poll()
    assert.deepEqual(flow.status(),{state})
    await flow.poll()
    assert.equal(replies.length,state==='authorized'?0:1)
  }
})

test('Explicit usage mode reads once and separates missing reports, denied requests and measured zero',async ()=>{
  const {begin} = await import('../scripts/test-copilot-device.mjs')
  const item={product:'Copilot AI Credits',unitType:'ai-credits',grossQuantity:0}
  for (const [items,expected] of [[[item],'measured'],[[],'empty'],[403,'unavailable'],[[{...item,grossQuantity:-2}],'unavailable']]) {
    let now=Date.UTC(2026,10,1)
    const registration={...appData,client_id:'Iv23limdmSjbJf5WJDGV'}
    const replies=[registration,{...device,verification_uri:'https://github.com/login/device'},
      {access_token:token},registration,{login:'fixture-user'},items===403?403:
        {user:'fixture-user',timePeriod:{year:2026,month:11},usageItems:items}]
    const urls=[]
    const flow=await begin(async(url,init)=>{
      urls.push(url)
      if (urls.length>4) assert.equal(init.headers.Authorization,'Bearer '+token)
      const reply=replies.shift()
      if (reply===403) throw 403
      return reply
    },()=>now,true)
    now+=5000
    await flow.poll()
    await flow.poll()
    const result=flow.status()
    assert.equal(result.state,expected)
    assert.equal(urls.length,6)
    assert.equal(urls.at(-1),'https://api.github.com/users/fixture-user/settings/billing/ai_credit/usage?year=2026&month=11')
    if (items===403) assert.equal(result.statusCode,403)
    if (expected==='measured') assert.equal(result.reading.used,0)
    if (expected==='empty') assert.equal(result.reading.used,null)
    for (const value of [token,'fixture-user','usageItems']) assert.ok(!JSON.stringify(result).includes(value))
  }
})

test('The Go loopback check rejects cross-origin requests and only accepts one restricted read',async t=>{
  const {createTest,verifyGo}=await import('../scripts/test-go-usage.mjs')
  const calls=[]
  const {server,path}=createTest(async(url,init)=>{
    assert.equal(init.method,'GET')
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.headers.Authorization,'Bearer '+goKey)
    calls.push(url)
    return Response.json(calls.length===1?me:{usage})
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const submit=site=>fetch(origin+path,{method:'POST',body:goKey,
    headers:{origin:site,'Content-Type':'text/plain','X-Quota-Test':'go'}})
  assert.equal((await submit('https://example.test')).status,403)
  assert.equal(calls.length,0)
  const result=await submit(origin)
  assert.equal(result.headers.get('cache-control'),'no-store')
  const data=await result.json()
  assert.deepEqual(data.windows.map(w=>w.remaining),[78,0,78])
  assert.ok(!JSON.stringify(data).includes(goKey))
  assert.equal((await submit(origin)).status,404)
  assert.deepEqual(calls,['https://opencode.ai/console/api/v2/me','https://opencode.ai/inference/go/v1/usage'])
  assert.deepEqual(await verifyGo(goKey,async()=>Response.json({...me,scopes:['usage:read','models:request']})),
    {state:'denied',stage:'permission'})
  assert.deepEqual(await verifyGo(goKey,async url=>url.endsWith('/me')?Response.json(me):new Response(goKey,{status:403})),
    {state:'denied',stage:'usage'})
})

test('Device consent denial, expiry and invalid exchange responses stay distinct',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  t.after(()=>t.mock.timers.reset())
  for (const [reply,status] of [[{error:'access_denied'},403],[{error:'expired_token'},410],
    [{error:'incorrect_client_credentials'},502],[{access_token:'wrong-type'},502]]) {
    const {run,responses,calls}=fixture()
    responses.push(appData,device,reply)
    const {ticket}=await run({action:'connect',provider:'copilot'})
    t.mock.timers.tick(5000)
    await run({action:'poll',ticket},status)
    assert.equal(calls.length,3)
  }
})
