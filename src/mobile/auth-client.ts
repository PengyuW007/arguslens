import {nameInitial} from '../shared/accountIdentity.ts'
type Provider = 'github' | 'google'
export type Config = {url:string, key:string, providers:Provider[]}
export type Session = {owner:string, email?:string, initial?:string, access:string, expires:number}

export async function pkce() {
  const encode = (bytes:Uint8Array) => btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  const verifier = encode(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return {verifier, challenge:{code_challenge:encode(new Uint8Array(digest)), code_challenge_method:'s256'}}
}

export function createAuth(config:Config, publish:(session:Session|null, message:string, restoring?:boolean)=>void) {
  const slot = 'arguslens.mobile.auth:' + config.url
  const pending = slot + ':pkce'
  const base = config.url + '/auth/v1/'
  const home = location.origin + location.pathname
  const emailRedirect = '?redirect_to=' + encodeURIComponent(home + '?confirm=1')
  let current:Session|null = null
  let generation = 0
  let rotation:Promise<void>|undefined

  async function post(path:string, body:object, access?:string) {
    const response = await fetch(base + path, {
      method:'POST', cache:'no-store', credentials:'omit', redirect:'error',
      signal:AbortSignal.timeout(15000), body:JSON.stringify(body),
      headers:{apikey:config.key, 'Content-Type':'application/json',
        ...(access ? {Authorization:'Bearer ' + access} : {})}
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw data?.error_code === 'email_not_confirmed' ? 'confirm' : response.status
    return data
  }

  function clear(message = '') {
    generation++
    current = null
    rotation = undefined
    try {
      sessionStorage.removeItem(slot)
      sessionStorage.removeItem(pending)
    } catch { /* Storage may be blocked. */ }
    publish(null, message)
  }

  async function exchange(grant:string, body:object, owner?:string) {
    const attempt = generation
    const started = Date.now()
    const result = await post('token?grant_type=' + grant, body)
    if (attempt !== generation) return
    const {user, access_token:access, refresh_token:token, expires_in:seconds} = result ?? {}
    if (typeof user?.id !== 'string' || !user.id || (owner && user.id !== owner) ||
        typeof access !== 'string' || !access || typeof token !== 'string' || !token ||
        !Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 604800) throw 401
    const expires = started + seconds * 1000
    if (expires <= Date.now()) throw 401
    sessionStorage.removeItem(pending)
    sessionStorage.setItem(slot, JSON.stringify({owner:user.id, token}))
    current = {owner:user.id, initial:nameInitial(user.user_metadata), email:typeof user.email === 'string' ? user.email : undefined, access, expires}
    publish(current, '')
  }

  function refresh():Promise<void> {
    if (rotation) return rotation
    const attempt = generation
    rotation = (async () => {
      try {
        const stored = sessionStorage.getItem(slot)
        if (!stored && !current) return
        const {owner, token} = JSON.parse(stored || '{}')
        if (!owner || typeof owner !== 'string' || !token || typeof token !== 'string' ||
            (current && current.owner !== owner)) throw 401
        await exchange('refresh_token', {refresh_token:token}, owner)
      } catch (error) {
        if (generation === attempt && (!current || current.expires <= Date.now() ||
            [400,401,403].includes(Number(error)))) clear('Session expired. Sign in again.')
      }
    })().finally(() => { if (generation === attempt) rotation = undefined })
    return rotation
  }

  async function start() {
    const query = new URLSearchParams(location.search)
    const fragment = new URLSearchParams(location.hash.slice(1))
    const callback = query.has('code') || query.has('confirm') || query.has('error') ||
      fragment.has('error') || fragment.has('access_token')
    if (callback) history.replaceState(null, '', location.pathname)
    if (!callback) return refresh()
    const failed = query.has('error') || fragment.has('error')
    if (sessionStorage.getItem(slot)) return refresh()
    if (query.has('confirm')) {
      // Email verification never establishes a session, even in a different tab.
      clear(failed ? 'Link expired. Request another email.' : 'Email link opened. Sign in to continue.')
      return
    }
    const saved = sessionStorage.getItem(pending)
    sessionStorage.removeItem(pending)
    const code = query.get('code')
    if (!saved || !code || failed) throw 400
    const {verifier, until} = JSON.parse(saved)
    if (!verifier || !(until > Date.now())) throw 400
    await exchange('pkce', {auth_code:code, code_verifier:verifier})
  }

  async function oauth(provider:Provider) {
    if (!config.providers.includes(provider)) throw 400
    const {verifier, challenge} = await pkce()
    sessionStorage.setItem(pending, JSON.stringify({verifier, until:Date.now()+600000}))
    location.assign(base + 'authorize?' + new URLSearchParams({provider, redirect_to:home, ...challenge}))
  }

  function logout() {
    const access = current?.access
    clear()
    const attempt = generation
    if (access) void post('logout?scope=local', {}, access).catch(() => {
      if (attempt === generation && !current) publish(null, 'Signed out locally. Server revocation unconfirmed.')
    })
  }

  function check() {
    if (!current) return
    if (current.expires <= Date.now()) publish(null, '', true)
    if (current.expires <= Date.now()+60000) void refresh()
  }

  return {start, refresh, check, logout, oauth,
    login:(email:string, password:string) => exchange('password', {email,password}),
    async signup(email:string, password:string) {
      const result = await post('signup' + emailRedirect, {email,password,...(await pkce()).challenge})
      if (!result?.id || result.access_token) throw 400
    },
    resend:(email:string) => post('resend' + emailRedirect, {email,type:'signup'})
  }
}
