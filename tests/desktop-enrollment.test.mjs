// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {desktop} from '../src/main/desktop.ts'
import {desktopLogin} from '../supabase/functions/desktop-login/handler.ts'
import {mkdtempSync,readdirSync,readFileSync,rmSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {windowsKey,desktopKeys} from '../src/main/desktop-auth.ts'
import {macSync} from '../supabase/functions/mac-sync/handler.ts'
import {installation,mockPublisher} from './enrollment-fixture.mjs'

const owner=randomUUID(),session=randomUUID(),device=randomUUID()
const access='test.'+Buffer.from(JSON.stringify({sub:owner,session_id:session})).toString('base64url')+'.test'
const email='fixture@example.org',url='https://local.supabase.co'
const login={action:'login',email,password:'testing-only',sync:true}
const credentials={access_token:access,refresh_token:'synthetic-refresh',expires_in:3600,user:{id:owner,email}}
const empty=()=>({day:1,meters:[],usage:[]})

test('Publication waits for this device receipt and distinguishes download failure from enrollment',async()=>{
  let saved,receipt,mode='empty',writes=0
  const app=desktop({url,key:'sb_publishable_mock',keyDevice:device,platform:'Mac',publishDevice:mockPublisher,
    read:()=>saved,write:value=>saved=value,collect:async()=>empty(),
    request:async (path,init)=>{
      if(path.includes('/auth/'))return Response.json(credentials)
      if(path.endsWith('read_monitor')){
        if(mode==='offline')throw Error()
        const devices=mode==='empty'?[]:[{...receipt,device:mode==='other'?randomUUID():device}]
        return Response.json({owner,devices})
      }
      writes++
      receipt={...JSON.parse(init.body),platform:'Mac',received:Date.now()}
      return Response.json({})
    }})
  const first=await app.run(login)
  assert.equal(first.enabled,true)
  assert.equal(writes,1)
  assert.equal(first.last,undefined)
  mode='other'
  assert.equal((await app.tick()).last,undefined)
  mode='offline'
  assert.match((await app.tick()).message,/Snapshot download/)
  assert.equal(writes,2)
  mode='current'
  assert.ok((await app.tick()).last)
  assert.equal(saved.intent,undefined)
})

for(const action of ['stop','cancel']){
 test(action+' during first collection prevents upload across restart and an ordinary login',async()=>{
  let saved,writes=0
  const started=Promise.withResolvers(),finish=Promise.withResolvers()
  const options={url,key:'sb_publishable_mock',keyDevice:device,platform:'Windows',publishDevice:mockPublisher,
    read:()=>saved,write:value=>saved=value,collect:async()=>{started.resolve();await finish.promise;return empty()},
    request:async path=>{
      if(path.includes('/auth/'))return Response.json(credentials)
      if(path.endsWith('read_monitor'))return Response.json({owner,devices:[]})
      writes++
      return Response.json({})
    }}
  const app=desktop(options)
  const first=app.run(login)
  await started.promise
  assert.ok(saved.intent)
  const stopped=app.run({action})
  finish.resolve()
  await first
  assert.equal((await stopped).enabled,false)
  assert.equal(saved.intent,undefined)
  const restored=desktop(options)
  assert.equal(restored.tick(),undefined)
  await restored.run({action:'logout'})
  assert.equal((await restored.run({...login,sync:false})).enabled,false)
  assert.equal(writes,0)
 })
}

test('Both unprovisioned platforms remain read-only even with a sync flag and an old Windows grant',async()=>{
  for(const platform of ['Windows','Mac']){
    let saved={owner,email,device,enabled:true,slotConsent:true,callConsent:true,monitorConsent:true}
    const app=desktop({platform,url,key:'sb_publishable_mock',read:()=>saved,write:value=>saved=value,
      installationDevice:()=>device,collect:()=>assert.fail(),request:async path=>{
        if(path.includes('/auth/'))return Response.json(credentials)
        assert.ok(path.endsWith('read_monitor'))
        return Response.json({owner,devices:[]})
      }})
    assert.equal(app.tick(),undefined)
    await app.run({action:'logout'})
    assert.equal((await app.run(login)).enabled,false)
    const state=await app.run({action:'start'})
    assert.equal(state.syncMode,'read-only')
    assert.equal(state.last,undefined)
    assert.equal(saved.intent,undefined)
  }
})

test('Only released platforms advertise enrollment and invalid signatures are denied',async()=>{
  for(const [released,selfEnrollment] of [[undefined,{}],[{Mac:false},{}],[{Mac:true},{Mac:true}]]){
    const handler=macSync({url,service:'synthetic',anon:'mock',released},async (path,init)=>{
      if(path.endsWith('/rpc/mac_exchange')){
        assert.deepEqual(JSON.parse(init.body).p,{action:'capabilities',owner,session})
        return Response.json({version:2})
      }
      assert.ok(path.endsWith('/auth/v1/user'))
      return Response.json({id:owner})
    })
    const headers={Authorization:'Bearer '+access}
    const status=await handler(new Request(url,{headers}))
    assert.deepEqual(await status.json(),{selfEnrollment})
    const body=JSON.stringify({action:'enroll',intent:randomUUID(),platform:'Windows',device,key:Buffer.alloc(32).toString('base64'),nonce:randomUUID()})
    assert.equal((await handler(new Request(url,{method:'POST',headers,body}))).status,403)
  }
})

test('Windows requests a nonexportable platform key and never includes the handle or digest in arguments',async()=>{
  const {record}=installation('Windows')
  const handle='ArgusLens-'+randomUUID(),digest=Buffer.alloc(32,7)
  const native=windowsKey('mock',async (exe,args,input)=>{
    assert.ok(exe.endsWith('powershell.exe'))
    const script=Buffer.from(args.at(-1),'base64').toString('utf16le')
    assert.match(script,/Microsoft Platform Crypto Provider/)
    assert.match(script,/CngExportPolicies\]::None/)
    assert.ok(!script.includes(handle)&&!script.includes(digest.toString('base64')))
    if(input.operation==='create')return {handle,point:Buffer.from(record.publicKey,'base64').subarray(-64).toString('base64')}
    assert.deepEqual(input,{operation:'sign',handle,digest:digest.toString('base64')})
    return {signature:'fixture'}
  })
  assert.deepEqual(await native.create(),{handle,publicKey:record.publicKey})
  assert.equal(await native.sign(handle,digest),'fixture')
  await assert.rejects(native.sign('foreign',digest))
})

