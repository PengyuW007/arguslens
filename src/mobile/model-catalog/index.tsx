// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Count,Price} from '../../shared/NumberDetail'
import {memo, useEffect, useMemo, useRef, useState} from 'react'
import {compactCount,unitPrice} from '../../shared/count'
import {AccountIcon} from '../AccountIcon'
import {useLabels} from '../language'
import {compareModels, orderModels, orderOffers, suggestProviders, type Sort, loadCatalog, type Listing, type Snapshot, type Group} from './catalog'
import {labels} from './labels'
import {legacyPins, usePins} from './pins'
import type {PinSession} from './account-pins'
import './style.css'

const pageSize = 4
const previewSize = 2

type Pins = {locked:boolean, pins:ReadonlyMap<string,number>, toggle:(id:string)=>void}

function Offer({entry,pins,toggle,locked}:Pins & {entry:Listing}) {
  const {language} = useLabels()
  const l = labels[language]
  const {provider, name, model} = entry
  const {limit, cost} = model
  const pinned = pins.has(provider)
  const action = (pinned ? l.unpin : l.pin)+' · '+(name ?? provider)
  const tokens = (value?:number) => <Count value={value}/>
  function price(value?:number) {
    const text = unitPrice(value)
    return <td data-digits={text.length}><span><Price value={value}/></span></td>
  }
  return <tr className="mc-offer">
    <th scope="row">
      <bdi>{name ?? provider}</bdi>
      <button className="mc-pin" disabled={locked} aria-label={action} title={action} aria-pressed={pinned}
        onClick={()=>toggle(provider)}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill={pinned ? 'currentColor' : 'none'}>
          <path d="m15 3 6 6-3 1-4 5v4l-9-9h4l5-4Z"/>
          <path d="m9.5 14.5-6 6"/>
        </svg>
      </button>
      <code><bdi>{provider}</bdi> / <bdi>{model.id}</bdi></code>
    </th>
    {price(cost.input)}
    {price(cost.output)}
    <td>{tokens(limit.context)}</td>
    <td>{tokens(limit.output)}</td>
    {price(cost.cache_read)}
    {price(cost.cache_write)}
  </tr>
}

function scrollToGroup(body:HTMLElement) {
  const viewport = body.closest('.mc-scroll')
  const head = viewport?.querySelector('thead')
  if (viewport && head) {
    viewport.scrollTop += body.getBoundingClientRect().top - head.getBoundingClientRect().bottom
  }
}

const Comparison = memo(function Comparison({group,sort,initiallyOpen,pins,toggle,locked}:Pins & {
  group:Group, sort:Sort | null, initiallyOpen:boolean
}) {
  const {language} = useLabels()
  const l = labels[language]
  const [open, setOpen] = useState(initiallyOpen)
  const offers = orderOffers(group.offers, sort, pins)
  const action = open ? l.collapse : l.all.replace('{count}',compactCount(offers.length))
  return <tbody>
    <tr className="mc-model"><th scope="rowgroup" colSpan={7}><header>
      <h3><bdi>{group.title}</bdi>
        {group.variant && <code><bdi>{group.variant}</bdi></code>}
      </h3>
      {offers.length > previewSize && <button aria-expanded={open} aria-label={action+' · '+group.title}
        onClick={event=>{
          const body = event.currentTarget.closest('tbody')
          if (body) scrollToGroup(body)
          setOpen(!open)
        }}>
        {action}
        <AccountIcon name={open ? 'up' : 'down'}/>
      </button>}
    </header></th></tr>
    {(open ? offers : offers.slice(0,previewSize)).map(entry=>
      <Offer key={JSON.stringify([entry.provider, entry.model.id])} entry={entry} pins={pins} toggle={toggle} locked={locked}/>)}
  </tbody>
})

