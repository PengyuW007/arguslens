// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Count,Money,Percent} from '../../shared/NumberDetail'
import {useEffect, useRef, useState} from 'react'
import type {Session} from '../auth-client'
import {useLabels} from '../language'
import {AccountIcon} from '../AccountIcon'
import {connection, providers, readError, send, type Connection, type Provider, type SetupIssue} from './client'
import {discover, ids, type useDirectAvailability} from './availability'
import type {useProviderReads} from './readings'
import {labels} from './labels'
import './style.css'

const settings = {xai:'https://console.x.ai/',go:'https://opencode.ai/console',copilot:'https://github.com/settings/apps/authorizations'}
const marks = {go:'OC',xai:'xAI',copilot:'GH'}

function Reading({item,now,historical}:{item:Connection,now:number,historical:boolean}) {
  const {language,fullStamp,zone} = useLabels()
  const t = labels[language]
  const data = item.reading
  const caption = historical ? t.lastSeen : t.left
  return <>
    <small>{t.metrics[data.provider]}</small>
    {data.provider === 'go' && data.windows.map(({remaining,reset},i) =>
      <div key={i} className="direct-window">
        <span>{t.windows[i]}</span>
        {reset <= now ? <small>{t.refreshDue}</small> : <>
          <b>{language==='zh' && caption+' '}<Percent value={remaining}/>{language==='en' && ' '+caption}</b>
          <progress value={remaining} max={100} aria-label={t.windows[i]}/>
          <small>{t.resets} · {fullStamp(reset)}</small>
        </>}
      </div>)}
    {data.provider === 'xai' && <strong><Money value={data.cents/100}/></strong>}
    {data.provider === 'copilot' && <>
      <strong>{data.used === null ? t.noUsage : <Count value={data.used}/>}</strong>
      <small>{data.period} · UTC</small>
    </>}
    <small>{historical ? t.stale : t.ago} · {fullStamp(item.at)} · {zone}</small>
  </>
}

type Props = {session:Session, offline:boolean,
  reads:ReturnType<typeof useProviderReads>, availability:ReturnType<typeof useDirectAvailability>}

