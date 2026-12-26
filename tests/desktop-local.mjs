// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Run only against disposable loopback GoTrue, Mailpit and PostgREST instances.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createHmac,randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {desktop} from '../src/main/desktop.ts'
import {rollups} from '../src/main/monitor.ts'
import {readings} from '../src/mobile/readings.ts'
import {summarize} from '../src/mobile/usage/data.ts'
import {project,summary} from '../src/shared/desktop.ts'

import {desktopLogin} from '../supabase/functions/desktop-login/handler.ts'
import {installation} from './enrollment-fixture.mjs'
import {macPublisher} from '../src/main/mac-sync.ts'
import {pinSql} from '../scripts/bind-mac.mjs'
import {syntheticMac} from './mac-fixture.mjs'
import {macSync} from '../supabase/functions/mac-sync/handler.ts'

// Only the disposable PostgREST test instance accepts this short-lived role.
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
const unsigned=part({alg:'HS256',typ:'JWT'})+'.'+part({role:'service_role',exp:Math.floor(Date.now()/1000)+300})
const service=unsigned+'.'+createHmac('sha256',process.env.ARGUS_TEST_JWT).update(unsigned).digest('base64url')
delete process.env.ARGUS_TEST_JWT
const fakeMac=process.env.ARGUS_TEST_ENCLAVE==='1'?
 await (await import('./mac-native.mjs')).temporaryMac():syntheticMac()
