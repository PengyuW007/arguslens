// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Session} from '../auth-client.ts'

declare const SERVICE:string
declare const PUBLIC_KEY:string

export const providers = {go:'OpenCode Go', xai:'xAI', copilot:'GitHub Copilot'}
export type Provider = keyof typeof providers
type Meter = {remaining:number, reset:number}
export type Connection = {ticket:string, until:number, at:number, reading:
  {provider:'go',windows:Meter[]} | {provider:'xai',cents:number} |
  {provider:'copilot',used:number|null,period:string}}
type Payload = {action:'available'} | {action:'connect',provider:Provider,key?:string} |
  {action:'refresh'|'poll',ticket:string}

export type SetupIssue = 'providers_disabled' | 'provider_unavailable' | 'setup_incomplete'
export function setupIssue(value:unknown):SetupIssue|undefined {
  return value==='providers_disabled' || value==='provider_unavailable' || value==='setup_incomplete' ? value : undefined
}
export function readError(reason:unknown) {
  return typeof reason==='number' ? reason : setupIssue(reason) ?? 502
}

export async function send(session:Session, signal:AbortSignal, body:Payload) {
  if (session.expires <= Date.now()) throw 401
  const response = await fetch(SERVICE+'/functions/v1/provider-read',{
    method:'POST', cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+session.access,'Content-Type':'application/json'},
    signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]), body:JSON.stringify(body)
  })
  if (response.status===503) {
    const details = await response.json().catch(()=>null)
    signal.throwIfAborted()
    if (session.expires<=Date.now()) throw 401
    throw setupIssue(details?.reason) ?? 503
  }
  if (!response.ok) throw response.status
  const result = await response.json()
  signal.throwIfAborted()
  if (session.expires <= Date.now() || result?.owner !== session.owner) throw 401
  return result
}

export function connection(provider:Provider, value:Connection, previous?:Connection):Connection {
  const {ticket, until, at, reading} = value
  // Refresh can rotate the ticket, never its original deadline or provider.
  if (previous && (previous.reading.provider!==provider || previous.until!==until || at<=previous.at)) throw 502
  if (typeof ticket !== 'string' || !ticket || !Number.isSafeInteger(until) || until <= Date.now() ||
      !Number.isSafeInteger(at) || at<=0 || !Number.isFinite(new Date(at).getTime()) ||
      at >= until || until-at > 3600000 || reading?.provider !== provider) throw 502
  if (reading.provider === 'go' && (!Array.isArray(reading.windows) || reading.windows.length !== 3 ||
      !reading.windows.every(w => Number.isInteger(w.remaining) && w.remaining >= 0 && w.remaining <= 100 &&
        Number.isFinite(new Date(w.reset).getTime()) && Number.isSafeInteger(w.reset) && w.reset>at))) throw 502
  if (reading.provider === 'xai' && !Number.isSafeInteger(reading.cents)) throw 502
  if (reading.provider === 'copilot' && (reading.period!==new Date(at).toISOString().slice(0,7) ||
      (reading.used !== null && (!Number.isFinite(reading.used) || reading.used < 0)))) throw 502
  return {ticket,until,at,reading}
}
