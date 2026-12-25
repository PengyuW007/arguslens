// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useState} from 'react'
import {useLabels} from './language'

declare const MOBILE_RELEASE:string
export const running = typeof MOBILE_RELEASE === 'string' ? MOBILE_RELEASE : 'local'

function identify(worker:ServiceWorker|null) {
  if (!worker) return Promise.resolve('')
  return new Promise<string>(resolve => {
    const channel = new MessageChannel()
    const finish = (id:string) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(id)
    }
    const timer = setTimeout(() => finish(''), 2000)
    channel.port1.onmessage = event => finish(event.data)
    worker.postMessage('version', [channel.port2])
  })
}

export function useRelease(safe:boolean, profile:boolean) {
  const {t} = useLabels()
  const [available, offer] = useState('')
  const [later, defer] = useState('')
  const [target, activate] = useState('')
  const [failed, fail] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return
    const sw = navigator.serviceWorker
    let checking = false
    let closed = false
    async function check() {
      if (checking || document.hidden) return
      checking = true
      try {
        const registration = await sw.register('./sw.js', {updateViaCache:'none'})
        const response = await fetch('./version.json', {
          cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(10000)
        })
        if (!response.ok) return
        const {release} = await response.json()
        if (typeof release !== 'string' || !/^[\w.+-]{1,80}$/.test(release)) return
        if (!closed) offer(release === running ? '' : release)
        if (release !== running) await registration.update()
      } catch { /* Keep the installed shell usable offline. Retry on resume. */ }
      finally { checking = false }
    }
    void check()
    const timer = setInterval(check, 15 * 60_000)
    window.addEventListener('pageshow', check)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      closed = true
      clearInterval(timer)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  // Only the consenting tab reloads, even when another tab changes the controller.
  useEffect(() => {
    if (!target) return
    if (!safe || target !== available) {
      activate('')
      return
    }
    let stopped = false
    const deadline = setTimeout(() => {
      stopped = true
      activate('')
      fail(true)
    }, 15000)
    async function apply() {
      const sw = navigator.serviceWorker
      const registration = await sw.getRegistration()
      if (!registration) throw Error('Missing registration')
      let requested:ServiceWorker|undefined
      let checked = false
      while (!stopped) {
        const controller = sw.controller
        if (await identify(controller) === target && controller === sw.controller) {
          if (!stopped) location.reload()
          return
        }
        const waiting = registration.waiting
        if (waiting && waiting !== requested && await identify(waiting) === target) {
          if (stopped) return
          requested = waiting
          waiting.postMessage({activate:target})
        } else if (!checked && !registration.installing && !requested) {
          checked = true
          await registration.update()
        }
        await new Promise(resolve => setTimeout(resolve, 250))
      }
    }
    void apply().catch(() => {
      if (!stopped) {
        activate('')
        fail(true)
      }
    })
    return () => { stopped = true; clearTimeout(deadline) }
  }, [target, safe, available])

  if (!safe || !available || (!profile && later === available)) return null
  return <aside className="release" role="status">
    <div><strong>{t('New version available')}</strong> · {available}
      {failed && <div>{t('Update failed. Check your connection and retry.')}</div>}</div>
    {!target && later !== available &&
      <button onClick={() => defer(available)}>{t('Later')}</button>}
    <button disabled={!!target} onClick={() => { fail(false); activate(available) }}>
      {t(target ? 'Updating…' : 'Update now')}
    </button>
  </aside>
}
