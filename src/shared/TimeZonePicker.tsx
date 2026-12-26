// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import './time-zone.css'
import React,{useMemo, useRef, useState} from 'react'
import {translate, type Language} from './i18n'
import {validZone} from './calendar'
import type {ViewerClock} from './useSystemTime'

type Props = {clock:ViewerClock, language:Language}

function choices(language:Language) {
  const zones = Intl.supportedValuesOf?.('timeZone') ?? []
  return zones.filter(zone => zone !== 'UTC').map(zone => {
    const name = new Intl.DateTimeFormat(language, {timeZone:zone, timeZoneName:'longGeneric'})
      .formatToParts().find(p => p.type === 'timeZoneName')?.value
    return {zone, name}
  })
}

function ZoneList({clock,language,choose}:Props & {choose:(zone:string)=>void}) {
  const [search, setSearch] = useState('')
  const options = useMemo(() => choices(language), [language])
  const query = search.trim().toLowerCase().replaceAll('_',' ')
  const matches = options.filter(({zone,name}) =>
    (zone.replaceAll('_',' ') + ' ' + name).toLowerCase().includes(query))
  // Let people enter a supported IANA alias even when the browser lists a different spelling.
  const alias = search.trim()
  if (validZone(alias) && alias.toUpperCase() !== 'UTC' && !matches.some(item => item.zone.toLowerCase() === alias.toLowerCase()))
    matches.unshift({zone:alias,name:undefined})
  const hint = translate(language,'zoneSearch')
  const utc = 'utc'.includes(query)
  function option(zone:string, label:string, detail?:string) {
    return <button key={zone} type="button" value={zone} aria-pressed={clock.choice === zone} onClick={() => choose(zone)}>
      <span>{label}{detail && <small>{detail}</small>}</span>{clock.choice === zone && '✓'}
    </button>
  }
  return <div className="zone-options">
    <input type="search" aria-label={hint} placeholder={hint} value={search} autoComplete="off"
      onChange={event=>setSearch(event.target.value)}/>
    <div key={query} className="zone-results">
      {!query && option('',translate(language,'followSystem'),clock.system)}
      {utc && option('UTC','UTC')}
      {!query && clock.choice && clock.choice !== 'UTC' && option(clock.choice,clock.choice,clock.offset)}
      {matches.filter(item => query || item.zone !== clock.choice).map(({zone,name}) => option(zone,zone,name))}
      {!matches.length && !utc && <p role="status">{translate(language,'noZone')}</p>}
    </div>
  </div>
}

export function TimeZonePicker({clock,language}:Props) {
  const [expanded,setExpanded] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setExpanded(false)
    trigger.current?.focus()
  }
  return <div className="zone-picker" onKeyDown={event => {
    if (expanded && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }}>
    <button ref={trigger} type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>
      </svg>
      <span>{translate(language,'timeZone')} · {clock.choice ? clock.offset : translate(language,'followSystem')}
        <small>{clock.zone}{!clock.choice && ' · ' + clock.offset}</small>
      </span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d={expanded?'M3 10l5-5 5 5':'M3 6l5 5 5-5'}/>
      </svg>
    </button>
    {expanded && <ZoneList clock={clock} language={language} choose={zone=>{clock.select(zone);close()}}/>}
  </div>
}