test('Desktop login requires a fresh grant and limits credentials to the same project Auth endpoint',async()=>{
  const auth=[]
  const config={url,anon:'public',service:'server'}
  const handler=desktopLogin(config,async(path,init)=>{
    auth.push(path)
    if(path.endsWith('/rpc/mac_exchange')){
      assert.deepEqual(JSON.parse(init.body).p,{action:'login',owner,session,project:url,...commitment})
      return Response.json({})
    }
    assert.equal(init.headers.apikey,'public')
    assert.equal(init.headers.Authorization,undefined)
    assert.deepEqual(JSON.parse(init.body),{email,password:login.password})
    return Response.json({...credentials,provider_token:'hidden',user:{...credentials.user,user_metadata:{}}})
  })
  const commitment={platform:'Mac',key:Buffer.alloc(32).toString('base64'),intent:randomUUID(),device}
  const submit=(grant,headers={})=>handler(new Request(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify({...commitment,...grant})}))
  const grant={method:'password',email,password:login.password}
  for(const method of ['password','refresh_token','pkce','token','login']){
    assert.equal((await submit({method,...credentials},{Authorization:'Bearer '+access})).status,400)
  }
  assert.equal((await submit(grant,{Origin:'https://example.org'})).status,400)
  assert.equal((await submit({junk:'x'.repeat(17000)})).status,413)
  assert.deepEqual(auth,[])
  assert.deepEqual(await (await submit({...grant,session:randomUUID(),service:'fake'})).json(),credentials)
  assert.deepEqual(auth,[url+'/auth/v1/token?grant_type=password',url+'/rest/v1/rpc/mac_exchange'])
})

