// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Buffer} from 'node:buffer'
import {identity, input} from '../_shared/desktop.ts'
import {type App, checkApp, configuredApp, credits, go, githubLogin, prepaid, type Provider, type RequestJSON} from './providers.ts'

type Config = {url:string, anon:string, origin:string, secret:string, app:App, enabled?:string}
type Grant = {provider:Provider, key:string, until:number, poll?:number, interval?:number}

// Opaque, short-lived grants for one Auth session. No database or service-role key.
async function tickets(config:Config, owner:string, session:string) {
  const bytes = Buffer.from(config.secret, 'base64')
  if (bytes.length !== 32) return null
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt','decrypt'])
  const additionalData = Buffer.from(JSON.stringify(['provider-read-v1',config.url,owner,session,config.app]))
  return {
    async seal(grant:Grant) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,Buffer.from(JSON.stringify(grant)))
      return Buffer.concat([iv,new Uint8Array(data)]).toString('base64url')
    },
    async open(ticket:string):Promise<Grant> {
      try {
        const data = Buffer.from(ticket,'base64url')
        const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData},key,data.subarray(12))
        const grant = JSON.parse(Buffer.from(plain).toString())
        if (grant.until > Date.now()) return grant
      } catch { /* Never distinguish a wrong owner from a malformed grant. */ }
      throw 410
    }
  }
}

async function limited(response:Response) {
  if (!response.body) throw 502
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 1_048_576) throw 502
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

export function providerRead(config:Config, request=fetch) {
  const {origin, url, anon, app} = config
  const allow = new Set(config.enabled?.split(',').map(id=>id.trim()))
  const requested = (['go','xai','copilot'] as const).filter(id=>allow.has(id))
  const providers = requested.filter(id=>id !== 'copilot' || configuredApp(app))
  function requireEnabled(id:Provider) {
    if (!providers.includes(id)) throw 503
  }
  const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type','Cache-Control':'no-store',Vary:'Origin'}
  const reply = (status:number, body:object={}) => Response.json(body,{headers,status})
  return async (req:Request) => {
    if (!origin || origin !== req.headers.get('origin') || origin === 'null' || origin === '*') return new Response(null,{status:403})
    if (req.method === 'OPTIONS') return new Response(null,{status:204,headers})
    if (req.method !== 'POST') return reply(405)
    if (!url || !anon) return reply(503)
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(400)
    const authorization = req.headers.get('authorization') ?? ''
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return reply(401)
    const transport = {cache:'no-store', redirect:'error', credentials:'omit',
      signal:AbortSignal.any([req.signal,AbortSignal.timeout(15000)])} as const
    try {
      const auth = await request(url+'/auth/v1/user',{...transport,headers:{apikey:anon,authorization}})
      if (!auth.ok) return reply(auth.status >= 500 ? 503 : 401)
      const user = await auth.json()
      if (user.is_anonymous) return reply(401)
      const {owner,session} = identity(authorization.slice(7),user.id)
      // Only verified sessions get a coarse setup status. Never inspect a
      // submitted key or ticket when the whole service is disabled.
      if (!requested.length) return reply(503,{reason:'providers_disabled'})
      const access = providers.length ? await tickets(config,owner,session) : null
      if (!access) return reply(503,{reason:'setup_incomplete'})
      const {seal,open} = access
      const {action,provider,key,ticket} = await input(req,4096)
      const read:RequestJSON = async (path,init) => {
        const response = await request(path,{...init,...transport})
        if (!response.ok) {
          await response.body?.cancel()
          if (response.status === 429 || (response.status === 403 &&
            response.headers.get('x-ratelimit-remaining') === '0')) throw 429
          throw [401,403].includes(response.status) ? 403 : 502
        }
        return limited(response)
      }
      if (action === 'available') return reply(200,{owner,providers})
      let grant:Grant
      const now = Date.now()
      if (action === 'connect' && (provider === 'go' || provider === 'xai') && typeof key === 'string') {
        requireEnabled(provider)
        grant = {provider,key,until:now+3600000}
      } else if (action === 'connect' && provider === 'copilot' && key === undefined) {
        requireEnabled(provider)
        await checkApp(read,app)
        const result = await githubLogin(read,app.client)
        const {device_code, user_code, expires_in, interval} = result
        if (typeof device_code !== 'string' || !/^[a-zA-Z0-9_-]{40}$/.test(device_code) ||
          typeof user_code !== 'string' || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(user_code) ||
          !Number.isSafeInteger(expires_in) || expires_in < 1 || !Number.isSafeInteger(interval) || interval < 1) throw 502
        const until = now + Math.min(900, expires_in)*1000
        const poll = Date.now()+interval*1000
        return reply(200,{owner,code:user_code,until,wait:interval,ticket:await seal({provider,key:device_code,until,poll,interval})})
      } else if (typeof ticket === 'string' && (action === 'refresh' || action === 'poll')) {
        grant = await open(ticket)
        requireEnabled(grant.provider)
        if (action === 'poll') {
          if (!grant.poll || !grant.interval || grant.provider !== 'copilot') throw 400
          if (now < grant.poll) return reply(200,{owner,ticket,wait:Math.ceil((grant.poll-now)/1000)})
          const result = await githubLogin(read,app.client,grant.key)
          if (result.error === 'authorization_pending' || result.error === 'slow_down') {
            if (result.error === 'slow_down') grant.interval += 5
            grant.poll = Date.now()+grant.interval*1000
            return reply(200,{owner,ticket:await seal(grant),wait:grant.interval})
          }
          if (result.error === 'expired_token') throw 410
          if (result.error === 'access_denied') throw 403
          if (result.error) throw 502
          if (typeof result.access_token !== 'string' || !/^ghu_[a-zA-Z0-9_]{16,512}$/.test(result.access_token)) throw 502
          grant = {provider:'copilot',key:result.access_token,until:now+3600000}
        } else if (grant.poll) throw 400
      } else throw 400

      if (grant.provider === 'copilot') await checkApp(read,app)
      const reading = grant.provider === 'go' ? await go(read,grant.key)
        : grant.provider === 'xai' ? await prepaid(read,grant.key) : await credits(read,grant.key,new Date(now))
      if (Date.now() >= grant.until) throw 410
      return reply(200,{owner,reading,at:now,until:grant.until,ticket:await seal(grant)})
    } catch (error) {
      return reply(typeof error === 'number' && [400,401,403,410,413,429,503].includes(error) ? error : 502)
    }
  }
}
