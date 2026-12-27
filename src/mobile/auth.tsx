// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useState} from 'react'
import {createAuth, type Config, type Session} from './auth-client'
import {useLabels} from './language'
import {chinese} from './translations'
import './auth.css'

declare const MOBILE_AUTH:Config|null
export const mobileAuthEnabled = Boolean(MOBILE_AUTH)

const providers={
 github:{name:'GitHub',icon:<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.5c-2.2.5-2.7-1-2.7-1-.4-.9-1-1.1-1-1.1-.7-.5.1-.5.1-.5.8 0 1.3.9 1.3.9.7 1.3 2 1 2.4.8.1-.5.3-.9.6-1.1-1.8-.2-3.7-.9-3.7-4 0-.9.3-1.6.8-2.2-.1-.2-.4-1 .1-2.2 0 0 .7-.2 2.2.8a8 8 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.5 1.2.2 2 .1 2.2.5.6.8 1.3.8 2.2 0 3.1-1.9 3.8-3.7 4 .4.3.6.8.6 1.6v1.9c0 .2.1.5.5.4A8 8 0 0 0 8 0"/></svg>},
 google:{name:'Google',icon:<svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="3.6"><path stroke="#ea4335" d="M3 6A8 8 0 0 1 15.5 4"/><path stroke="#fbbc05" d="M3 6Q1 10 3 14"/><path stroke="#34a853" d="M3 14A8 8 0 0 0 15.5 16"/><path stroke="#4285f4" d="M15.5 16Q18 14 18 10H10"/></svg>}
}

function PasswordField({register, busy}:{register:boolean, busy:boolean}) {
  const [visible, show] = useState(false)
  useEffect(() => {
    if (busy) show(false)
  }, [busy])
  const {t} = useLabels()
  return <>
    <label htmlFor="auth-password">{t('Password')}</label>
    <div className="auth-input">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>
      </svg>
      <input id="auth-password" type={visible ? 'text' : 'password'} required name="password"
        spellCheck={false} autoCapitalize="none" autoCorrect="off"
        autoComplete={register ? 'new-password' : 'current-password'} maxLength={1024}
        minLength={register ? 8 : 1} placeholder={t(register ? 'At least 8 characters' : 'Enter your password')}/>
      <button type="button" aria-label={t(visible ? 'Hide password' : 'Show password')}
        onClick={() => show(!visible)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {visible && <path d="M3 3l18 18"/>}
        </svg>
      </button>
    </div>
  </>
}

// Size the row to the taller translation, even when only one language wraps.
export function AuthText({label}:{label:string}) {
  const {language} = useLabels()
  return <span className="auth-text">
    <span lang="en" aria-hidden={language !== 'en'}>{label}</span>
    <span lang="zh-CN" aria-hidden={language !== 'zh'}>{chinese[label] ?? label}</span>
  </span>
}

export function useMobileAuth() {
  const {t} = useLabels()
  const [session, setSession] = useState<Session|null>(null)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [register, setRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [client] = useState(() => createAuth(MOBILE_AUTH!, (next, label, restoring) => {
    setReady(!restoring)
    setSession(next)
    setMessage(label)
    if (next) setEmail('')
  }))

  useEffect(() => {
    if (!window.isSecureContext) return
    void client.start().catch(() => setMessage('Sign-in link unavailable. Try again.'))
      .finally(() => setReady(true))
    const timer = setInterval(client.check, 5000)
    window.addEventListener('pageshow', client.check)
    window.addEventListener('online', client.check)
    document.addEventListener('visibilitychange', client.check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pageshow', client.check)
      window.removeEventListener('online', client.check)
      document.removeEventListener('visibilitychange', client.check)
    }
  }, [client])

  async function run(action:()=>Promise<unknown>, verification = false) {
    setBusy(true)
    setMessage('')
    try {
      await action()
      if (verification) {
        setRegister(false)
        setMessage('Check your email, then sign in.')
      }
    } catch (error) {
      setMessage(error === 'confirm' ? 'Check your email, then sign in.' :
        error === 429 ? 'Too many attempts. Try again later.' :
        'Could not continue. Check your details and connection.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!session) return
    const expiry = setTimeout(client.check, Math.max(0, session.expires - Date.now()))
    return () => clearTimeout(expiry)
  }, [client, session])

  const verification = message === 'Check your email, then sign in.' || message === 'Email link opened. Sign in to continue.'
  const title = register ? 'Create account' : 'Sign in'
  const form = <main className="mobile-auth">
    {!window.isSecureContext ? <p><AuthText label="Open this page over HTTPS to sign in."/></p> :
      !ready ? <p role="status">{t('Checking session…')}</p> : <>
      <h1><AuthText label={register ? title : 'Welcome back'}/></h1>
      <p><AuthText label={register ? 'One account for all devices.' : 'Use your ArgusLens account.'}/></p>
      <form onSubmit={event => {
        event.preventDefault()
        const password = event.currentTarget.elements.namedItem('password') as HTMLInputElement
        const value = password.value
        password.value = ''
        void run(() => (register ? client.signup : client.login)(email.trim(), value), register)
      }}>
        <fieldset disabled={busy}>
          {MOBILE_AUTH!.providers.length > 0 && <>
            <div className="auth-providers">
              {MOBILE_AUTH!.providers.map(id => <button type="button" key={id}
                aria-label={t('Continue with {name}', {name:providers[id].name})}
                onClick={() => void run(() => client.oauth(id))}>
                {providers[id].icon}<span lang="en">{providers[id].name}</span>
              </button>)}
            </div>
            <div className="auth-divider">{t('or use email')}</div>
          </>}
          <div className="auth-email">
            <label htmlFor="auth-email">{t('Email')}</label>
            {!register && <button type="button" className="auth-resend" onClick={event => {
              const input = event.currentTarget.form!.elements.namedItem('email') as HTMLInputElement
              if (input.reportValidity()) void run(() => client.resend(email.trim()), true)
            }}><AuthText label="Resend verification email"/></button>}
          </div>
          <div className="auth-input">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>
            </svg>
            <input id="auth-email" type="email" required name="email" lang="en" autoComplete="username"
              placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)}/>
          </div>
          <PasswordField key={title} register={register} busy={busy}/>
          {message && <div role="status" className={verification ? 'auth-notice' : 'auth-error'}>
            <AuthText label={message}/>
          </div>}
          <button className="primary">
            {t(busy ? 'Please wait…' : title)}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
          </button>
          <button type="button" className="auth-mode" onClick={() => {
            setRegister(!register)
            setMessage('')
          }}>
            {t(register ? 'Already registered?' : 'New to ArgusLens?')}
            <strong>{t(register ? 'Sign in' : 'Create account')}</strong>
          </button>
        </fieldset>
      </form>
    </>}
  </main>
  function signIn() {
    if (busy) return
    if (register) setMessage('')
    setRegister(false)
    document.querySelector<HTMLInputElement>('.mobile-auth [name=email]')?.focus()
  }
  return {session, ready, busy, form, signIn, logout:client.logout, refresh:client.refresh}
}