for(const os of ['darwin','win32']){
  test(os+' protects a fallback key, reuses it and fails closed on key loss',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'argus-key-'))
    t.after(()=>rmSync(dir,{recursive:true,force:true}))
    const storage={isEncryptionAvailable:()=>true,encryptString:text=>Buffer.from(text).reverse(),
      decryptString:bytes=>Buffer.from(bytes).reverse().toString()}
    let attempts=0
    const provider={async create(){attempts++;throw Error()},sign:()=>assert.fail()}
    const reopen=()=>desktopKeys(dir,dir,dir,url,storage,os,provider)
    const first=reopen()
    assert.equal(attempts,0)
    const hash=await first.prepareDevice()
    const again=reopen()
    assert.equal(first.keyDevice,again.keyDevice)
    assert.equal(await again.prepareDevice(),hash)
    const file=join(dir,readdirSync(dir).find(path=>path.endsWith('.bin')))
    assert.ok(!readFileSync(file).includes('local:'))
    const local=JSON.parse(storage.decryptString(readFileSync(file))).handle
    assert.ok(local.startsWith('local:'))
    await again.publishDevice({owner,access,device:again.keyDevice},async()=>empty(),async data=>{
      assert.ok(!JSON.stringify(data).includes(local.slice(6)))
      return {nonce:randomUUID()}
    })
    unlinkSync(file)
    await assert.rejects(again.prepareDevice(),error=>error==='invalid-key')
    assert.throws(reopen)
    assert.equal(attempts,1)
    assert.deepEqual(desktopKeys(dir,dir,dir,url,{isEncryptionAvailable:()=>false},os,provider),{})
  })
}

test('Cancel during key preparation does not send the login grant',async()=>{
  const preparing=Promise.withResolvers(),finish=Promise.withResolvers()
  const app=desktop({url,platform:'Windows',key:'sb_publishable_mock',keyDevice:device,
    publishDevice:mockPublisher,prepareDevice:async()=>{
      preparing.resolve()
      await finish.promise
      return Buffer.alloc(32).toString('base64')
    },read:()=>undefined,write:()=>assert.fail(),request:()=>assert.fail('Sent grant after cancellation')})
  const loginRequest=app.run(login)
  await preparing.promise
  const canceled=app.run({action:'cancel'})
  finish.resolve()
  await loginRequest
  assert.equal((await canceled).email,undefined)
})

test('Loss of the installation key at startup persists a pause when storage is still available',async()=>{
  let saved={owner,device,email,enabled:true,signed:true,slotConsent:true,callConsent:true,intent:randomUUID()}
  const options={url,key:'sb_publishable_mock',platform:'Mac',read:()=>structuredClone(saved),
    write:next=>saved=next,request:()=>assert.fail()}
  const locked=desktop(options)
  assert.match((await locked.run({action:'status'})).message,/key unavailable/)
  assert.equal(saved.enabled,false)
  assert.equal(saved.intent,undefined)
  assert.equal(desktop({...options,keyDevice:device,publishDevice:mockPublisher}).tick(),undefined)
})

test('An interrupted first exchange reuses the original login intent on reconnect',async()=>{
  let saved,receipt,attempts=0,committed
  const options={url,key:'sb_publishable_mock',platform:'Windows',keyDevice:device,
    prepareDevice:async()=>Buffer.alloc(32).toString('base64'),
    read:()=>structuredClone(saved),write:next=>saved=next,collect:async()=>empty(),
    publishDevice:async(user,collect,send)=>{
      assert.equal(user.intent,committed)
      if(!attempts++)throw Error()
      return mockPublisher(user,collect,send)
    },request:async(path,init)=>{
      if(path.endsWith('/desktop-login')){
        committed=JSON.parse(init.body).intent
        return Response.json(credentials)
      }
      if(path.endsWith('read_monitor'))return Response.json({owner,devices:receipt?[receipt]:[]})
      receipt={...JSON.parse(init.body),platform:'Windows',received:Date.now()}
      return Response.json({})
    }}
  assert.match((await desktop(options).run(login)).message,/Device authorization.*Offline/)
  assert.ok(committed)
  assert.equal(saved.intent,committed)
  assert.ok((await desktop(options).tick()).last)
  assert.equal(saved.intent,undefined)
  assert.equal(attempts,2)
})
