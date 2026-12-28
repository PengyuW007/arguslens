// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import {mockPublisher} from './enrollment-fixture.mjs'
import assert from 'node:assert/strict'
import {desktopMessage,translate} from '../src/shared/i18n.ts'
import {project,summary} from '../src/shared/desktop.ts'
import {desktop,desktopConfig} from '../src/main/desktop.ts'
import {syncUsage} from '../src/main/usage.ts'

const now=Date.UTC(2026,11,24,3),day=now/86400000|0
const group={hour:1,provider:'openai',calls:3,tokens:900,usd:0.2}
const reading={id:'deepseek',at:now,account:'a'.repeat(64),rows:[{currency:'USD',value:'12.5'}]}
test('rebuild snapshots without account names, paths, model lists, credentials or arbitrary strings',()=>{
 const secret='private'
 const payload=project([{...reading,identity:secret,key:secret,cookie:secret,rows:[
   {...reading.rows[0],title:secret},{currency:'USD',value:secret},{period:secret,value:1}]},
   {...reading,id:secret},{...reading,error:secret}],
   [{...group,model:secret,recent:[secret],path:secret},{...group,provider:secret}],day)
 assert.doesNotMatch(JSON.stringify(payload),/private/)
 assert.deepEqual(payload,project([reading],[group],day))
 assert.deepEqual(project(payload.meters,payload.usage,day),payload)
})
test('prefer latest valid balance, separate unknown identities and deduplicate provider hours across devices',()=>{
 const data=['Mac','Windows'].map((device,i)=>({device,platform:device,payload:project([
   {...reading,at:now-i},{...reading,account:undefined},{...reading,at:now+1,rows:[]}],
   [group,{...group,hour:i+2}],day)}))
 const result=summary(data,now,'UTC')
 assert.equal(result.meters.length,3)
 assert.equal(result.meters[0].at,now)
 assert.equal(result.meters[0].rows[0].value,12.5)
 assert.equal(result.usage[0].calls,9)
 assert.equal(summary(data,now+86400000,'UTC').usage.length,0)
})
test('Legacy wire totals exclude prior UTC dates and future calls regardless of the viewer zone',()=>{
 const rows=[now-4*3600000,now-1,now+1].map(at=>({at,kind:'assistant',provider:'openai',model:'test',tokens:[1]}))
 const costs=syncUsage('',{},now,[{rows}])
 const payload=project([],[],day,costs)
 assert.equal(costs.groups.length,2)
 assert.deepEqual(payload.usage,[{hour:2,provider:'openai',calls:1,tokens:1,usd:0}])
 const devices=[{device:'demo',platform:'Mac',payload}]
 assert.equal(summary(devices,now,'Asia/Shanghai').usage[0].calls,2)
 assert.equal(summary(devices,now,'UTC').usage[0].calls,1)
})
test('normal launch offers sign-in without syncing or contacting the service',async()=>{
 const config=desktopConfig({})
 assert.equal(config.url,'https://wtmpbepdnrxyyvspmkpu.supabase.co')
 assert.match(config.key,/^sb_publishable_[a-zA-Z0-9_-]+$/)
 let requests=0
 const app=desktop({...config,read:()=>undefined,request:()=>{requests++}})
 const state=await app.run({action:'status'})
 assert.equal(state.configured,true)
 assert.equal(state.enabled,false)
 assert.equal(app.tick(),undefined)
 assert.equal(requests,0)
})

test('custom desktop settings never mix with the bundled project',()=>{
 const url='https://custom.supabase.co',key='sb_publishable_test'
 assert.deepEqual(desktopConfig({ARGUSLENS_SUPABASE_URL:url,ARGUSLENS_SUPABASE_KEY:key}),{url,key})
 assert.deepEqual(desktopConfig({ARGUSLENS_SUPABASE_URL:url}),{url,key:''})
 assert.deepEqual(desktopConfig({ARGUSLENS_SUPABASE_KEY:key}),{url:'',key})
 assert.deepEqual(desktopConfig({ARGUSLENS_SUPABASE_KEY:''}),{url:'',key:''})
})

test('local mode rejects missing configuration and privileged keys without accessing storage or network',async()=>{
 for(const key of ['','sb_secret_test']){
   let touched=false
   const touch=()=>{touched=true}
   const app=desktop({url:'https://local.supabase.co',key,request:touch,read:touch,write:touch,collect:touch})
   assert.equal((await app.run({action:'start'})).configured,false)
   assert.equal(app.tick(),undefined)
   assert.equal(touched,false)
 }
})
test('expired refresh grants clear the session and never expose credentials to IPC',async()=>{
 let stored={access:'private',refresh:'private',expires:0,readerConsent:true,enabled:true,device:'test'}
 const app=desktop({url:'https://local.supabase.co',key:'sb_publishable_local',
   read:()=>stored,write:value=>stored=value,request:async()=>new Response('',{status:400})})
 assert.doesNotMatch(JSON.stringify(await app.run({action:'status'})),/private/)
 assert.match((await app.tick()).message,/expired/)
 assert.equal(stored,undefined)
})

