// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Session} from '../auth-client.ts'

declare const SERVICE:string
declare const PUBLIC_KEY:string

export type PinSession = Pick<Session,'owner'|'access'|'expires'>
export type Change = {add:string[]} | {remove:string}
export const pinField = 'arguslens_catalog_pins_v1'

// User metadata may also be included in access tokens. Keep this preference
// small and never use it for authorization, provider access or routing.
export class PinLimit extends Error {}
function checkIds(value:unknown):string[] {
  if (!Array.isArray(value) || value.some(id=>typeof id !== 'string' || !id.trim() ||
      id.length > 512 || /[\u0000-\u001f\u007f]/.test(id))) throw Error('Invalid provider IDs')
  if (new TextEncoder().encode(JSON.stringify(value)).length > 1024) throw new PinLimit()
  return [...new Set(value)]
}

async function request(session:PinSession, signal:AbortSignal, pins?:string[]) {
  signal.throwIfAborted()
  if (!session.owner || !session.access || !(session.expires > Date.now())) throw Error('Session expired')
  const response = await fetch(SERVICE+'/auth/v1/user',{
    method:pins ? 'PUT' : 'GET', credentials:'omit', redirect:'error', cache:'no-store',
    referrerPolicy:'no-referrer', signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
    headers:{apikey:PUBLIC_KEY, Authorization:'Bearer '+session.access,
      ...(pins ? {'Content-Type':'application/json'} : {})},
    body:pins ? JSON.stringify({data:{[pinField]:pins}}) : undefined
  })
  if (!response.ok) throw Error('Account preferences unavailable')
  const user = await response.json()
  signal.throwIfAborted()
  if (user?.id !== session.owner || !(session.expires > Date.now())) throw Error('Session changed')
  const metadata = user.user_metadata
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw Error('Invalid profile')
  const result = checkIds(Object.hasOwn(metadata,pinField) ? metadata[pinField] : [])
  if (pins && (!Object.hasOwn(metadata,pinField) || JSON.stringify(result) !== JSON.stringify(pins))) {
    throw Error('Unconfirmed preference update')
  }
  return result
}

// Read before editing to preserve changes made since this catalog opened.
// Retrying a desired state never toggles a previously accepted change back.
export async function accountPins(session:PinSession, signal:AbortSignal, change?:Change) {
  const current = await request(session,signal)
  if (!change) return current
  const next = 'remove' in change ? current.filter(id=>id !== change.remove)
    : [...change.add.filter(id=>!current.includes(id)),...current]
  const pins = checkIds(next)
  return JSON.stringify(current) === JSON.stringify(pins) ? current : request(session,signal,pins)
}
