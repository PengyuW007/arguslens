// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Explicit operator check. No sign-in, provider credentials or account data.
import assert from 'node:assert/strict'
import {checkApp} from '../supabase/functions/provider-read/providers.ts'
import {desktopConfig} from '../src/main/desktop.ts'

const {url,key} = desktopConfig({})
const origin = 'https://arguslens-mobile.pages.dev'
const foreign = 'https://untrusted.example'
assert.deepEqual(process.argv.slice(2), ['--production'], 'Pass --production to check the hosted gateway.')
assert.match(key,/^sb_publishable_/)
async function check(method,site,status,publicKey=false) {
  const options = method === 'OPTIONS'
  const headers = {origin:site,...(options ? {
    'Access-Control-Request-Method':'POST',
    'Access-Control-Request-Headers':'authorization,apikey,content-type'
  } : {'Content-Type':'application/json'}),...(publicKey ? {apikey:key} : {})}
  const response = await fetch(url+'/functions/v1/provider-read',{
    method, headers, redirect:'error', credentials:'omit', signal:AbortSignal.timeout(12000),
    body:options ? undefined : JSON.stringify({action:'available'})
  })
  assert.equal(response.status,status)
  const allowed = response.headers.get('Access-Control-Allow-Origin')
  if (site === foreign) assert.equal(allowed,null)
  else if (options || publicKey) {
    assert.equal(allowed,origin)
    assert.equal(response.headers.get('Cache-Control'),'no-store')
    if (options) {
      assert.equal(response.headers.get('Access-Control-Allow-Methods'),'POST')
      const names = response.headers.get('Access-Control-Allow-Headers').toLowerCase().split(/,\s*/)
      for (const name of ['authorization','apikey','content-type']) assert.ok(names.includes(name))
    } else assert.ok((await response.text())==='{}','Expected an empty error object')
  }
  await response.body?.cancel().catch(()=>{})
  console.log(method,site,publicKey?'publishable key only':'no credentials',status)
}

await check('OPTIONS',origin,204)
await check('OPTIONS',foreign,403)
await check('POST',origin,401)
await check('POST',origin,401,true)
await check('POST',foreign,403,true)

// Check the public registration with the production adapter, without starting a device flow.
await checkApp(async (path,init)=>{
  assert.equal(path,'https://api.github.com/apps/arguslens-quota-reader')
  assert.equal(init.method,'GET')
  assert.equal(new Headers(init.headers).has('authorization'),false)
  const response = await fetch(path,{...init,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)})
  assert.equal(response.status,200)
  const registration = await response.json()
  assert.equal(registration.id,6399606)
  assert.equal(registration.owner.login,'PengyuW007')
  assert.deepEqual(registration.permissions,{plan:'read'})
  assert.deepEqual(registration.events,[])
  return registration
},{slug:'arguslens-quota-reader',client:'Iv23limdmSjbJf5WJDGV'})
console.log('Public GitHub App identity and Plan read permission verified')