test('browser grants bind the exact loopback callback to a fresh S256 challenge and consume it once',async()=>{
 const {createHash}=await import('node:crypto')
 const challenges=new Set()
 const callback='http://127.0.0.1:48929/auth/callback'
 for(const provider of ['github','google']){
   const lang=provider==='github'?'zh':'en'
   const t=key=>translate(lang,key)
   let saved,challenge,exchanges=0,valid=false
   const app=desktop({
     url:'https://local.supabase.co',key:'sb_publishable_local',installationDevice:()=> 'device',
     t,read:()=>undefined,write:value=>saved=value,
     async open(target){
       const link=new URL(target)
       const params=link.searchParams
       assert.equal(link.origin+link.pathname,'https://local.supabase.co/auth/v1/authorize')
       assert.equal(params.get('redirect_to'),callback)
       assert.equal(params.get('provider'),provider)
       assert.equal(params.get('code_challenge_method').toUpperCase(),'S256')
       challenge=params.get('code_challenge')
       challenges.add(challenge)
       assert.equal((await fetch(callback+'/wrong?code=x')).status,404)
       const invalid=await fetch(callback+'?code=a&code=b')
       assert.equal(invalid.status,400)
       assert.equal(await invalid.text(),t('browserInvalid'))
       assert.equal((await fetch(callback+'?code=a',{method:'POST'})).status,404)
       valid=true
       assert.equal(await (await fetch(callback+'?code=synthetic')).text(),t('browserReturn'))
     },
     async request(url,init){
       assert.equal(url,'https://local.supabase.co/auth/v1/token?grant_type=pkce')
       const {auth_code,code_verifier}=JSON.parse(init.body)
       assert.equal(auth_code,'synthetic')
       assert.equal(createHash('sha256').update(code_verifier).digest('base64url'),challenge)
       exchanges++
       return Response.json({user:{id:'one',email:'one@example.org',user_metadata:{full_name:'Taylor Example'}},access_token:'synthetic-access',
         refresh_token:'synthetic-refresh',provider_token:'synthetic-provider',expires_in:3600})
     }
   })
   const state=await app.run({action:provider})
   assert.equal(state.email,'one@example.org',state.message)
   assert.equal(state.initial,'T')
   assert.doesNotMatch(JSON.stringify(saved),/Taylor/)
   assert.ok(valid)
   assert.equal(exchanges,1)
   assert.equal(state.enabled,false)
   assert.doesNotMatch(JSON.stringify(state),/synthetic/)
   assert.doesNotMatch(JSON.stringify(saved),/synthetic-provider/)
   await assert.rejects(fetch(callback+'?code=second'))
 }
 assert.equal(challenges.size,2)
})

test('cancel browser sign-in without exchanging a grant or retaining a listener',async()=>{
 const opened=Promise.withResolvers()
 const app=desktop({url:'https://local.supabase.co',key:'sb_publishable_local',read:()=>undefined,
   open:async()=>opened.resolve(),request:()=>assert.fail(),write:()=>assert.fail()})
 const login=app.run({action:'github'})
 await Promise.race([opened.promise,login])
 await app.run({action:'cancel'})
 assert.match((await login).message,/canceled/)
 await assert.rejects(fetch('http://127.0.0.1:48929/auth/callback?code=late'))
})

test('Do not expand an older desktop sharing consent automatically',async()=>{
 const app=desktop({...desktopConfig({}),read:()=>({enabled:true,device:'test'}),request:()=>assert.fail()})
 assert.equal(app.tick(),undefined)
 assert.equal((await app.run({action:'status'})).enabled,false)
})

test('Viewing synced data on an unsupported Mac cannot opt into uploads after an upgrade',async()=>{
 let stored={owner:'test',email:'test@example.org',device:'device',expires:Date.now()+3600000,enabled:false}
 const options={...desktopConfig({}),platform:'Mac',read:()=>stored,write:value=>stored=value,
   collect:()=>assert.fail('Read-only mode collected private data'),request:async url=>{
     assert.ok(url.endsWith('/rpc/read_monitor'))
     return Response.json({owner:stored.owner,devices:[]})
   }}
 const view=desktop(options)
 assert.equal((await view.run({action:'start'})).syncMode,'read-only')
 assert.equal(stored.monitorConsent,false)
 assert.equal((await desktop(options).tick()).enabled,true)
 const release=desktop({...options,publishDevice:()=>assert.fail()})
 assert.equal(release.tick(),undefined)
 assert.equal((await release.run({action:'status'})).enabled,false)
})

