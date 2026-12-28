// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
import {Percent} from '../../shared/NumberDetail'
import React from 'react'
import type {Display} from '../display'
import {Tier} from './Tier'
import {routingNote} from '../../shared/i18n'

type RoutingEvent={
 at:number,session?:string,kind?:string,reason?:string,model?:string|null,tier?:string,
 go?:number|null,codex?:number|null,agent?:string,note?:string
}

function fallback(event:RoutingEvent,ui:Display){
 if(event.note)return routingNote(ui.lang,event.note)
 return ['codex','codex-save','free','stop'].includes(event.reason??'')?ui.t('reasonMissing'):'—'
}

export function Records({d,ui,close,initialQuery=''}:{initialQuery?:string,close?:()=>void,d:{events?:RoutingEvent[]},ui:Display}){
 const {t,time}=ui
 const [query,setQuery]=React.useState(initialQuery)
 const search=React.useRef<HTMLInputElement>(null)
 const label=t('session')+' / '+t('models')
 const events=d.events??[]
 const term=query.trim().toLowerCase()
 const matches=events.filter(x=>!term||[x.session,x.model].some(v=>String(v??'').toLowerCase().includes(term))).reverse()
 function filterSession(id:string){
   setQuery(id)
   search.current?.focus()
   requestAnimationFrame(()=>search.current?.select())
 }
 return <div className="records-page">
   <div className="page-title">
     <div><small>{t('recordsHelp')}</small></div>
     <div className="records-tools">
       <label className="records-search">
         <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M12 12L18 18"/></svg>
         <input type="search" ref={search} aria-label={label} placeholder={label} value={query} onKeyDown={e=>{if(e.key==='Escape'&&query){e.preventDefault();setQuery('')}}} onChange={e=>setQuery(e.target.value)}/>
       </label>
       <span role="status" aria-atomic="true">{compactCount(matches.length)} / {compactCount(events.length)}</span>
       {close&&<button aria-label={t('close')} onClick={close}>×</button>}
     </div>
   </div>
   <article className="records-card">
     <table aria-label={t('routingRecords')}>
       <thead><tr className="records-head">
         <th scope="col">{t('time')}</th><th scope="col">{t('session')}</th><th scope="col">{t('quotaSnapshot')}</th>
         <th scope="col">{t('trigger')}</th><th scope="col">{t('routingAgent')}</th>
         <th scope="col">{t('decision')}</th><th scope="col">{t('fallbackReason')}</th>
         <th scope="col">{t('models')}</th><th scope="col" className="record-tier">{t('variant')}</th>
       </tr></thead>
       <tbody>{matches.map((event,i)=>{
         const {session,at,go,codex,model,tier,kind,reason,agent}=event
         const suffix=model?.match(/#(low|medium|high|xhigh)$/)
         const name=suffix?model?.slice(0,suffix.index):model
         const split=(name?.indexOf('/')??-1)+1
         const trigger=kind||(reason==='loaded'||reason==='refresh-error'?'system':undefined)
         return <tr key={at+'-'+(matches.length-i)} className="record-row">
           <td className="record-time">{time(at)}</td>
           <td>{session?<button className="record-session" title={session} aria-label={t('session')+' '+session}
             onClick={()=>filterSession(session)}>{session}</button>:'—'}</td>
           <td className="record-quota">{trigger==='system'&&go==null&&codex==null?'—':
             <><b>Go <Percent value={go}/></b><small>Codex <Percent value={codex}/></small></>}</td>
           <td>{trigger?<span className="record-kind" data-kind={trigger} title={ui.value(trigger)}>
             {ui.value(trigger==='prompt'?'new-task':trigger)}
           </span>:'—'}</td>
           <td className="record-agent">{agent||'—'}</td>
           <td className="record-decision" data-reason={reason}>{ui.value(reason)||'—'}</td>
           <td className="record-note" title={event.note||undefined}>{fallback(event,ui)}</td>
           <td className="record-model" title={name??undefined}>{name?
             <><span>{name.slice(0,split)}</span><wbr/>{name.slice(split)}</>:
             trigger==='system'?'—':t('noModel')}</td>
           <td className="record-tier"><Tier ui={ui} variant={suffix?.[1]||tier} requested={tier}/></td>
         </tr>
       })}</tbody>
     </table>
     {!matches.length&&<div className="empty">{events.length?t('routingRecords')+' · 0':t('noEvents')}</div>}
   </article>
 </div>
}
