// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useRef, useState} from 'react'
import type {Session} from '../auth-client'
import {useLabels} from '../language'
import {AccountIcon} from '../AccountIcon'
import {connection, providers, send, type Connection, type Provider} from './client'
import {labels} from './labels'
import './style.css'

const settings = {xai:'https://console.x.ai/',go:'https://opencode.ai/console',copilot:'https://github.com/settings/apps/authorizations'}
const marks = {go:'OC',xai:'xAI',copilot:'GH'}
const ids = Object.keys(providers) as Provider[]

function Reading({item,now}:{item:Connection,now:number}) {
  const {language,locale,fullStamp,zone,number} = useLabels()
  const t = labels[language]
  const data = item.reading
  return <>
    <small>{t.metrics[data.provider]}</small>
    {data.provider === 'go' && data.windows.map(({remaining,reset},i) =>
      <div key={i} className="direct-window">
        <span>{t.windows[i]}</span>
        {reset <= now ? <small>{t.refreshDue}</small> : <>
          <b>{remaining}% {t.left}</b>
          <progress value={remaining} max={100} aria-label={t.windows[i]}/>
          <small>{t.resets} · {fullStamp(reset)}</small>
        </>}
      </div>)}
    {data.provider === 'xai' && <strong>{new Intl.NumberFormat(locale,
      {style:'currency', currency:'USD',currencyDisplay:'code'}).format(data.cents/100)}</strong>}
    {data.provider === 'copilot' && <>
      <strong>{data.used === null ? t.noUsage : number(data.used)}</strong>
      <small>{data.period} · UTC</small>
    </>}
    <small>{now-item.at >= 60000 ? t.stale : t.ago} · {fullStamp(item.at)} · {zone}</small>
  </>
}

type Props = {session:Session, visible:boolean, offline:boolean, desktop:boolean}