function Results({snapshot,preferences}:{snapshot:Snapshot,preferences:ReturnType<typeof usePins>}) {
  const {language, fullStamp, stamp, zone, retry} = useLabels()
  const l = labels[language]
  const [query, setQuery] = useState('')
  const [provider, setProvider] = useState('')
  const [sort, setSort] = useState<Sort | null>(null)
  const {pinned,status,busy,locked,toggle} = preferences
  const [manage, setManage] = useState(false)
  const pins = useMemo(()=>new Map(pinned.map((id,index)=>[id,index])),[pinned])
  const [legacy] = useState(legacyPins)
  const candidates = useMemo(()=>legacy.filter(id=>Object.hasOwn(snapshot.providers,id) && !pins.has(id)),[legacy,snapshot,pins])
  useEffect(()=>{
    if (!pins.size) setManage(false)
  },[pins])
  const [showIds, setShowIds] = useState(false)
  const [size, setSize] = useState(pageSize)
  const input = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const {providers, at} = snapshot
  const choices = useMemo(()=>provider ? [] : suggestProviders(providers,query),[providers,query,provider])
  const matches = useMemo(()=>compareModels(providers,query,provider),[providers,query,provider])

  const groups = useMemo(()=>orderModels(matches,sort),[matches,sort])

  // Load the next batch as the last model approaches.
  const grid = useRef<HTMLTableElement>(null)
  const priceHeader = useRef<HTMLTableSectionElement>(null)
  useEffect(()=>{
    const last = grid.current?.lastElementChild
    if (!last || size >= groups.length || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) setSize(size + pageSize)
    }, {root:scroller.current, rootMargin:'400px 0px'})
    observer.observe(last)
    return ()=>observer.disconnect()
  },[size,groups])

  function search(text:string, scope = provider) {
    setQuery(text)
    setProvider(scope)
    setSize(pageSize)
    scroller.current?.scrollTo(0,0)
  }
  function scope(id:string) {
    search(id ? '' : query, id)
    input.current?.focus()
  }
  function sortPrices(next:Sort | null) {
    setSort(next)
    if (matches.every(group=>group.offers.length === 1)) {
      if (scroller.current) scroller.current.scrollTop = 0
      return
    }
    // Keep the model being compared in view and show its new first price.
    const top = priceHeader.current?.getBoundingClientRect().bottom
    if (top == null) return
    for (const body of Array.from(grid.current?.tBodies ?? [])) {
      const bounds = body.getBoundingClientRect()
      if (bounds.bottom > top) {
        if (bounds.top < top) scrollToGroup(body)
        break
      }
    }
  }
  function sortHeading(field:Sort['field']) {
    const active = sort?.field === field
    const next = !active ? l.low : sort.descending ? l.original : l.high
    return <th scope="col" aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}>
      <button aria-label={[l.sort,l[field],next].join(' · ')} title={next} data-active={active}
        onClick={()=>sortPrices(active && sort.descending ? null : {field, descending:active})}>
        {l[field]}
        <svg aria-hidden="true" width="12" height="16" viewBox="0 0 12 16" fill="currentColor">
          {(!active || !sort.descending) && <path d="M1 7 6 1l5 6Z"/>}
          {(!active || sort.descending) && <path d="M1 9h10l-5 6Z"/>}
        </svg>
      </button>
    </th>
  }
  return <>
    <div className="mc-controls">
      <div className="mc-toolbar">
        <div className="mc-search">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>
          </svg>
          <input type="search" ref={input} aria-label={l.search} placeholder={provider ? l.within : l.search}
            autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search" maxLength={1024}
            value={query} onChange={event=>search(event.target.value)}
            onKeyDown={event=>{
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur()
            }}/>
          {query && <button className="mc-clear" aria-label={l.clearSearch}
            onClick={()=>{search(''); input.current?.focus()}}><AccountIcon name="close"/></button>}
        </div>
        {(provider || choices.length > 0) && <div className="mc-scope">
          {provider ? <button aria-label={l.remove+' '+provider} onClick={()=>scope('')}>
            <bdi>{providers[provider].name ?? provider}</bdi><AccountIcon name="close"/>
          </button> : choices.map(({id,name})=>
            <button key={id} onClick={()=>scope(id)}>{l.only} <bdi>{name ?? id}</bdi></button>)}
        </div>}
      </div>
      <div className="mc-count">
        <span role="status">{busy && status !== 'ready' ? l[status] :
          compactCount(groups.length)+' '+(groups.length === 1 ? l.model : l.models)}</span>
        <details>
          <summary aria-label={l.details+' · Models.dev · '+stamp(at)}>Models.dev · {stamp(at)}<AccountIcon name="down"/></summary>
          <div className="mc-source">
            <a href="https://models.dev/" target="_blank" rel="noopener noreferrer">Models.dev</a>
            <span>{l.updated} <time dateTime={new Date(at).toISOString()}>{fullStamp(at)}</time> · <bdi>{zone}</bdi></span>
            <p>{l.pins}</p>
            {candidates.length > 0 && <div className="mc-import">
              <p>{l.legacy} <bdi>{candidates.map(id=>providers[id].name ?? id).join(', ')}</bdi></p>
              <button disabled={locked} onClick={()=>preferences.importPins(candidates)}>{l.importPins}</button>
            </div>}
            <p>{l.ranking}</p>
            <p>{l.grouping} {l.note}</p>
          </div>
        </details>
      </div>
    </div>
    {!busy && status !== 'ready' && <div className="mc-sync" role="alert">
      {l[status]}
      {status !== 'limitError' && <button onClick={preferences.retry}>{retry}</button>}
    </div>}
    {(groups.length > 0 || pins.size > 0) && <div className="mc-units">
      <span>{l.prices}</span>
      {pins.size > 0 && <button aria-expanded={manage} className="mc-manage" onClick={()=>setManage(!manage)}>
        {l.pinned} {compactCount(pins.size)} <AccountIcon name={manage ? 'up' : 'down'}/>
      </button>}
      <button className="mc-ids" aria-pressed={showIds} onClick={()=>setShowIds(!showIds)}>{showIds ? l.hideIds : l.showIds}</button>
    </div>}
    {manage && pins.size > 0 && <div className="mc-pins">
      <span>{l.accountPins}</span>
      {pinned.map(id=><button disabled={locked} key={id} aria-label={l.unpin+' · '+(providers[id]?.name ?? id)} onClick={()=>toggle(id)}>
        <bdi>{providers[id]?.name ?? id}</bdi><AccountIcon name="close"/>
      </button>)}
    </div>}
    <div className="mc-scroll" ref={scroller} tabIndex={0} role="region" aria-label={l.title}>
      {!groups.length && <div className="mc-empty">
        <strong>{l.empty}</strong>
        {provider ? <button onClick={()=>scope('')}>{l.clear}</button> : <p>{l.again}</p>}
      </div>}
      {groups.length > 0 && <table className="mc-grid" data-ids={showIds} key={JSON.stringify([query,provider])} ref={grid} aria-label={l.title+' · '+l.prices}>
        <thead className="mc-sort" ref={priceHeader}>
          <tr>
            <th scope="col">{l.provider}</th>
            {sortHeading('input')}{sortHeading('output')}
            <th scope="col">{l.context}</th>
            <th scope="col">{l.limit}</th>
            <th scope="col">{l.read}</th>
            <th scope="col">{l.write}</th>
          </tr>
        </thead>
        {groups.slice(0,size).map(group=><Comparison key={group.key} group={group}
          sort={sort} initiallyOpen={groups.length === 1} pins={pins} toggle={toggle} locked={locked}/>)}
      </table>}
      {size < groups.length && <button className="mc-more" onClick={()=>setSize(size + pageSize)}>
        {l.more}<AccountIcon name="down"/>
      </button>}
    </div>
  </>
}

export function ModelCatalog({close,session}:{close:()=>void,session:PinSession}) {
  const preferences = usePins(session)
  const {language, t, retry} = useLabels()
  const l = labels[language]
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const {signal} = controller
    loadCatalog(signal).then(result => {
      if (!signal.aborted) setSnapshot(result)
    }).catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])
  return <>
    <div className="mc-heading">
      <h2>{l.title}</h2>
      <button autoFocus aria-label={t('Close')} onClick={close}><AccountIcon name="close"/></button>
    </div>
    {failed ? <div className="mc-empty" role="alert">{l.error}
      <button onClick={()=>{setFailed(false); setAttempt(attempt+1)}}>{retry}</button>
    </div> : !snapshot ? <p className="mc-empty" role="status">{l.loading}</p> : <Results snapshot={snapshot} preferences={preferences}/>}
  </>
}
