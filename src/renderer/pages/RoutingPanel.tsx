// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useState} from 'react'
import {compactCount} from '../../shared/count'
import {routingCandidates,type RoutingCheck} from '../../shared/ipc'
import {displayValue,type Message} from '../../shared/i18n'
import type {Display} from '../display'
import {Records} from './Records'

export function RoutingPanel({report,rescan,d,ui,busy,act,msg,clear}:{
 report?:RoutingCheck,rescan:()=>void,d:React.ComponentProps<typeof Records>['d'] & {installed?:boolean,free?:boolean}
 ui:Display,busy:boolean,act:(action:'enable'|'restore',value?:boolean)=>Promise<void>
 msg?:Message,clear:()=>void
}){
 const {t}=ui
 const [records,showRecords]=useState(false)
 const [free,allowFree]=useState(false)
 useEffect(()=>{
   allowFree(!!d.installed&&!!d.free)
 },[d.installed,d.free])
 const matches=routingCandidates(report,free)
 function modelStatus(model:RoutingCheck['models'][number]){
   if(!report?.opencode)return t('modelUnverified')
   if(model.blocked)return displayValue(ui.lang,'unavailable')
   if(!model.source)return '—'
   return model.free&&!free?t('inactive'):t(model.source)
 }
 const ready=matches.length>0
 return <>
   <div className="routing-tools">
     <div className="quota-switch" role="group" aria-label={t('routeSettings')}>
       <button aria-pressed={!records} onClick={()=>showRecords(false)}>{t('routeSettings')}</button>
       <button aria-pressed={records} onClick={()=>showRecords(true)}>{t('routingRecords')}</button>
     </div>
     <span className={'tag '+(d.installed?'good':'')}>{t(d.installed?'routingOn':'inactive')}</span>
   </div>
   {records?<Records d={d} ui={ui}/>:<div className="routing-body">
     <p className="help-text">{t('routingHelp')}</p>
     {!d.installed&&<div className="routing-check">
       <div className="routing-tools">
         <b role="status">{!report?t('checking'):report.error?t(report.error):!report.opencode?t('noLocalTool'):ready?
           t(matches.length===1?'oneModel':'modelCount').replace('{count}',compactCount(matches.length)):
           t(report.detected?'noModelMatches':'noModels')}</b>
         <button disabled={!report||busy} onClick={()=>{clear();rescan()}}>{t('rescan')}</button>
       </div>
       {report?.models.map(model=><div key={model.ref} className="routing-model" data-match={matches.includes(model)}>
         <code>{model.ref}</code><span>{modelStatus(model)}</span>
       </div>)}
       {!!report?.models.length&&<small>{ready?t('unverifiedModels'):[t('configuration'),t('history'),t('plugin')].join(' / ')}</small>}
     </div>}
     <label className="free-option"><input name="free" type="checkbox" checked={free} disabled={busy||d.installed||!report?.opencode}
       onChange={e=>{clear();allowFree(e.target.checked)}}/> {t('free')}</label>
     <div className="form-actions">
       {d.installed?<button disabled={busy} onClick={()=>act('restore')}>{t('restore')}</button>:
         <button disabled={busy||!ready} className="primary" onClick={()=>act('enable',free)}>{t('enable')}</button>}
     </div>
     {msg&&<p className="dialog-message" role="status">{t(msg)}</p>}
   </div>}
 </>
}