test('A newly configured Mac key requires consent and a challenge before local collection',async()=>{
 const {macPublisher}=await import('../src/main/mac-sync.ts')
 const {syntheticMac}=await import('./mac-fixture.mjs')
 const {record}=syntheticMac()
 const {randomUUID}=await import('node:crypto')
 const access='test.'+Buffer.from(JSON.stringify({session_id:randomUUID()})).toString('base64url')+'.test'
 let stored={owner:randomUUID(),device:randomUUID(),enabled:true,monitorConsent:true,
   access,expires:Date.now()+3600000}
 const app=desktop({...desktopConfig({}),platform:'Mac',keyDevice:record.device,
   read:()=>stored,write:next=>stored=next,
   publishDevice:macPublisher(record,()=>assert.fail('Unregistered key signed')),
   collect:()=>assert.fail('Unregistered key started collection'),
   request:async url=>url.endsWith('/rpc/read_monitor')?Response.json({owner:stored.owner,devices:[]}):
     new Response(null,{status:403})})
 assert.equal(app.tick(),undefined)
 assert.equal((await app.run({action:'status'})).device,record.device)
 assert.match((await app.run({action:'start'})).message,/Upload blocked/)
 assert.equal(stored.device,record.device)
})

test('A prior aggregate sharing grant cannot enable per-call uploads',async()=>{
 const app=desktop({...desktopConfig({}),platform:'Windows',publishDevice:mockPublisher,
   read:()=>({enabled:true,device:'test',monitorConsent:true}),request:()=>assert.fail()})
 assert.equal(app.tick(),undefined)
 const status=await app.run({action:'status'})
 assert.match(status.message,/sharing/)
 assert.equal(status.reviewRequired,true)
})

test('Reviewing the expanded scope never uploads until explicit consent and keeps the last success on failure',async()=>{
 let denied=false,uploads=0,receipt
 const app=desktop({...desktopConfig({}),platform:'Windows',publishDevice:mockPublisher,write:()=>{},
   read:()=>({enabled:true,monitorConsent:true,device:'test',expires:Date.now()+3600000}),
   request:async (url,init)=>{
     if(denied)return new Response(null,{status:403})
     if(url.endsWith('/read_monitor'))return Response.json({devices:receipt?[receipt]:[]})
     receipt={...JSON.parse(init.body),platform:'Windows',received:Date.now()}
     uploads++
     return new Response(null,{status:204})
   },collect:async()=>({meters:[],usage:[],day:1})})
 assert.equal((await app.run({action:'refresh'})).reviewRequired,true)
 assert.equal(uploads,0)
 const started=await app.run({action:'start'})
 assert.equal(started.reviewRequired,false)
 assert.ok(started.last)
 assert.equal(uploads,1)
 denied=true
 const failed=await app.tick()
 assert.match(failed.message,/Snapshot download.*Session unavailable/)
 assert.equal(failed.last,started.last)
 assert.equal(uploads,1)
})

test('discard obsolete uploads and replace only this device snapshot after a pause',async()=>{
 let revision=0
 const uploads=[]
 const app=desktop({...desktopConfig({}),platform:'Windows',publishDevice:mockPublisher,revision:()=>revision,
   read:()=>({enabled:true,signed:true,callConsent:true,slotConsent:true,device:'local',expires:Date.now()+3600000}),
   request:async(url,options)=>{
     if(url.endsWith('/read_monitor'))return Response.json({devices:['local','other'].map(device=>({
       device,platform:'Windows',payload:project([reading],[group],day)
     }))})
     uploads.push(JSON.parse(options.body))
     return new Response(null,{status:204})
   },collect:async()=>{
     const snapshot=project(revision?[]:[reading],[group],day)
     revision=1
     return snapshot
   }})
 await app.tick()
 assert.equal(uploads.length,0)
 const state=await app.republish()
 assert.equal(uploads.length,1)
 assert.equal(uploads[0].device,'local')
 assert.deepEqual(uploads[0].payload.meters,[])
 assert.equal(state.devices.find(row=>row.device==='other').payload.meters.length,1)
})