export function Direct({session,offline,reads,availability}:Props) {
  const {language,fullStamp} = useLabels()
  const t = labels[language]
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController|null>(null)
  const {accounts,connected,replace} = reads
  const [selected,select] = useState<Provider>()
  const [enabled,setEnabled] = useState<Provider[]>()
  const [busy,setBusy] = useState(false)
  const [code,setCode] = useState('')
  const [removed,setRemoved] = useState(false)
  const [error,setError] = useState<number|SetupIssue>()
  const now = Date.now()
  const available = (enabled ?? []).filter(id=>!accounts[id]?.item)
  const {state} = availability
  const offered = state.status==='ready' ? state.enabled : []
  const canAdd = offered.some(id=>!accounts[id])
  const first = !ids.some(id=>accounts[id]) && offered.length>0
  function message(code:number|SetupIssue) {
    return Object.hasOwn(t.errors,code) ? t.errors[code as keyof typeof t.errors] : t.failed
  }

  function cancel() {
    task.current?.abort()
    task.current = null
    if (field.current) field.current.value = ''
    setBusy(false)
    setCode('')
    setError(undefined)
    select(undefined)
  }
  function close() {
    cancel()
    dialog.current?.close()
  }

  useEffect(() => () => task.current?.abort(), [])

  function open(reconnect?:Provider) {
    setEnabled(undefined)
    dialog.current?.showModal()
    void run(undefined,reconnect)
  }

  async function run(provider?:Provider, reconnect?:Provider) {
    if (busy || session.expires<=Date.now() || offline) return
    const controller = new AbortController()
    task.current = controller
    const {signal} = controller
    setRemoved(false)
    setError(undefined)
    setBusy(true)
    try {
      if (!provider) {
        const supported = await discover(session,signal)
        if (!supported.length) {
          setEnabled([])
          availability.recheck()
          return
        }
        if (reconnect && !supported.includes(reconnect)) throw 'provider_unavailable'
        if (!supported.some(id=>!accounts[id]?.item)) throw 503
        setEnabled(supported)
        if (reconnect) select(reconnect)
        return
      }
      const key = provider==='copilot' ? undefined : field.current?.value.trim()
      if (field.current) field.current.value = ''
      if (provider!=='copilot') {
        const format = provider === 'go' ? /^oc_sk_[a-zA-Z0-9_-]{16,256}$/ : /^xai-[a-zA-Z0-9_-]{16,256}$/
        if (!key || !format.test(key)) throw 400
      }
      let result = await send(session,signal,{action:'connect',provider,key})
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
      replace(provider,{item:connection(provider,result)})
      close()
    } catch (reason) {
      if (signal.aborted) return
      if (reason==='provider_unavailable' || reason==='providers_disabled') {
        select(undefined)
        setEnabled(undefined)
        availability.recheck()
      }
      setError(readError(reason))
      setCode('')
    } finally {
      if (task.current === controller) {
        task.current = null
        setBusy(false)
      }
    }
  }
  function discoveryMessage() {
    if (offline) return t.offline
    switch (state.status) {
      case 'checking': return t.checking
      case 'signin': return message(401)
      case 'disabled': return t.errors.providers_disabled
      case 'failed': return state.issue ? message(state.issue) : t.unavailable
      case 'ready': return offered.length ? undefined : t.empty
    }
  }
  const discovery = discoveryMessage()
  const intro = connected.length && !offline && state.status!=='signin' ? t.active : undefined
  const option = (id:Provider,choose:()=>void)=>
    <button key={id} className="direct-option" disabled={busy||offline} onClick={choose}>
      <i aria-hidden="true">{marks[id]}</i><span>{providers[id]}<small>{t.metrics[id]}</small></span><AccountIcon name="right"/>
    </button>
  return <main className="direct" aria-label={t.title}>
    <div className="direct-top">
      <div><h1>{t.title}</h1><small role="status">
        {intro ?? discovery ?? (canAdd ? t.intro : t.reauthorize)}
        {intro && discovery && <span>{discovery}</span>}
      </small></div>
      {canAdd && !first ? <button disabled={busy||offline} onClick={()=>open()}>{t.add}</button>
        : !offline && state.status==='failed' && <button onClick={availability.recheck}>{t.check}</button>}
    </div>
    {first && <div className="direct-first">
      {offered.map(id=>option(id,()=>open(id)))}
    </div>}
    <details className="direct-help">
      <summary>{t.limits}</summary>
      <b>{offered.length ? t.enabled : t.supported}</b>
      <ul>{(offered.length ? offered : ids).map(id=>
        <li key={id}><bdi>{providers[id]}</bdi> · {t.metrics[id]}</li>)}</ul>
      <small>{t.scope}</small>
      <b>Codex · {t.desktop}</b>
      <small>{t.codex}</small>
      <b>Gemini</b>
      <small>{t.personal}</small>
    </details>
    {removed && <p role="status">{t.removed}</p>}
    <div className="direct-grid">
      {ids.map(id=>{
        const account = accounts[id]
        if (!account) return null
        const {item,error,pending} = account
        const valid = item && item.until>now
        const withdrawn = error==='provider_unavailable' || error==='providers_disabled'
        const listed = offered.includes(id)
        const historical = !!error || offline || !!account.interrupted || !!item && (now-item.at>=60000 || now<item.at)
        return <article key={id} data-provider={id} aria-busy={!!pending} data-historical={historical}>
          <div className="direct-heading">
            <h3><i aria-hidden="true">{marks[id]}</i>{providers[id]}</h3>
            {valid && <small>{t.source}</small>}
          </div>
          {valid && <Reading item={item} now={now} historical={historical}/>}
          {valid &&
            <small>{t.expires} · {fullStamp(item.until)}</small>}
          {error && <p role="alert">{withdrawn ? t.errors.provider_unavailable : message(error)}</p>}
          <div className="direct-actions direct-tools">
            {withdrawn && !listed
              ? <button disabled={busy||availability.checking||offline||state.status==='signin'} onClick={availability.recheck}>{t.check}</button>
              : valid ? <button disabled={pending||offline} onClick={()=>void reads.refresh(id)}>{pending?t.working:t.refresh}</button>
              : <button disabled={busy||offline||!listed} onClick={()=>open(id)}>{t.reconnect}</button>}
            <button onClick={()=>{replace(id);setRemoved(true)}}>{valid?t.remove:t.dismiss}</button>
          </div>
          <a className="direct-manage" href={settings[id]} target="_blank" rel="noopener noreferrer">{t.manage} ↗</a>
        </article>
      })}
    </div>
    {!!connected.length && <small>{t.safe}</small>}
    <dialog ref={dialog} aria-labelledby="direct-heading" onCancel={close}>
      <div className="direct-top">
        <h2 id="direct-heading">{selected ? providers[selected] : t.select}</h2>
        <button aria-label={t.close} onClick={close}><AccountIcon name="close"/></button>
      </div>
      {!selected && enabled !== undefined && available.map(id=>option(id,()=>select(id)))}
      {!offline && enabled?.length===0 && <p role="status">{t.empty}</p>}
      {selected && <>
        <p>{t[selected]}</p>
        {selected!=='copilot' && <>
          <a href={settings[selected]} target="_blank" rel="noopener noreferrer">{t.manage} ↗</a>
          <p>{t.trust}</p>
          <label>{t.key}<input ref={field} type="password" autoComplete="off" autoCapitalize="none"
            spellCheck={false} maxLength={262} disabled={busy} placeholder={selected==='go'?'oc_sk_…':'xai-…'}/></label>
        </>}
        {code && <div role="status"><strong>{code}</strong><p>{t.code}</p>
          <a href="https://github.com/login/device" target="_blank" rel="noopener noreferrer">{t.github} ↗</a></div>}
      </>}
      {(error || offline) && <p role="alert">{offline?t.offline:message(error!)}</p>}
      {busy && !code && <p role="status">{t.working}</p>}
      {selected && <div className="direct-actions">
        <button onClick={cancel}>{t.back}</button>
        {!code && <button disabled={busy||offline} onClick={()=>void run(selected)}>{selected==='copilot'?t.github:t.next}</button>}
      </div>}
      {!selected && error && error!==401 && error!=='providers_disabled' && !available.length &&
        <button disabled={busy||offline} onClick={()=>void run()}>{t.again}</button>}
      {selected && <small>{t.automatic}</small>}
      <small>{t.safe}</small>
    </dialog>
  </main>
}