const endpoint='https://local.supabase.co'
const config={url:endpoint,anon:'local',service,released:{Mac:true,Windows:true}}
function loopback(url,init){
 const target=url.replace(endpoint+'/auth/v1','http://127.0.0.1:48926')
   .replace(endpoint+'/rest/v1','http://127.0.0.1:48927')
 assert.ok(target.startsWith('http://127.0.0.1:'))
 return fetch(target,init)
}
const handler=macSync(config,loopback),loginHandler=desktopLogin(config,loopback)
function edge(body,access){
 return handler(new Request(endpoint+'/functions/v1/mac-sync',{method:'POST',
   headers:{Authorization:'Bearer '+access},body:JSON.stringify(body)}))
}
let lastProof
const password=randomUUID()
const account='a'.repeat(64)
const day=Math.floor(Date.now()/86400000)
async function confirm(email){
  await delay(500)
  const {messages}=await (await fetch('http://127.0.0.1:48925/api/v1/messages')).json()
  const mail=messages.find(m=>m.To[0].Address===email)
  const {HTML}=await (await fetch('http://127.0.0.1:48925/api/v1/message/'+mail.ID)).json()
  const link=HTML.match(/href="(http:\/\/127[.]0[.]0[.]1:48926\/verify[?][^"]+)"/)?.[1]
  assert.ok(link,'Missing local confirmation URL')
  const confirmed=await fetch(link.replaceAll('&amp;','&'),{redirect:'manual'})
  assert.ok([302,303].includes(confirmed.status))
  const code=new URL(confirmed.headers.get('location')).searchParams.get('code')
  assert.ok(code)
  return code
}
function client(platform,value,open,publishDevice,keyDevice=fakeMac.record.device,prepareDevice){
 let saved,offline=false,registrations=0,writes=0,failed=false
 const id=randomUUID()
 const options={
   open,publishDevice,prepareDevice,platform,keyDevice:publishDevice?keyDevice:undefined,url:'https://local.supabase.co',key:'sb_publishable_local',
   read:()=>saved,write:s=>saved=s,installationDevice:()=>id,
   request(url,init){
     if(offline)throw Error()
     if(url===endpoint+'/functions/v1/desktop-login')return loginHandler(new Request(url,init))
     if(url===endpoint+'/functions/v1/mac-sync'){
       const body=JSON.parse(init.body)
       if(body.action==='enroll')registrations++
       if(body.action==='publish'){if(platform==='Mac')lastProof=body;writes++}
       return handler(new Request(url,init))
     }
     if(init.body&&url.includes('/rest/'))writes++
     const path=url.replace('https://local.supabase.co/auth/v1','http://127.0.0.1:48926')
       .replace('https://local.supabase.co/rest/v1','http://127.0.0.1:48927')
     assert.ok(path.startsWith('http://127.0.0.1:'))
     return fetch(path,init)
   },
   collect:async owner=>({...project(failed?[]:[{id:'go',account,at:day*86400000+value,rows:[{period:'weekly',value}]}],
     [],day,{through:Date.now(),groups:[
       {at:day*86400000,provider:'openai',calls:3,tokens:42,usd:1},
       {at:day*86400000-900000,provider:'openai',calls:1,tokens:8,usd:0.5}
     ]}),
     failed:failed?['go']:[],
     ...rollups('',[{rows:['shared',platform].map(session=>({
       kind:'assistant',session:'codex:'+session,at:day*86400000,provider:'openai',model:'model'.repeat(20),
       variant:'high',tokens:[20,5,2,15,0]
     }))}],{openai:{models:{['model'.repeat(20)]:{}}}},Date.now(),owner),
     updates:[{topic:'model',at:Date.now(),title:'Model launch',source:'Test'}],forecasts:[]})
 }
 let app=desktop(options)
 return {registrations:()=>registrations,run:(action,sync=false)=>app.run({action,sync}),tick:()=>app.tick(),saved:()=>saved,writes:()=>writes,
   fail(){failed=true},
   restore(){saved.expires=0;app=desktop(options)},offline:v=>offline=v,
   async login(email,register=true,sync=false){
     if(register){
       const result=await app.run({action:'signup',email,password})
       assert.match(result.message,/confirmation link/)
       assert.equal(saved,undefined)
       assert.equal((await app.run({action:'login',email,password})).email,undefined)
       await confirm(email)
     }
     const state=await app.run({action:'login',email,password,sync})
     assert.ok(!JSON.stringify([saved,state]).includes(password))
     assert.equal(state.email,email,state.message)
     if(!sync){assert.equal(state.enabled,false);assert.equal(state.devices.length,0)}
     return state
   }}
}
function paired(os,value,open){
 const key=installation(os)
 return Object.assign(client(os,value,open,key.publishDevice,key.keyDevice,key.prepareDevice),{key})
}
const mac=client('Mac',10,undefined,fakeMac.publish)
let pc=paired('Windows',20)
const email=randomUUID()+'@example.org'
await mac.login(email)
assert.equal(mac.writes(),0)
function sql(statement){
 const db=process.env.ARGUS_TEST_DB
 assert.match(db,/^argus-desktop-\d+-db$/)
 return execFileSync('docker',['exec',db,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-Atc',statement],{stdio:'pipe'}).toString().trim()
}
function legacyGrant(client){
 const {device,access}=client.saved()
 const {session_id}=JSON.parse(Buffer.from(access.split('.')[1],'base64url'))
 sql(`insert into argus_private.writers values ('${session_id}','${device}',now()+interval '1 hour')`)
}
assert.match((await mac.run('start')).message,/Device verification failed/)
assert.equal(sql('select count(*) from argus_private.mac_keys'),'0')
assert.equal(sql('select count(*) from public.desktop_snapshots'),'0')
sql(pinSql(fakeMac.record))
sql(pinSql(fakeMac.record))
assert.equal(sql('select count(owner) from argus_private.mac_keys'),'0')
// A phone with the exact public pin still cannot claim the first upload.
const attacker=syntheticMac()
const phone=client('Mac',0)
await phone.login(email,false)
const spoof=macPublisher({...fakeMac.record,handle:attacker.record.handle},attacker.signer)
await spoof({...phone.saved(),device:fakeMac.record.device},async()=>({collected:Date.now()}),async data=>{
 const response=await edge({...data,publicKey:attacker.record.publicKey},phone.saved().access)
 if(data.action==='begin'){
   assert.equal(response.status,200)
   return response.json()
 }
 assert.equal(response.status,403)
})
assert.equal(sql('select count(owner) from argus_private.mac_keys'),'0')
assert.equal(sql('select count(*) from public.desktop_snapshots'),'0')
await phone.run('logout')
assert.equal(mac.tick(),undefined)
const first=await mac.run('start')
assert.equal(first.devices.length,1,first.message)
assert.equal(sql('select count(*) from argus_private.writers'),'0')
assert.equal(sql('select owner from argus_private.mac_keys'),mac.saved().owner)
assert.equal(sql('select count(*) from argus_private.mac_challenges'),'0')
assert.equal((await edge(lastProof,mac.saved().access)).status,403)
const second=await pc.login(email,false,true)
assert.equal(pc.registrations(),1,second.message)
assert.equal(pc.key.creates(),1)
assert.equal(pc.writes(),1)
assert.equal(second.devices.length,2,second.message)
assert.ok(second.last)
mac.restore()
const both=await mac.tick()
assert.equal(both.devices.length,2,both.message)
assert.equal(summary(both.devices,Date.now()).meters[0].rows[0].value,20)
assert.equal(summary(both.devices,Date.now(),'UTC').usage[0].usd,1)
assert.ok(both.devices.every(d=>d.payload.usageSlotsV1.groups.length===2))
assert.equal(summary(both.devices,day*86400000+3600000,'Asia/Shanghai').usage[0].usd,1.5)
mac.offline(true)
const cached=await mac.tick()
assert.match(cached.message,/Offline/)
assert.equal(cached.last,both.last)
mac.offline(false)
assert.equal((await mac.tick()).message,undefined)
assert.equal(mac.writes(),3)
const previousSession=mac.saved().access
await mac.run('logout')
await mac.login(email,false)
assert.notEqual(previousSession,mac.saved().access)
assert.equal((await mac.run('start')).devices.length,2)
assert.equal(mac.writes(),4)
assert.equal(sql('select count(*) from argus_private.mac_keys'),'2')
console.log('One Mac pin accepted across refresh, logout and a new session')
await pc.run('stop')
assert.equal(pc.tick(),undefined)
await pc.run('logout')
assert.equal(pc.saved(),undefined)
assert.equal((await pc.login(email,false)).syncMode,'read-only')
assert.equal(pc.tick(),undefined)
assert.equal((await pc.run('start')).devices.length,2)
assert.equal(pc.writes(),1)
await pc.run('logout')
assert.equal((await pc.login(email,false,true)).devices.length,2)
pc.restore()
assert.ok((await pc.tick()).last)
assert.equal(pc.writes(),3)
assert.equal(pc.registrations(),1)
assert.equal(pc.key.creates(),1)
await pc.run('logout')
const otherEmail=randomUUID()+'@example.org'
assert.match((await pc.login(otherEmail,true,true)).message,/Upload blocked/)
assert.equal(pc.tick(),undefined)
await pc.run('logout')
pc=paired('Windows',20)
assert.equal((await pc.login(otherEmail,false,true)).devices.length,1)
legacyGrant(pc)
const reader=client('Mac',90)
await reader.login(email,false)
async function rest(path,method='GET',data,access=reader.saved().access){
 return fetch('http://127.0.0.1:48927/'+path,{method,headers:{Authorization:'Bearer '+access,
   'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify(data)})
}
const metadata=await fetch('http://127.0.0.1:48926/user',{
 method:'PUT',headers:{Authorization:'Bearer '+reader.saved().access,'Content-Type':'application/json'},
 body:JSON.stringify({data:{device:mac.saved().device,role:'desktop',writer:true}})
})
assert.ok(metadata.ok)
reader.restore()
assert.equal((await reader.run('start')).syncMode,'read-only')
assert.equal((await rest('rpc/mac_exchange','POST',{p:{action:'commit'}})).status,403)
assert.equal((await edge(lastProof,reader.saved().access)).status,403)
assert.equal((await edge({...lastProof,action:'commit'},reader.saved().access)).status,400)
const begin={action:'begin',device:lastProof.device,key:lastProof.key}
const issued=await (await edge(begin,reader.saved().access)).json()
assert.deepEqual(Object.keys(issued),['nonce'])
assert.equal((await edge(begin,pc.saved().access)).status,403)
assert.equal((await edge({...begin,device:randomUUID(),publicKey:fakeMac.record.publicKey},reader.saved().access)).status,403)
assert.equal((await edge({...lastProof,nonce:issued.nonce,publicKey:attacker.record.publicKey},reader.saved().access)).status,403)
assert.equal((await edge({...lastProof,nonce:issued.nonce},reader.saved().access)).status,403)
assert.equal((await edge({...begin,key:Buffer.alloc(32).toString('base64')},reader.saved().access)).status,403)
assert.equal((await edge({...begin,device:randomUUID()},'bad')).status,401)
const snapshot=await (await rest('rpc/read_monitor')).json()
assert.equal(snapshot.devices.length,2)
assert.ok(snapshot.devices.every(d=>d.payload.taskSlotsV1))
const mobile=readings(snapshot.devices,snapshot.now,false)
const combined=summarize(mobile.usage,'',Infinity)
assert.equal(combined.incomplete,false)
assert.equal(combined.calls,3)
assert.equal(combined.tokens,126)
for(const {device} of snapshot.devices)assert.equal(summarize(mobile.usage,device,Infinity).calls,2)
assert.equal(snapshot.owner,mac.saved().owner)
assert.equal((await (await rest('rpc/read_monitor','GET',undefined,pc.saved().access)).json()).devices.length,1)
const row={owner:snapshot.owner,device:mac.saved().device,platform:'Mac',payload:{collected:Date.now()}}
for(const method of ['GET','POST','PATCH','DELETE','PUT']){
 const path='desktop_snapshots'+(method==='PUT'?'?owner=eq.'+row.owner+'&device=eq.'+row.device:'')
 assert.equal((await rest(path,method,['GET','DELETE'].includes(method)?undefined:row)).status,403,method)
}
for(const table of ['writers','mac_keys','mac_challenges','desktop_logins']){
 assert.equal((await rest(table,'POST',{})).status,404)
 for(const privilege of ['SELECT','INSERT','UPDATE','DELETE']){
   assert.equal(sql(`select has_table_privilege('authenticated','argus_private.${table}','${privilege}')`),'f')
 }
}
const publish={p_device:row.device,p_platform:'Mac',p_payload:row.payload}
for(const session of [reader,pc]){
 assert.equal((await rest('rpc/publish_desktop','POST',publish,session.saved().access)).status,403)
}
// Local diagnostic output is never proof of application identity.
for(const platform of ['Mac','Windows']){
 const claim={...publish,p_platform:platform,p_payload:{...row.payload,supported:true,
   teamIdentifierPresent:true,applicationIdentifierPresent:true,tpmReady:true,
   vbsRunning:true,memoryIntegrityRunning:true,attestationVerified:true}}
 assert.equal((await rest('rpc/publish_desktop','POST',claim)).status,403)
}
assert.equal(reader.writes(),0)
const otherDevice=snapshot.devices.find(d=>d.device!==row.device).device
assert.equal((await rest('rpc/publish_desktop','POST',{...publish,p_device:otherDevice},mac.saved().access)).status,403)
async function signedAttempt(payload){
 let status
 await fakeMac.publish(mac.saved(),async()=>payload,async data=>{
   const response=await edge(data,mac.saved().access)
   status=response.status
   return response.json()
 })
 return status
}
for(const collected of [Date.now()+300000,snapshot.devices.find(d=>d.device===row.device).payload.collected]){
 assert.notEqual(await signedAttempt({collected}),200)
}
// Exercise the new byte allowance through the signed path and PostgreSQL.
const large=rollups('',[{rows:Array.from({length:20000},(_,i)=>({
 kind:'assistant',session:'codex:large',at:day*86400000-i,tokens:[1000,20,1,3000,0]
}))}],{},Date.now(),mac.saved().owner)
assert.ok(large.taskCallsV1.length>524288)
const macPayload=snapshot.devices.find(d=>d.device===row.device).payload
assert.equal(await signedAttempt({...macPayload,...large,collected:Date.now()}),200)
const stored=(await (await rest('rpc/read_monitor')).json()).devices.find(d=>d.device===row.device)
assert.equal(readings([stored],Date.now(),false).usage.length,20000)
assert.equal(await signedAttempt({collected:Date.now(),other:'a'.repeat(524289)}),403)
assert.equal(await signedAttempt({collected:Date.now(),taskCallsV1:'a'.repeat(4194305)}),403)
// Signing an otherwise valid upload does not extend a stale challenge.
await fakeMac.publish(mac.saved(),async()=>({collected:Date.now()}),async data=>{
 if(data.action==='begin')return (await edge(data,mac.saved().access)).json()
 sql(`update argus_private.mac_challenges set expires_at=now()-interval '1 second' where nonce='${data.nonce}'`)
 assert.equal((await edge(data,mac.saved().access)).status,403)
})
// A valid proof is single use even under concurrent requests.
await fakeMac.publish(mac.saved(),async()=>({...snapshot.devices.find(d=>d.device===row.device).payload,
 collected:Date.now()}),async data=>{
 if(data.action==='begin')return (await edge(data,mac.saved().access)).json()
 const attempts=await Promise.all([edge(data,mac.saved().access),edge(data,mac.saved().access)])
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,403])
})
assert.equal((await rest('rpc/read_monitor','POST',{owner:pc.saved().owner})).status,404)
mac.fail()
await mac.tick()
const retained=(await (await rest('rpc/read_monitor')).json()).devices.find(d=>d.device===row.device)
assert.deepEqual(retained.payload.failed,['go'])
assert.equal(retained.payload.meters[0].at,day*86400000+10)
const old={collected:Date.now(),meters:[{id:'go',account,at:day*86400000}]}
assert.notEqual(await signedAttempt(old),200)
assert.equal((await rest('rpc/publish_desktop','POST',{...publish,p_platform:'Windows',
 p_device:pc.saved().device},pc.saved().access)).status,403)
// Ordinary same-owner sessions cannot authorize an installation, even
// with a complete, valid key pair. Only fresh desktop grants can commit it.
const readerToken=reader.saved().access
const capabilities=await handler(new Request(endpoint+'/functions/v1/mac-sync',{
 headers:{Authorization:'Bearer '+readerToken}}))
assert.deepEqual(await capabilities.json(),{selfEnrollment:{Mac:true,Windows:true}})
const before=await (await rest('rpc/read_monitor')).json()
function desktopGrant(body){
 return loginHandler(new Request(endpoint+'/functions/v1/desktop-login',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))
}
async function commitment(key,platform='Mac'){
 return {device:key.keyDevice,platform,key:await key.prepareDevice(),intent:randomUUID()}
}
async function authorize(key,overrides={}){
 const data={...await commitment(key),...overrides}
 const response=await desktopGrant({...data,method:'password',email,password})
 assert.equal(response.status,200)
 const {access_token:access,user:{id:owner}}=await response.json()
 return {access,owner,...data}
}
async function getEnrollment(key,auth){
 let proof
 const stop=Error('Proof captured')
 await assert.rejects(key.publishDevice(auth,
   ()=>assert.fail('Collected before enrollment'),async body=>{
     if(body.action==='enroll'){proof=body;throw stop}
     const response=await edge(body,auth.access)
     assert.equal(response.status,200)
     return response.json()
   }),stop)
 assert.ok(proof)
 assert.ok(!JSON.stringify(proof).includes(key.record.handle))
 return proof
}
for(const platform of ['Windows','Mac']){
 const impostor=await commitment(installation(platform),platform)
 assert.equal((await edge({...impostor,action:'begin'},readerToken)).status,403)
 assert.equal((await edge({...impostor,action:'login'},readerToken)).status,400)
 assert.equal((await edge({...impostor,action:'enroll',nonce:randomUUID()},readerToken)).status,403)
 assert.equal((await rest('rpc/mac_exchange','POST',{p:{action:'login',...impostor}})).status,403)
 assert.equal((await desktopGrant({...impostor,method:'refresh_token',refresh_token:reader.saved().refresh})).status,400)
 assert.equal((await desktopGrant({...impostor,method:'password',access_token:readerToken})).status,400)
}
const registered=installation('Mac')
const authorization=await authorize(registered)
const {access:desktopToken,owner:subject,...binding}=authorization
assert.equal(subject,before.owner)
const requestBinding={action:'begin',...binding}
for(const change of [{device:randomUUID()},{intent:randomUUID()},{platform:'Windows'},
 {key:Buffer.alloc(32).toString('base64')}]){
 assert.equal((await edge({...requestBinding,...change},desktopToken)).status,403)
}
const expired=await getEnrollment(registered,authorization)
sql(`update argus_private.desktop_logins set expires_at=now()-interval '1 minute' where nonce='${expired.nonce}'`)
assert.equal((await edge(expired,desktopToken)).status,403)
const proof=await getEnrollment(registered,authorization)
for(const token of [pc.saved().access,mac.saved().access,readerToken]){
 assert.equal((await edge(proof,token)).status,403)
}
for(const change of [{device:randomUUID()},{intent:randomUUID()},{platform:'Windows'},
 {nonce:randomUUID()},{signature:expired.signature},{publicKey:attacker.record.publicKey}]){
 assert.equal((await edge({...proof,...change},desktopToken)).status,403)
}
const outcomes=await Promise.all([edge(proof,desktopToken),edge(proof,desktopToken)])
assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,403])
assert.equal((await edge(proof,desktopToken)).status,403)
assert.equal((await edge(requestBinding,readerToken)).status,403)
assert.deepEqual((await (await rest('rpc/read_monitor')).json()).devices,before.devices)
sql(`update argus_private.mac_keys set revoked=true where device='${proof.device}'`)
assert.equal((await edge(requestBinding,desktopToken)).status,403)
for(const [key,changes] of [[registered,{}],[registered,{device:randomUUID()}],[installation('Mac'),{device:proof.device}]]){
 const {access,owner,...commit}=await authorize(key,changes)
 assert.equal((await edge({action:'begin',...commit},access)).status,403)
}
const {access:staleAccess,owner:staleOwner,...staleBinding}=await authorize(installation('Windows'),{platform:'Windows'})
assert.equal(staleOwner,before.owner)
const staleSession=JSON.parse(Buffer.from(staleAccess.split('.')[1],'base64url')).session_id
sql(`update auth.sessions set created_at=now()-interval '11 minutes' where id='${staleSession}'`)
assert.equal((await edge({...staleBinding,action:'begin'},staleAccess)).status,403)
const pendingKey=installation('Mac')
const pendingAuth=await authorize(pendingKey)
const pending=await getEnrollment(pendingKey,pendingAuth)
await reader.run('logout')
assert.equal((await rest('rpc/read_monitor','GET',undefined,readerToken)).status,403)
const logout=await fetch('http://127.0.0.1:48926/logout?scope=local',{
 method:'POST',headers:{Authorization:'Bearer '+pendingAuth.access}})
assert.ok(logout.ok)
assert.ok([401,403].includes((await edge(pending,pendingAuth.access)).status))
console.log('Reader isolation, fresh desktop login, session binding and replay checks passed')
sql(`update argus_private.mac_keys set revoked=true where device='${row.device}'`)
assert.match((await mac.tick()).message,/Device verification failed/)
assert.equal(sql(`select revoked from argus_private.mac_keys where device='${row.device}'`),'t')
assert.throws(()=>sql(pinSql(fakeMac.record)),/Conflicting or revoked/)
assert.equal(sql(`select revoked from argus_private.mac_keys where device='${row.device}'`),'t')
const denied=await fetch('http://127.0.0.1:48927/desktop_snapshots',{
 method:'POST',headers:{Authorization:'Bearer '+pc.saved().access,'Content-Type':'application/json'},
 body:JSON.stringify({owner:mac.saved().owner,platform:'Mac',device:randomUUID(),payload:{}})
})
assert.equal(denied.status,403)
assert.equal((await mac.run('logout')).devices.length,0)
// Replace only the upstream identity provider. GoTrue issues and exchanges the real PKCE grant.
const browserEmail=randomUUID()+'@example.org'
const browser=paired('Mac',30,async target=>{
 const params=new URL(target).searchParams
 const callback=params.get('redirect_to')
 assert.equal(callback,'http://127.0.0.1:48929/auth/callback')
 const issued=await fetch('http://127.0.0.1:48926/signup',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({email:browserEmail,password,code_challenge:params.get('code_challenge'),
     code_challenge_method:params.get('code_challenge_method')})
 })
 assert.ok(issued.ok)
 const code=await confirm(browserEmail)
 await fetch(callback+'?code='+encodeURIComponent(code))
})
const signedIn=await browser.run('github',true)
assert.equal(signedIn.email,browserEmail,signedIn.message)
assert.equal(signedIn.enabled,true)
assert.equal(browser.registrations(),1)
assert.ok(signedIn.last,signedIn.message)
await browser.run('logout')
if(process.env.MOBILE_BROWSER){
 const sessions=[]
 const emptyEmail=randomUUID()+'@example.org'
 for(const address of [email,pc.saved().email,emptyEmail]){
   const viewer=client('Mac',0)
   await viewer.login(address,address===emptyEmail)
   const {owner,access,expires}=viewer.saved()
   sessions.push({owner,access,expires})
 }
 await (await import('./mobile-browser.mjs')).check(...sessions,email,password)
}
const newMac=paired('Mac',30)
const linked=await newMac.login(otherEmail,false,true)
assert.equal(linked.devices.length,2,linked.message)
assert.ok(linked.last)
assert.equal(newMac.registrations(),1)
assert.equal(newMac.writes(),1)
assert.notEqual(newMac.saved().device,pc.saved().device)
assert.equal((await pc.tick()).devices.length,2)
newMac.key.lose()
assert.match((await newMac.tick()).message,/key unavailable/)
assert.equal(newMac.tick(),undefined)
assert.equal(newMac.key.creates(),1)
sql(`update argus_private.mac_keys set revoked=true where device='${pc.saved().device}'`)
assert.match((await pc.tick()).message,/Upload blocked/)
assert.equal(pc.tick(),undefined)
assert.equal(pc.registrations(),1)
console.log('Local desktop integration passed')
