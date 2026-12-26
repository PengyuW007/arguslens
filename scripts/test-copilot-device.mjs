// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {checkApp,credits,githubLogin} from '../supabase/functions/provider-read/providers.ts'

const app = {slug:'arguslens-quota-reader',client:'Iv23limdmSjbJf5WJDGV'}
async function read(path,init) {
  const result = await fetch(path,{...init,redirect:'error',credentials:'omit',cache:'no-store',
    signal:AbortSignal.timeout(12000)})
  if (!result.ok) throw result.status
  return result.json()
}

// Only the explicit usage mode redeems a token for a single monthly reading.
export async function begin(request=read,now=Date.now,usage=false) {
  await checkApp(request,app)
  const {device_code,user_code,interval,expires_in,verification_uri} = await githubLogin(request,app.client)
  if (verification_uri !== 'https://github.com/login/device' ||
      typeof device_code !== 'string' || !/^[\w-]{40}$/.test(device_code) ||
      typeof user_code !== 'string' || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(user_code) ||
      !Number.isSafeInteger(interval) || interval<1 || !Number.isSafeInteger(expires_in) || expires_in<1)
    throw Error('Invalid device challenge')
  const until = now()+1000*Math.min(expires_in,900)
  let wait = interval*1000
  let next = now()+wait
  let state = 'waiting', reading, statusCode, stage
  return {
    status() {
      if (state==='waiting' && now()>=until) state='expired'
      if (state==='waiting') return {state,code:user_code,until}
      if (reading) return {state,reading}
      if (state==='unavailable') return {state,stage,statusCode}
      return {state}
    },
    async poll() {
      if (this.status().state!=='waiting' || now()<next) return
      next = Infinity
      const {error,access_token} = await githubLogin(request,app.client,device_code)
      if (error==='authorization_pending' || error==='slow_down') {
        if (error==='slow_down') wait+=5000
        next=now()+wait
      } else if (error==='access_denied') state='denied'
      else if (error==='expired_token') state='expired'
      else if (!error && typeof access_token==='string' && /^ghu_[a-zA-Z0-9_]{16,512}$/.test(access_token)) {
        await checkApp(request,app)
        state='authorized'
        if (usage) {
          try {
            reading=await credits((url,init)=>{
              stage=url==='https://api.github.com/user'?'identity':'usage'
              return request(url,init)
            },access_token,new Date(now()))
            state=reading.used===null?'empty':'measured'
          } catch (reason) {
            statusCode=Number.isInteger(reason) && reason>=400 && reason<=599 ? reason : undefined
            state='unavailable'
          }
        }
      } else state='failed'
    }
  }
}

function page({state,code,until,reading,statusCode,stage},usage) {
  const messages = {
    waiting:'Approve with a dedicated test account',
    authorized:'Authorization verified',
    measured:'Personal Copilot credits used',
    empty:'No personal Copilot usage reported',
    unavailable:'Authorized, but the report could not be verified',
    denied:'Authorization declined',
    expired:'Device code expired',
    failed:'Could not verify authorization'
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  ${code?'<meta http-equiv="refresh" content="4">':''}
  <title>ArgusLens · Copilot authorization test</title>
  <style>body{background:#0b1118;color:#edf5fc;font:16px/1.55 system-ui;margin:0;padding:6vh 5vw}
  main{max-width:440px;margin:auto;background:#111d29;border:1px solid #294158;padding:24px;border-radius:20px}
  h1{font-size:23px;line-height:1.25}small,code{color:#6bedcf}code{display:block;font-size:30px;letter-spacing:2px}
  a{display:block;text-align:center;background:#72ead1;color:#10242a;padding:12px;font-weight:650;text-decoration:none;border-radius:12px}p{color:#bdcfdd}</style>
  <main><small>ARGUSLENS · COPILOT TEST</small><h1>${messages[state]}</h1>
  ${reading?`<p>${reading.period} · UTC</p><code>${reading.used===null?'Unknown':reading.used+' AI credits'}</code><p>Compare with the personal usage report in GitHub Billing. Organization usage is excluded.</p>`:''}
  ${stage?`<p>Check failed at ${stage}. ${statusCode?'HTTP '+statusCode:'Unexpected response or network error.'} No balance was inferred.</p>`:''}
  ${code?`<p>Open GitHub and enter this code. Confirm <b>ArgusLens Quota Reader</b> requests only Plan read access. Cancel if you see a personal account or additional permissions.</p>
  <code>${code}</code><p>Expires in ${Math.ceil((until-Date.now())/60000)} min. Keep this tab open.</p>
  <a target="_blank" rel="noopener noreferrer" href="https://github.com/login/device">Continue on GitHub ↗</a>`:
  '<a href="https://github.com/settings/apps/authorizations" rel="noreferrer">Review or revoke on GitHub</a>'}
  <p>${usage?'This test reads your GitHub login and this month’s personal AI credit report once. Only the total is displayed locally. Tokens are discarded.':'This local test discards tokens and reads no account or billing data.'} GitHub retains any approved grant until revoked.</p></main></html>`
}

async function start() {
  const usage=process.argv.length===4 && process.argv[3]==='--usage'
  if ((!usage && process.argv.length!==3) || process.argv[2]!=='--live') throw Error('Explicit --live required')
  const path='/'+randomUUID()
  let flow=await begin(read,Date.now,usage)
  const server=createServer((req,res)=>{
    if (req.method!=='GET' || req.headers.host!=='127.0.0.1:'+server.address().port ||
      req.url!==path || req.headers['sec-fetch-mode']!=='navigate') return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'",
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'})
    res.end(page(flow.status(),usage))
  })
  server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+path))
  async function tick() {
    try { await flow.poll() } catch { flow={status:()=>({state:'failed'})} }
    const result=flow.status()
    if (result.state==='waiting') return setTimeout(tick,1000)
    flow={status:()=>result}
    console.log('Device test:',result.state,result.stage??'',result.statusCode??'')
    setTimeout(()=>server.close(),300000)
  }
  await tick()
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  start().catch(()=>{console.error('Unable to start device authorization. Check the public registration and device flow settings.');process.exitCode=1})
