// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {uuid} from '../_shared/desktop.ts'

export type Provider = 'go' | 'xai' | 'copilot'
export type App = {slug:string, client:string}
export type RequestJSON = (url:string, init:RequestInit)=>Promise<any>

function get(read:RequestJSON, url:string, key:string) {
  return read(url, {method:'GET', headers:{Authorization:'Bearer '+key, Accept:'application/json'}})
}

export async function go(read:RequestJSON, key:string) {
  if (!/^oc_sk_[a-zA-Z0-9_-]{16,256}$/.test(key)) throw 400
  const me = await get(read, 'https://opencode.ai/console/api/v2/me', key)
  if (me.permissions !== 'restricted' || !['personal_key','service_key'].includes(me.credential?.kind) ||
    !Array.isArray(me.scopes) || me.scopes.length !== 1 || me.scopes[0] !== 'usage:read') throw 403
  const {usage} = await get(read, 'https://opencode.ai/inference/go/v1/usage', key)
  const windows = ['rolling','weekly','monthly'].map(period => {
    const {status, percent, resetsAt} = usage[period]
    const reset = Date.parse(resetsAt)
    if (!['ok','rate-limited'].includes(status) || !Number.isInteger(percent) || percent < 0 || percent > 100 ||
      typeof resetsAt !== 'string' || !Number.isFinite(reset)) throw 502
    return {remaining:status === 'ok' ? 100 - percent : 0, reset}
  })
  return {provider:'go', windows}
}

export async function prepaid(read:RequestJSON, key:string) {
  if (!/^xai-[a-zA-Z0-9_-]{16,256}$/.test(key)) throw 400
  const base = 'https://management-api.x.ai'
  const {scope, scopeId, teamId, acls} = await get(read, base+'/auth/management-keys/validation', key)
  if (scope !== 'SCOPE_TEAM' || typeof teamId !== 'string' || !uuid.test(teamId) || scopeId !== teamId ||
    !Array.isArray(acls) || acls.length !== 1 || acls[0] !== 'team-token:endpoint:ListPrepaidBalanceChanges') throw 403
  const {total} = await get(read, base+'/v1/billing/teams/'+teamId+'/prepaid/balance', key)
  // The billing ledger books purchases as negative USD cents and spending as positive.
  if (typeof total?.val !== 'string' || !/^-?\d{1,14}$/.test(total.val)) throw 502
  return {provider:'xai', cents:-Number(total.val) || 0}
}

const api = 'https://api.github.com'
function github(read:RequestJSON, path:string, token?:string) {
  return read(api+path, {method:'GET', headers:{'User-Agent':'ArgusLens-Mobile',
    'X-GitHub-Api-Version':'2026-03-10', Accept:'application/vnd.github+json',
    ...(token ? {Authorization:'Bearer '+token} : {})}})
}

export function configuredApp(app:App) {
  return !!app.client.trim() && /^[a-z0-9-]{1,100}$/.test(app.slug)
}

// Use a dedicated public GitHub App. Never reuse the app used for Supabase sign-in.
export async function checkApp(read:RequestJSON, app:App) {
  if (!configuredApp(app)) throw 503
  const {client_id, permissions} = await github(read, '/apps/'+app.slug)
  if (client_id !== app.client || permissions?.plan !== 'read' ||
      Object.entries(permissions).some(([k,v]) => !['plan','metadata'].includes(k) || v !== 'read')) throw 403
}

export function githubLogin(read:RequestJSON, client:string, code?:string) {
  const body = new URLSearchParams({client_id:client})
  if (code) {
    body.set('device_code', code)
    body.set('grant_type', 'urn:ietf:params:oauth:grant-type:device_code')
  }
  return read('https://github.com/login/'+(code ? 'oauth/access_token' : 'device/code'),
    {method:'POST', headers:{Accept:'application/json'}, body})
}

export async function credits(read:RequestJSON, token:string, date:Date) {
  const {login} = await github(read, '/user', token)
  if (typeof login !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(login)) throw 502
  const year = date.getUTCFullYear(), month = date.getUTCMonth()+1
  const report = await github(read, '/users/'+login+'/settings/billing/ai_credit/usage?year='+year+'&month='+month, token)
  if (report.user !== login || report.timePeriod?.year !== year ||
    (report.timePeriod.month != null && report.timePeriod.month !== month) || !Array.isArray(report.usageItems)) throw 502
  let used:number|null = null
  for (const item of report.usageItems) {
    if (item.product !== 'Copilot AI Credits') continue
    if (item.unitType !== 'ai-credits' || !Number.isFinite(item.grossQuantity) || item.grossQuantity < 0) throw 502
    used = (used ?? 0) + item.grossQuantity
    if (!Number.isFinite(used)) throw 502
  }
  return {provider:'copilot', used, period:date.toISOString().slice(0,7)}
}
