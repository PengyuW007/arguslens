// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
import React,{useEffect,useRef,useState} from 'react'
import {countdown} from '../../shared/announcements'
import type {Display} from '../display'
import type {Forecast} from '../quota-forecasts'
import {usePreference} from '../hooks/useQuotaPreferences'

export function forecastClock(ui:Display){
 const date=new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{
   timeZone:ui.clock.zone,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 })
 return (at:number)=>date.format(at).replace(',','')
}
type Clock=ReturnType<typeof forecastClock>
type Props={ui:Display,stamp:Clock,now:number}
function amount(ui:Display,n:number){
 return n===1?ui.t('forecastProvider'):ui.t('forecastProviders').replace('{n}',compactCount(n))
}
export function ForecastTime({event,ui,stamp}:{event:Forecast,ui:Display,stamp:Clock}){
 const {t}=ui
 const {state,at,original,by}=event
 return <span className="early-reset" data-phase={state}>
   {state==='active'?<time title={ui.fullTime(at)}>{t(by?'forecastBy':'forecastEstimate')} {stamp(at)}</time>:
    <b>{t(state==='waiting'?'forecastWaiting':state==='reported'?'forecastReported':'forecastRecovered')}</b>}
   <small title={ui.fullTime(original)}>{t(state==='recovered'?'reset':'forecastOriginal')} {state==='recovered'?ui.time(original):stamp(original)}</small>
 </span>
}

export function Forecasts({ui,now,events,stamp,choose,period}:Props&{
 events:Forecast[],choose:(event:Forecast)=>void,period:(row:Forecast['row'])=>string
}){
 const {t}=ui
 const [seen,save]=usePreference<string[]>('quotaResetReminders',raw=>{
   const list=JSON.parse(raw||'[]')
   return Array.isArray(list)?list.filter(key=>typeof key==='string').slice(0,160):[]
 },JSON.stringify)
 const [open,setOpen]=useState(false)
 const [grouped,group]=useState(false)
 const [expanded,expand]=useState<string[]>([])
 const [search,filter]=useState('')
 const drawer=useRef<HTMLDialogElement>(null)
 const pending=events.filter(e=>e.state==='active'&&!seen.includes(e.key))
 const first=pending[0]
 const providers=new Set(pending.map(e=>e.id)).size
 const searchable=providers>4
 const matches=pending.filter(e=>!searchable||e.name.toLowerCase().includes(search.trim().toLowerCase()))
 const groups=Object.groupBy(matches,e=>grouped?e.id:ui.shortDate(e.at))
 useEffect(()=>{
  if(open&&first&&!drawer.current?.open)drawer.current?.showModal()
  if(!first)setOpen(false)
 },[open,!!first])
 if(!first)return null

 function entry(e:Forecast){
   return <button type="button" key={e.target} className="forecast-jump" data-due={e.at-now<=1800000}
     onClick={()=>{drawer.current?.close();choose(e)}}>
     <span><b>{e.name}</b><small>{period(e.row)} · <span>{countdown(e.at,now)}</span></small></span>
     <ForecastTime {...{event:e,ui,stamp}}/>
     <span aria-hidden="true">›</span>
   </button>
 }
 return <>
   <button className="quota-announcement" aria-haspopup="dialog" onClick={()=>{filter('');setOpen(true)}}>
     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
       <path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2"/>
     </svg>
     <b>{t('quotaForecasts')}</b><span>{amount(ui,providers)}</span>
     <b className="forecast-name">{first.name}</b>
     <time>{t(first.by?'forecastBy':'forecastEstimate')} {stamp(first.at)}</time>
     <strong>{countdown(first.at,now)}</strong><span aria-hidden="true">›</span>
   </button>
   {open&&<dialog ref={drawer} className="quota-drawer forecast-drawer" aria-labelledby="forecast-heading"
     onClose={()=>setOpen(false)}
     onClick={e=>{if(e.target===e.currentTarget&&e.clientX<e.currentTarget.getBoundingClientRect().left)e.currentTarget.close()}}
     onKeyDown={e=>{
       if(e.target instanceof HTMLInputElement||!['ArrowDown','ArrowUp'].includes(e.key))return
       const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.forecast-jump'))
       const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
       e.preventDefault()
       buttons[Math.max(0,Math.min(buttons.length-1,index+(e.key==='ArrowUp'?-1:1)))]?.focus()
     }}>
     <div className="panel-heading"><div><h3 id="forecast-heading">{t('quotaForecasts')}</h3>
       <small>{amount(ui,providers)} · {ui.clock.zone}</small></div>
       <button className="drawer-close" aria-label={t('close')} onClick={()=>drawer.current?.close()}>×</button>
     </div>
     <div className="forecast-tools">
       <button aria-pressed={!grouped} onClick={()=>group(false)}>{t('forecastTime')}</button>
       <button aria-pressed={grouped} onClick={()=>group(true)}>{t('forecastGroup')}</button>
       {searchable&&<input type="search" placeholder={t('providerSearch')} aria-label={t('providerSearch')} value={search} onChange={e=>filter(e.target.value)}/>}
     </div>
     <div className="forecast-events">
       {!matches.length&&<p role="status">{t('noProviderMatches')}</p>}
       {Object.entries(groups).map(([key,list])=>{
         const rows=list!
         if(!grouped)return <section key={key}><h4>{key}</h4>{rows.map(entry)}</section>
         const more=expanded.includes(key)
         return <section key={key}>{entry(rows[0])}
           {rows.length>1&&<button className="forecast-more" aria-expanded={more}
             onClick={()=>expand(more?expanded.filter(id=>id!==key):[...expanded,key])}>
             {more?t('hide'):t('forecastMore').replace('{n}',compactCount(rows.length-1))}
           </button>}
           {more&&rows.slice(1).map(entry)}
         </section>
       })}
     </div>
     <div className="forecast-footer"><small>{t('newsSafe')}</small>
       <button onClick={()=>{drawer.current?.close();save([...new Set([...pending.map(e=>e.key),...seen])].slice(0,160))}}>{t('forecastDismiss')}</button>
     </div>
   </dialog>}
 </>
}
