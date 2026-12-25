// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mobileAuth} from '../scripts/mobile-auth.mjs'
import {createAuth} from '../src/mobile/auth-client.ts'

const env = {MOBILE_AUTH_ENABLED:'1', MOBILE_AUTH_URL:'https://example.test',
  MOBILE_AUTH_KEY:'sb_publishable_mock', MOBILE_AUTH_PROVIDERS:'google,github'}
const config = mobileAuth(env)

test('Mobile Auth requires explicit public configuration', () => {
  assert.equal(mobileAuth({ARGUSLENS_SUPABASE_URL:env.MOBILE_AUTH_URL}), null)
  for (const override of [{MOBILE_AUTH_KEY:'sb_secret_mock'}, {MOBILE_AUTH_URL:'http://example.test'},
    {MOBILE_AUTH_URL:'https://example.test/path'}, {MOBILE_AUTH_PROVIDERS:'unknown'}]) {
    assert.throws(() => mobileAuth({...env, ...override}))
  }
})

function fixture(t) {
  const store = new Map()
  const calls = []
  const state = {owner:'first', status:200}
  const location = {origin:'https://mobile.test', pathname:'/app/', search:'', hash:'',
    assign(url) { state.redirect = new URL(url) }}
  const globals = {location, history:{replaceState(_,unused,path) {
    assert.equal(path, location.pathname)
    location.search = location.hash = ''
  }}, sessionStorage:{setItem:(key,value)=>store.set(key,value), getItem:key=>store.get(key),
    removeItem:key=>store.delete(key)}, async fetch(url, options) {
    assert.ok(url.startsWith(config.url + '/auth/v1/'))
    assert.equal(options.credentials, 'omit')
    calls.push({url:new URL(url), body:JSON.parse(options.body), headers:options.headers})
    if (state.wait) await state.wait
    return Response.json(url.includes('/token?') ? {user:{id:state.owner}, access_token:'access',
      refresh_token:'private', expires_in:3600} : {id:'first'}, {status:state.status})
  }}
  for (const [key,value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key])
  }
  const client = createAuth(config,(session,message)=>Object.assign(state,{session,message}))
  return {client,state,store,calls}
}

test('Registration and resend never accept a session from email links', async t => {
  const {client,state,store,calls} = fixture(t)
  await client.signup('example@example.test','synthetic')
  await client.resend('example@example.test')
  assert.equal(calls[0].body.code_challenge_method,'s256')
  assert.equal(calls[1].body.type,'signup')
  for (const {url} of calls) assert.equal(url.searchParams.get('redirect_to'),'https://mobile.test/app/?confirm=1')
  location.search = '?confirm=1&code=discard'
  location.hash = '#access_token=ignore'
  await client.start()
  assert.equal(location.hash,'')
  assert.equal(state.session,null)
  assert.equal(store.size,0)
  assert.equal(calls.length,2)
})

test('OAuth exchanges only a pending single-use PKCE verifier', async t => {
  const {client,state,calls} = fixture(t)
  for (const provider of config.providers) {
    await client.oauth(provider)
    const params = state.redirect.searchParams
    assert.equal(params.get('provider'),provider)
    location.search = '?code=mock'
    await client.start()
    const {body} = calls.at(-1)
    assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),params.get('code_challenge'))
    client.logout()
    location.search = '?code=replay'
    await assert.rejects(client.start())
  }
})

test('Refresh stays private, coalesces and rejects owner changes on restore', async t => {
  const {client,state,store,calls} = fixture(t)
  await client.login('test@example.test','synthetic')
  assert.ok(state.session.expires > Date.now()+3500000)
  assert.ok(!JSON.stringify(state.session).includes('private'))
  assert.ok(!JSON.stringify([...store]).includes('synthetic'))
  await Promise.all([client.refresh(), client.refresh()])
  assert.equal(calls.length,2)
  assert.equal(calls[1].body.refresh_token,'private')
  state.owner = 'second'
  await client.start()
  assert.equal(state.session,null)
  assert.equal(store.size,0)
})

test('Late refresh cannot resurrect a signed-out account or replace the next one', async t => {
  const {client,state,store,calls} = fixture(t)
  await client.login('first@example.test','synthetic')
  const pending = Promise.withResolvers()
  state.wait = pending.promise
  const rotation = client.refresh()
  client.logout()
  assert.equal(store.size,0)
  assert.equal(calls.at(-1).url.search,'?scope=local')
  state.wait = null
  state.owner = 'second'
  await client.login('second@example.test','synthetic')
  state.owner = 'first'
  pending.resolve()
  await rotation
  assert.equal(state.session.owner,'second')
  state.status = 401
  await client.refresh()
  assert.equal(state.session,null)
  assert.match(state.message,/expired/)
})

test('Expiry hides the account while the replacement token is pending', async t => {
  const {client,state} = fixture(t)
  await client.login('test@example.test','synthetic')
  const now = state.session.expires
  t.mock.method(Date,'now',()=>now)
  const pending = Promise.withResolvers()
  state.wait = pending.promise
  client.check()
  assert.equal(state.session,null)
  pending.resolve()
  await client.refresh()
  assert.ok(state.session.expires > now)
})
