// Run only against disposable loopback GoTrue, Mailpit and PostgREST instances.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {desktop} from '../src/main/desktop.ts'
import {project,summary} from '../src/shared/desktop.ts'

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
function client(platform,value,open){
 let saved,offline=false,writes=0
 const id=randomUUID()
 const options={
   open,platform,url:'https://local.supabase.co',key:'sb_publishable_local',
   read:()=>saved,write:s=>saved=s,installationDevice:()=>id,
   request(url,init){
     if(offline)throw Error()
     if(init.body&&url.includes('/rest/'))writes++
     const path=url.replace('https://local.supabase.co/auth/v1','http://127.0.0.1:48926')
       .replace('https://local.supabase.co/rest/v1','http://127.0.0.1:48927')
     assert.ok(path.startsWith('http://127.0.0.1:'))
     return fetch(path,init)
   },
   collect:async()=>project([{id:'go',account,at:day*86400000+value,rows:[{period:'weekly',value}]}],
     [{hour:0,provider:'openai',calls:3,tokens:42,usd:1}],day)
 }
 let app=desktop(options)
 return {run:action=>app.run({action}),tick:()=>app.tick(),saved:()=>saved,writes:()=>writes,
   restore(){saved.expires=0;app=desktop(options)},offline:v=>offline=v,
   async login(email,register=true){
     if(register){
       const result=await app.run({action:'signup',email,password})
       assert.match(result.message,/confirmation link/)
       assert.equal(saved,undefined)
       assert.equal((await app.run({action:'login',email,password})).email,undefined)
       await confirm(email)
     }
     const state=await app.run({action:'login',email,password})
     assert.ok(!JSON.stringify([saved,state]).includes(password))
     assert.equal(state.email,email,state.message)
     assert.equal(state.enabled,false)
     assert.equal(state.devices.length,0)
   }}
}
const mac=client('Mac',10),pc=client('Windows',20)
const email=randomUUID()+'@example.org'
await mac.login(email)
assert.equal(mac.writes(),0)
const first=await mac.run('start')
assert.equal(first.devices.length,1,first.message)
await pc.login(email,false)
const second=await pc.run('start')
assert.equal(second.devices.length,2,second.message)
mac.restore()
const both=await mac.tick()
assert.equal(both.devices.length,2,both.message)
assert.equal(summary(both.devices,Date.now()).meters[0].rows[0].value,20)
assert.equal(summary(both.devices,Date.now()).usage.length,1)
mac.offline(true)
const cached=await mac.tick()
assert.match(cached.message,/Offline/)
assert.equal(cached.last,both.last)
mac.offline(false)
assert.equal((await mac.tick()).message,undefined)
assert.equal(mac.writes(),1)
await pc.run('stop')
assert.equal(pc.tick(),undefined)
await pc.run('logout')
assert.equal(pc.saved(),undefined)
await pc.login(randomUUID()+'@example.org')
assert.equal((await pc.run('start')).devices.length,1)
const denied=await fetch('http://127.0.0.1:48927/desktop_snapshots',{
 method:'POST',headers:{Authorization:'Bearer '+pc.saved().access,'Content-Type':'application/json'},
 body:JSON.stringify({owner:mac.saved().owner,platform:'Mac',device:randomUUID(),payload:{}})
})
assert.equal(denied.status,403)
assert.equal((await mac.run('logout')).devices.length,0)
// Replace only the upstream identity provider. GoTrue issues and exchanges the real PKCE grant.
const browserEmail=randomUUID()+'@example.org'
const browser=client('Mac',30,async target=>{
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
const signedIn=await browser.run('github')
assert.equal(signedIn.email,browserEmail,signedIn.message)
assert.equal(signedIn.enabled,false)
await browser.run('logout')
console.log('Local desktop integration passed')