export function Direct({session,visible,offline,desktop}:Props) {
  const t = labels[useLabels().language]
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController|null>(null)
  const [accounts,setAccounts] = useState<Partial<Record<Provider,Connection>>>({})
  const [selected,select] = useState<Provider>()
  const [enabled,setEnabled] = useState<Provider[]>()
  const [busy,setBusy] = useState(false)
  const [code,setCode] = useState('')
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [now,setNow] = useState(Date.now)
  const expired = Math.max(now,Date.now()) >= session.expires
  const available = (enabled ?? ids).filter(id=>!accounts[id])

  function cancel() {
    task.current?.abort()
    task.current = null
    if (field.current) field.current.value = ''
    setBusy(false)
    setCode('')
    setError('')
    select(undefined)
  }
  function close() {
    cancel()
    dialog.current?.close()
  }

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick,15000)
    const end = setTimeout(tick,Math.max(0,session.expires-Date.now()))
    document.addEventListener('visibilitychange',tick)
    return () => {
      clearInterval(timer)
      clearTimeout(end)
      document.removeEventListener('visibilitychange',tick)
    }
  }, [session.expires])
  useEffect(() => {
    if (!visible || expired) close()
  },[visible,expired])
  useEffect(() => {
    if (expired) setAccounts(old=>Object.keys(old).length ? {} : old)
    else setAccounts(old => Object.values(old).some(c=>c.until<=now)
      ? Object.fromEntries(Object.entries(old).filter(([,c])=>c.until>now)) : old)
  }, [now,expired])
  useEffect(() => () => task.current?.abort(), [])

  async function run(provider?:Provider, existing?:Connection) {
    if (busy || expired || offline) return
    const controller = new AbortController()
    task.current = controller
    const {signal} = controller
    setNotice('')
    setError('')
    setBusy(true)
    try {
      if (!provider) {
        const result = await send(session,signal,{action:'available'})
        if (!Array.isArray(result.providers)) throw 503
        const supported = ids.filter(id=>result.providers.includes(id))
        if (!supported.some(id=>!accounts[id])) throw 503
        setEnabled(supported)
        return
      }
      const key = field.current?.value.trim()
      if (field.current) field.current.value = ''
      if (!existing && provider !== 'copilot') {
        const format = provider === 'go' ? /^oc_sk_[a-zA-Z0-9_-]{16,256}$/ : /^xai-[a-zA-Z0-9_-]{16,256}$/
        if (!key || !format.test(key)) throw 400
      }
      let result = await send(session,signal,existing ? {action:'refresh',ticket:existing.ticket}
        : {action:'connect',provider,key})
      if (result.code && provider === 'copilot') {
        if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(result.code) || !Number.isSafeInteger(result.until)) throw 502
        const limit = result.until
        setCode(result.code)
        while (result.wait) {
          if (!Number.isSafeInteger(result.wait) || result.wait < 1 || Date.now()+result.wait*1000 >= limit) throw 410
          await new Promise<void>(resolve => {
            const stop = () => {
              clearTimeout(timer)
              signal.removeEventListener('abort',stop)
              resolve()
            }
            const timer = setTimeout(stop,result.wait*1000)
            signal.addEventListener('abort',stop,{once:true})
          })
          signal.throwIfAborted()
          if (Date.now() >= limit) throw 410
          result = await send(session,signal,{action:'poll',ticket:result.ticket})
        }
      }
      const account = connection(provider,result)
      setNow(Date.now())
      setAccounts(old=>({...old,[provider]:account}))
      close()
    } catch (reason) {
      if (signal.aborted) return
      const message = typeof reason === 'number' && Object.hasOwn(t.errors,reason)
        ? t.errors[reason as keyof typeof t.errors] : t.failed
      if (existing) {
        if (reason === 403 || reason === 410 || reason === 401 || reason === 503) remove(existing.reading.provider)
        setNotice(message)
      } else setError(message)
      setCode('')
    } finally {
      if (task.current === controller) {
        task.current = null
        setBusy(false)
      }
    }
  }
  function remove(id:Provider) {
    setAccounts(old=>{
      const updated = {...old}
      delete updated[id]
      return updated
    })
    setNotice(t.removed)
  }
  if (!visible || expired) return null
  return <section className="direct" aria-label={t.title}>
    <div className="direct-top">
      <div><h2>{t.title}</h2><small>{t.intro}</small></div>
      {available.length>0 && <button disabled={busy||offline} onClick={()=>{
        setEnabled(undefined)
        dialog.current?.showModal()
        void run()
      }}>{t.add}</button>}
    </div>
    {offline && <p role="status">{t.offline}</p>}
    {notice && <p role="status">{notice}</p>}
    <div className="direct-grid">
      {ids.map(id=>{
        const item = accounts[id]
        if (!item || item.until <= Date.now()) return null
        return <article key={id}>
          <h3><i aria-hidden="true">{marks[id]}</i>{providers[id]}</h3>
          <Reading item={item} now={now}/>
          <div className="direct-actions direct-tools">
            <button disabled={busy||offline} onClick={()=>void run(id,item)}>{t.refresh}</button>
            <button disabled={busy} onClick={()=>remove(id)}>{t.remove}</button>
          </div>
          <a className="direct-manage" href={settings[id]} target="_blank" rel="noopener noreferrer">{t.manage} ↗</a>
        </article>
      })}
    </div>
    {Object.keys(accounts).length>0 && <small>{t.safe}</small>}
    {desktop && <h2 className="direct-desktop">{t.desktop}</h2>}
    <dialog ref={dialog} aria-labelledby="direct-heading" onCancel={close}>
      <div className="direct-top">
        <h2 id="direct-heading">{selected ? providers[selected] : t.select}</h2>
        <button aria-label={t.close} onClick={close}><AccountIcon name="close"/></button>
      </div>
      {!selected && enabled !== undefined && available.map(id =>
        <button key={id} className="direct-option" onClick={()=>select(id)}>
          <i aria-hidden="true">{marks[id]}</i><span>{providers[id]}<small>{t.metrics[id]}</small></span><AccountIcon name="right"/>
        </button>)}
      {selected && <>
        <p>{t[selected]}</p>
        {selected !== 'copilot' && <>
          <a href={settings[selected]} target="_blank" rel="noopener noreferrer">{t.manage} ↗</a>
          <p>{t.trust}</p>
          <label>{t.key}<input ref={field} type="password" autoComplete="off" autoCapitalize="none"
            spellCheck={false} maxLength={262} disabled={busy} placeholder={selected==='go'?'oc_sk_…':'xai-…'}/></label>
        </>}
        {code && <div role="status"><strong>{code}</strong><p>{t.code}</p>
          <a href="https://github.com/login/device" target="_blank" rel="noopener noreferrer">{t.github} ↗</a></div>}
      </>}
      {(error || offline) && <p role="alert">{offline?t.offline:error}</p>}
      {busy && !code && <p role="status">{t.working}</p>}
      {selected && <div className="direct-actions">
        <button onClick={cancel}>{t.back}</button>
        {!code && <button disabled={busy||offline} onClick={()=>void run(selected)}>{selected==='copilot'?t.github:t.next}</button>}
      </div>}
      {!selected && error && <button disabled={busy||offline} onClick={()=>void run()}>{t.again}</button>}
      <small>{t.safe}</small>
    </dialog>
  </section>
}
