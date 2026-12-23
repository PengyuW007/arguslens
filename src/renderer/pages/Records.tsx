import React from 'react'
import type {Display} from '../display'

export function Records({d,ui}:{d:any,ui:Display}){
 const {t,time,value}=ui
 return <div className="records-page">
     <div className="page-title"><div><h2>{t('routingRecords')}</h2><small>{t('recordsHelp')}</small></div><span className="tag">{t(d.installed?'routingOn':'monitorOnly')}</span></div>
     <article className="records-card"><div className="table-head records-head"><span>{t('time')}</span><span>{t('session')}</span><span>{t('quotaSnapshot')}</span><span>{t('decisionModel')}</span></div>
       {!d.events?.length?<div className="empty">{t('noEvents')}</div>:[...d.events].reverse().map((x:any,i:number)=><div key={i} className="record-row">
         <span className="record-time">{time(x.at)}</span><span className="record-session">{x.session||'—'}</span>
         <span className="record-quota"><b>Go {x.go??'—'}%</b><small>Codex {x.codex??'—'}%</small></span>
         <span className="record-decision"><b>{(value(x.kind)||t('decision'))} · {(value(x.reason)||x.reason||'—')}</b><small>{(value(x.tier)||x.tier||'—')} → {x.model||t('noModel')}</small></span>
       </div>)}
     </article>
   </div>
}
