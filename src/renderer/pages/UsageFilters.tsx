// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useState} from 'react'
import {dayCount,shiftDay,type Dates} from '../../shared/calendar'
import {sources} from '../../shared/usage'
import type {Display} from '../display'
import {alignMenu} from '../usage-menus'

export type Period=1|-1|7|30|90|Dates
export type Drill={day?:string,provider?:string,model?:string,slot?:number}
export type Filters={
 period:Period,dates:Dates,provider:string,
 change:(period:Period,provider:string)=>void
}

export function resolveDates(period:Period,today:string):Dates{
 if(typeof period==='object')return period
 const to=period===-1?shiftDay(today,-1):today
 return {from:shiftDay(to,1-Math.abs(period)),to}
}

export function weekdayLabels(ui:Display){
 const weekday=new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{weekday:'short',timeZone:'UTC'})
 return Array.from({length:7},(_,i)=>weekday.format(Date.UTC(2024,0,1+i)))
}

export function slotLabel(ui:Display,i:number,labels=weekdayLabels(ui)){
 const hour=(n:number)=>String(n).padStart(2,'0')+':00'
 return labels[Math.floor(i/24)]+' '+hour(i%24)+'–'+hour(i%24+1)
}

export function providerName(id:string){
 return id==='openai'?'OpenAI':sources.get(id)?.name??id
}

function Glyph({calendar=false}){
 return <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round">
   {calendar?<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></>:
   [3,13].flatMap(x=>[3,13].map(y=><rect key={x+'-'+y} x={x} y={y} width="7" height="7" rx="2"/>))}
 </svg>
}

function ProviderPicker({ui,provider,options,choose}:{
 ui:Display,provider:string,options:string[],choose:(id:string)=>void
}){
 const {t}=ui
 const [query,search]=useState('')
 const label=(id:string)=>id?providerName(id):t('everyProvider')
 const ids=['',...new Set([...options,provider].filter(Boolean).sort((a,b)=>label(a).localeCompare(label(b))))]
 const matches=ids.filter(id=>(label(id)+' '+id).toLowerCase().includes(query.toLowerCase().trim()))
 const id=React.useId()
 return <div className="picker">
   <button className="filter-trigger" aria-label={t('usageProvider')+' · '+label(provider)} title={label(provider)} popoverTarget={id}>
     <Glyph/><span>{provider?label(provider):<><span className="full-label">{label('')}</span><span className="brief-label">{t('allProviders')}</span></>}</span>
   </button>
   <div popover="auto" id={id} ref={alignMenu} className="filter-popup provider-popup" onToggle={e=>{if(e.newState==='closed')search('')}}>
     <input type="search" value={query} placeholder={t('usageProvider')} aria-label={t('usageProvider')} onChange={e=>search(e.target.value)}/>
     <div>{matches.map(p=><button key={p} aria-pressed={provider===p} popoverTarget={id} popoverTargetAction="hide"
       onClick={()=>choose(p)}>{label(p)}{p===provider&&<span>✓</span>}</button>)}
       {!matches.length&&<small>{t('noProviderMatches')}</small>}
     </div>
   </div>
 </div>
}

export function UsageFilters({ui,filters,providers}:{ui:Display,filters:Filters,providers:string[]}){
 const {dates,provider,period,change}=filters
 const {t,clock}=ui
 const [draft,set]=useState(dates)
 const id=React.useId()
 const preset=(n:number)=>n===1?t('today'):n===-1?t('yesterday'):t('analyticsDays').replace('{n}',String(n))
 const single=dates.from===dates.to
 const crossYear=dates.from.slice(0,4)!==dates.to.slice(0,4)
 const short=(day:string)=>day.slice(crossYear?0:5).replaceAll('-','/')
 const range=single?dates.from:dates.from+' – '+dates.to
 const caption=period===1||period===-1?preset(period):single?dates.from.replaceAll('-','/'):
   short(dates.from)+'–'+short(dates.to)
 const valid=draft.from>='1970-01-01'&&draft.to<=clock.day&&draft.from<=draft.to&&dayCount(draft)<=366
 return <div className="usage-filters">
   <div className="picker">
     <button className="filter-trigger" title={range+' · '+clock.zone} aria-label={t('analyticsRange')+' · '+range} popoverTarget={id} onClick={()=>set(dates)}>
       <Glyph calendar/><span className={crossYear?'cross-year':undefined}>{caption}</span>
     </button>
     <div popover="auto" id={id} ref={alignMenu} className="filter-popup date-popup">
       <div>{([1,-1,7,30,90] as const).map(n=><button key={n} aria-pressed={period===n}
         popoverTarget={id} popoverTargetAction="hide" onClick={()=>change(n,provider)}>{preset(n)}</button>)}</div>
       <b>{t('customDates')}</b>
       <div>{(['from','to'] as const).map(k=><label key={k}>{t(k==='from'?'startDate':'endDate')}
         <input type="date" required min="1970-01-01" max={clock.day} value={draft[k]} onChange={e=>set({...draft,[k]:e.target.value})}/>
       </label>)}</div>
       <div><small>{valid?clock.zone:t('dateLimit')}</small>
         <button popoverTarget={id} popoverTargetAction="hide">{t('cancel')}</button>
         <button className="apply-dates" disabled={!valid} popoverTarget={id} popoverTargetAction="hide" onClick={()=>change(draft,provider)}>{t('applyDates')}</button>
       </div>
     </div>
   </div>
   <ProviderPicker ui={ui} provider={provider} options={providers} choose={id=>change(period,id)}/>
 </div>
}