test('Existing call consent does not authorize time slots and large optional slots never block sync',async()=>{
 let stored={owner:'sample',enabled:true,device:'test',monitorConsent:true,callConsent:true,expires:Date.now()+3600000}
 const uploads=[]
 const options={...desktopConfig({}),platform:'Windows',publishDevice:mockPublisher,read:()=>stored,write:next=>stored=next,
   request:async(url,init)=>{
     if(url.endsWith('/read_monitor'))return Response.json({owner:stored.owner,devices:[]})
     uploads.push(JSON.parse(init.body).payload)
     return new Response(null,{status:204})
   },collect:async()=>({meters:[],usage:[group],day:1,taskCallsV1:'fixture',
     usageSlotsV1:{through:86400000,groups:Array(2500).fill({...group,at:86400000})},
     taskSlotsV1:uploads.length?'A'.repeat(180000):'AA==',other:'x'.repeat(360000)})}
 const app=desktop(options)
 assert.equal(app.tick(),undefined)
 assert.equal((await app.run({action:'refresh'})).reviewRequired,true)
 assert.equal(uploads.length,0)
 await app.run({action:'start'})
 assert.equal(stored.slotConsent,true)
 assert.equal(uploads[0].taskSlotsV1,'AA==')
 assert.equal(uploads[0].usageSlotsV1,undefined)
 assert.deepEqual(uploads[0].usage,[group])
 await desktop(options).tick()
 assert.equal(uploads[1].taskSlotsV1,undefined)
 assert.equal(uploads[1].taskCallsV1,'fixture')
 await app.run({action:'stop'})
 assert.equal(stored.slotConsent,false)
})

test('Legacy and invalid account details report missing times without prorating boundary hours',()=>{
 const end=Date.parse('2026-12-24T20:00Z')
 const base=day*86400000
 const usage=[{...group,hour:18},{...group,hour:19}]
 const at=base+19*3600000
 const slot={...group,at}
 const view=(payload,zone)=>summary([{device:'mac',platform:'Mac',payload}],end,zone)
 for(const detail of [undefined,[{...slot,at:at+1}],[slot,slot],[{...slot,at:end+900000}],[{...slot,usd:-1}]]){
   const payload=project([],usage,day,detail&&{through:end,groups:detail})
   assert.equal(payload.usageSlotsV1,undefined)
   assert.deepEqual(view(payload,'Asia/Kolkata').gaps,[{from:at-1800000,to:at}])
   assert.equal(view(payload,'Asia/Kolkata').usage[0].usd,0.2)
   assert.equal(view(payload,'UTC').usage[0].usd,0.4)
   assert.deepEqual(view(payload,'UTC').gaps,[])
 }
 const payload=project([],[],day,{through:end,groups:[{...slot,secret:'never send'}]})
 assert.doesNotMatch(JSON.stringify(payload),/secret|never send/)
 const legacy=project([],[group],day)
 const result=summary([{device:'mac',platform:'Mac',payload:legacy}],now,'Asia/Shanghai')
 assert.deepEqual(result.gaps,[{from:base-8*3600000,to:base}])
 assert.equal(result.usage[0].calls,3)
 assert.equal(summary([{device:'mac',platform:'Mac',payload}],end+180001,'UTC').stale,true)
})

test('Desktop feedback translates device failures without exposing approval identifiers',async()=>{
 const app=desktop({...desktopConfig({}),platform:'Windows',publishDevice:mockPublisher,write:()=>{},
   read:()=>({enabled:true,signed:true,callConsent:true,slotConsent:true,device:'test',expires:Date.now()+3600000}),
   request:async url=>url.endsWith('/read_monitor')?Response.json({devices:[]}):new Response(null,{status:403}),
   collect:async()=>({meters:[],usage:[],day:1})})
 const {message,enabled}=await app.tick()
 assert.equal(enabled,false)
 assert.equal(desktopMessage('en',message),'Snapshot upload · Device verification failed. Upload blocked. Sign in again with the linked account.')
 assert.doesNotMatch(desktopMessage('zh',message),/[a-z]/i)
 for(const stage of ['Session renewal','Snapshot download','Local collection','Mac authorization','Mac signing','Device authorization','Device registration','Device signing','Snapshot upload']){
   const detail=stage+' · Offline or local storage unavailable. Check your connection and retry.'
   assert.equal(desktopMessage('en',detail),detail)
   assert.doesNotMatch(desktopMessage('zh',detail).replace('Mac',''),/[a-z]/i)
 }
 for(const detail of ['Sign-in canceled.','Session expired. Sign in again.','Check your email, password and email confirmation.',
   'Could not unlock the saved session.','Too many requests. Try again later.','Review the expanded sharing details and enable sync again.',
   'Signed out locally. Server revocation could not be confirmed.','Mac verification key unavailable. Uploads paused.']){
   assert.equal(desktopMessage('en',detail),detail)
   assert.match(desktopMessage('zh',detail),/\p{Script=Han}/u)
 }
 for(const detail of [undefined,'','Unknown provider text','Snapshot upload · Custom response','constructor']){
   assert.equal(desktopMessage('zh',detail),detail)
 }
})

test('unavailable synced history keeps account readings and marks missing coverage',()=>{
 const payload={...project([reading],[],day),tasks:null}
 const result=summary([{device:'Windows',platform:'Windows',payload}],now,'UTC')
 assert.equal(result.meters.length,1)
 assert.ok(result.gaps.length)
})
