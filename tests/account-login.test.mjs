// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {authorizeRouter,loginClient} from '../src/main/account-login.ts'
import {cliFixture} from './cli-fixture.mjs'

test('OpenRouter accepts only the matching callback and exchanges a fresh PKCE proof',async()=>{
  let challenge
  const signal=AbortSignal.timeout(5000)
  const key=await authorizeRouter(async url=>{
    const auth=new URL(url)
    assert.equal(auth.origin+auth.pathname,'https://openrouter.ai/auth')
    const p=auth.searchParams
    challenge=p.get('code_challenge')
    assert.equal(p.get('code_challenge_method'),'S256')
    assert.equal(p.has('code_verifier'),false)
    const callback=new URL(p.get('callback_url'))
    assert.equal(callback.hostname,'localhost')
    callback.searchParams.set('code','synthetic')
    callback.searchParams.set('state','wrong')
    assert.equal((await fetch(callback)).status,400)
    callback.searchParams.set('state',p.get('state'))
    assert.equal((await fetch(callback,{method:'POST'})).status,404)
    const response=await fetch(callback)
    assert.equal(response.status,200)
    assert.doesNotMatch(await response.text(),/synthetic/)
  },signal,async(url,options)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/auth/keys')
    assert.equal(options.redirect,'error')
    const body=JSON.parse(options.body)
    assert.equal(body.code,'synthetic')
    assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),challenge)
    return Response.json({key:'sk-or-synthetic'})
  })
  assert.equal(key,'sk-or-synthetic')
})

test('Cancelled and expired logins never exchange credentials',async()=>{
  const controller=new AbortController()
  let requests=0
  for(const [signal,open] of [[controller.signal,async()=>controller.abort()],[AbortSignal.timeout(50),async()=>{}]]){
    await assert.rejects(authorizeRouter(open,signal,async()=>{requests++}))
  }
  assert.equal(requests,0)
})

test('Official CLI login uses fixed arguments and rejects unsuccessful exits',async t=>{
  const {home,install}=cliFixture(t,'argus-login-')
  const paths={home,appData:home,env:{PATH:home,ANTHROPIC_API_KEY:'synthetic'}}
  // Use the private bin directory searched before global installations.
  const update=install('claude',`
    const assert=require('node:assert/strict')
    assert.deepEqual(process.argv.slice(2),['auth','login'])
    assert.equal(process.env.ANTHROPIC_API_KEY,undefined)
  `)
  await loginClient('claude-code',paths,AbortSignal.timeout(15000))
  update('process.exitCode=1')
  await assert.rejects(loginClient('claude-code',paths,AbortSignal.timeout(15000)))
})
