// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useState} from 'react'
import {version} from '../../../package.json'
import {compactCount} from '../../shared/count'
import {Legal} from '../../shared/Legal'
import {monitors} from '../../shared/connections'
import type {Message} from '../../shared/i18n'
import {routingCandidates,type Action,type Lens,type RoutingCheck} from '../../shared/ipc'
import type {Display} from '../display'
import type {useAlerts} from '../hooks/useAlerts'
import {AccountPanel} from './AccountPanel'
import {AlertPreferences,icon} from './Alerts'
import {RoutingPanel} from './RoutingPanel'
import {useUsageNumbers} from './UsageNumber'

export function useRoutingCheck(api:Lens,active:boolean,installed?:boolean){
 const [report,setReport]=useState<RoutingCheck>()
 const [revision,update]=useState(0)
 function rescan(){update(n=>n+1)}
 useEffect(()=>{
   setReport(undefined)
   if(!active)return
   let current=true
   async function check(){
     try{
       const result=await api.routingCheck()
       if(result==='failed')throw Error()
       if(current)setReport(result)
     }catch{
       if(current)setReport({opencode:false,models:[],detected:false,error:'checkFailed'})
     }
   }
   void check()
   window.addEventListener('focus',rescan)
   return ()=>{current=false;window.removeEventListener('focus',rescan)}
 },[api,active,installed,revision])
 return {report,rescan}
}

export function routingShortcut(installed:boolean,report?:RoutingCheck){
 return installed||routingCandidates(report).length>0
}

const sections=['accountSettings','toolIntegrations','alertSettings','aboutApp'] as const
type Section=typeof sections[number]|'routing'

const lineIcons:Record<string,string>={
 accountSettings:'M8 3v5m8-5v5M5 8h14v2a7 7 0 0 1-14 0zM12 17v4',
 toolIntegrations:'M9 3v6H3v6h6v6h6v-6h6V9h-6V3Z',
 aboutApp:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 8v.2',
 codex:'M5 6l6 6-6 6m8 0h6',
 'claude-code':'M12 3v18M3 12h18M6 6l12 12m0-12L6 18M9 4l6 16m5-11L4 15m0-6 16 6M15 4 9 20',
 cursor:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M3 7l18 10',
 opencode:'M4 3h16v18H4zM9 8h6v8H9z'
}

function symbol(id:string){
 if(id==='alertSettings')return icon('bell',17)
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
   strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
   <path d={lineIcons[id]??'M3 4h18v13H3zM8 21h8m-4-4v4'}/>
 </svg>
}

function localTools(d:any){
 // The dashboard always has a Codex placeholder, even without a local client.
 return monitors.filter(m=>m.auth!=='key').map(({id,name})=>{
   const meter=d.meters?.find((m:any)=>m.id===id)
   const history=(id==='codex'||id==='harness')&&d.sessions?.some((s:any)=>s.source===name)
   const reading=id==='codex'?!!meter?.rows?.length||meter?.error==='codexSignedOut':!!meter
   return {id,name,detected:!!(history||reading),history}
 }).filter(tool=>tool.detected||['codex','claude-code','cursor'].includes(tool.id))
}

export function SettingsPage({api,ui,d,busy,act,msg,reminders,routing,returnLabel,close,clear}:{
 api:Lens,ui:Display,d:any,busy:boolean,
 act:(action:Action,value?:unknown)=>Promise<void>,msg?:Message,reminders:ReturnType<typeof useAlerts>,
 routing:ReturnType<typeof useRoutingCheck>,returnLabel:string,close:()=>void,clear:()=>void
}){
 const {t,time,number,clock}=ui
 const [section,select]=useState<Section>('toolIntegrations')
 const [monitor,selectMonitor]=useState<string>()
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,section)
 const {report,rescan}=routing
 const active=section==='routing'?'toolIntegrations':section
 const matches=routingCandidates(report).length
 const available=routingShortcut(d.installed,report)
 const status=!report?t('checking'):report.error&&!d.installed?t(report.error):!report.opencode?t('noLocalTool'):
   d.installed?t('routingOn'):matches?t(matches===1?'oneModel':'modelCount').replace('{count}',compactCount(matches)):
   t(report.detected?'noModelMatches':'noModels')
 function go(next:Section,id?:string){
   clear()
   selectMonitor(id)
   select(next)
 }
 const tools=[...localTools(d),{id:'opencode',name:'OpenCode',detected:!!report?.opencode,history:false}]
   .sort((a,b)=>Number(b.detected)-Number(a.detected))
 return <div className="preferences" ref={root}>
   <output className="number-hint" hidden ref={hint}/>
   <div className="preferences-heading">
     <h2>{t('preferences')}</h2>
     <button onClick={close} aria-label={t('back')+' · '+returnLabel}>{icon('back',15)}{returnLabel}</button>
   </div>
   <div className="preferences-layout">
     <div className="preferences-menu" role="group" aria-label={t('preferences')}>
       {sections.map(key=><button key={key} data-section={key} aria-pressed={active===key} onClick={()=>go(key)}>{symbol(key)}{key==='accountSettings'?ui.providerConnections:t(key)}</button>)}
     </div>
     {section==='toolIntegrations'&&<section className="integrations">
       <div className="panel-heading"><h3>{t('toolIntegrations')} <small aria-live="polite">{t('localDetection')} · {compactCount(tools.filter(tool=>tool.detected).length)}</small></h3>
         <button disabled={!report} onClick={rescan}>{icon('refresh',15)}{t(report?'rescan':'checking')}</button>
       </div>
       <article>{tools.map(({id,name,detected,history})=>{
         const oc=id==='opencode'
         return <div key={id} data-tool={id} className="integration-row">
           <span className="integration-icon">{symbol(id)}</span>
           <div><b>{name}</b><small>{oc?status:!detected?t('noLocalTool'):
             history?t('taskAnalysis')+' · '+t('quota'):t('quota')}</small></div>
           {oc?<button className={available?'primary':''} onClick={()=>go('routing')}>
             {t(d.installed?'manageRouting':available?'routeSettings':'compatibility')}
           </button>:detected?<button onClick={()=>go('accountSettings',id)} aria-label={t('manage')+' '+name}>{t('manage')} ›</button>:
             <span className="tag">{t('inactive')}</span>}
         </div>
       })}</article>
     </section>}
     {section==='routing'&&<section className="routing-settings">
       <div className="panel-heading">
         <button onClick={()=>go('toolIntegrations')}>{icon('back',15)}{t('toolIntegrations')}</button>
         <h3>OpenCode {t('routeSettings')}</h3>
       </div>
       <RoutingPanel {...{report,rescan,d,ui,busy,act,msg,clear}}/>
     </section>}
     {section==='accountSettings'&&<article className="connections">
       <AccountPanel lang={ui.lang} key={monitor??'directory'} initialMonitor={monitor} dashboard={d}
         {...{api,busy,msg,act,t,time,number,clock,clear}}/>
     </article>}
     {section==='alertSettings'&&<article className="settings-alerts"><AlertPreferences state={reminders} ui={ui}/></article>}
     {section==='aboutApp'&&<article className="app-about" aria-label={t('aboutApp')}>
       <div className="about-product">
         <img src="assets/logo.svg" width="48" height="48" alt=""/>
         <div><h3>ArgusLens <small>v{version}</small></h3><p>{t('aboutSummary')}</p></div>
       </div>
       <Legal/>
     </article>}
   </div>
 </div>
}
