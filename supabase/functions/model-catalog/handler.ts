// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {catalogJSON} from './json.ts'

const cors = {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Methods':'GET, OPTIONS'}
const lifetime = 60 * 60 * 1000
const record = (value:unknown):value is Record<string,unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const name = (value:unknown) => typeof value === 'string' && value.trim() && value.length <= 512 &&
  !/[\u0000-\u001f\u007f]/.test(value) ? value : undefined
const amount = (value:unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
const tokens = (value:unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined

// Only project display fields. Keep dictionary keys for the client's v1 parser.
function project(value:unknown) {
  if (!record(value)) throw Error('Invalid catalog')
  const providers:Record<string,unknown> = Object.create(null)
  let count = 0
  for (const [id, p] of Object.entries(value)) {
    if (!name(id) || !record(p) || p.id !== id || !record(p.models)) continue
    const models:Record<string,unknown> = Object.create(null)
    for (const [key, m] of Object.entries(p.models)) {
      if (!name(key) || !record(m) || m.id !== key) continue
      if (++count > 50000) throw Error('Too many models')
      const limit = record(m.limit) ? m.limit : {}
      const cost = record(m.cost) ? m.cost : {}
      models[key] = {
        id:key, name:name(m.name),
        limit:{context:tokens(limit.context), output:tokens(limit.output)},
        cost:{input:amount(cost.input), output:amount(cost.output),
          cache_read:amount(cost.cache_read), cache_write:amount(cost.cache_write)}
      }
    }
    if (Object.keys(models).length) providers[id] = {id, name:name(p.name), models}
  }
  if (!count) throw Error('Empty catalog')
  return providers
}

export function catalogHandler(request = fetch, now = Date.now) {
  let cache:{at:number, body:string} | undefined
  let pending:Promise<void> | undefined
  async function update() {
    const response = await request('https://models.dev/api.json', {
      redirect:'error', credentials:'omit', signal:AbortSignal.timeout(20000)
    })
    const providers = project(await catalogJSON(response))
    const at = now()
    const body = JSON.stringify({at, providers})
    if (new TextEncoder().encode(body).length > 24 * 1024 * 1024) throw Error('Catalog too large')
    cache = {at, body}
  }
  return async (req:Request) => {
    if (req.method === 'OPTIONS') return new Response(null, {status:204, headers:cors})
    if (req.method !== 'GET') return new Response(null, {status:405, headers:{...cors, Allow:'GET, OPTIONS'}})
    if (new URL(req.url).search) return new Response(null, {status:400, headers:cors})
    try {
      if (!cache || now() < cache.at || now() - cache.at >= lifetime) {
        await (pending ??= update().finally(() => {pending = undefined}))
      }
      const seconds = Math.max(0, Math.floor((cache!.at + lifetime - now()) / 1000))
      return new Response(cache!.body, {headers:{
        ...cors, 'Content-Type':'application/json', 'Cache-Control':'public, max-age=' + seconds
      }})
    } catch {
      return new Response(null, {status:502, headers:{...cors, 'Cache-Control':'no-store'}})
    }
  }
}
