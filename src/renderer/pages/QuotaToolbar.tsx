// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useRef} from 'react'
import type {Layout} from '../quota-view'
import type {Display} from '../display'
import type {Settings} from './Quota'
import {compactCount} from './UsageNumber'

function icon(path:string){
 return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
   strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
}

export function TrendIcon(){
 return icon('M2 13l6-6 4 4 6-7M4 17v-1m6 1v-4m6 4v-6')
}

export function QuotaActions({ui:{t,lang,providerConnections},installed,routingVisible,trends,showSettings}:{
 ui:Display,installed:boolean,routingVisible:boolean,trends:()=>void,showSettings:(value:Settings)=>void
}){
 const menu=useRef<HTMLDivElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 function choose(value:Settings){
   menu.current?.hidePopover()
   trigger.current?.focus()
   showSettings(value)
 }
 return <div className="page-title">
   <h2>{t('quota')}</h2>
   <div className="quota-actions monitor-tools">
     <button onClick={trends}><TrendIcon/>{t('trends')} ↗</button>
     <button className="primary" ref={trigger} popoverTarget="quota-menu">
       {icon('M2 6h3m4 0h9M2 14h9m4 0h3M5 4h4v4H5zM11 12h4v4h-4z')}
       {lang==='zh'?t('accountLabel')+t('manage'):'Manage accounts'}{icon('M5 8l5 5 5-5')}
     </button>
     <div id="quota-menu" ref={menu} popover="auto" onToggle={e=>{
       if(e.newState==='open')e.currentTarget.querySelector('button')?.focus()
     }} onKeyDown={e=>{
       if(e.key==='ArrowDown'||e.key==='ArrowUp'){
         e.preventDefault()
         const [first,last]=e.currentTarget.querySelectorAll('button')
         const next=e.target===first&&last?last:first
         next.focus()
       }
     }}>
       <button aria-haspopup="dialog" onClick={()=>choose('accounts')}>
         {icon('M7 2v4m6-4v4M4 6h12v2a6 6 0 0 1-12 0zM10 14v4')}
         <span>{providerConnections}<small>{t('addConnection')} · {t('signIn')} · {t('manage')}</small></span>
       </button>
       {routingVisible&&<button className="routing-open" aria-haspopup="dialog" onClick={()=>choose('routing')}>
         {icon('M5 7v6M5 10h6q4 0 4-4M3 3h4v4H3zM3 13h4v4H3zM13 2h4v4h-4z')}
         <span>{t(installed?'manageRouting':'routeSettings')}<small>OpenCode · {t(installed?'active':'inactive')}</small></span>
       </button>}
     </div>
   </div>
 </div>
}

export function AccountTools({ui:{t},query,setQuery,count,total,layout,switchLayout,canExpand,allOpen,toggle}:{
 ui:Display,query:string,setQuery:(value:string)=>void,count:number,total:number,
 layout:Layout,switchLayout:(value:Layout)=>void,canExpand:boolean,allOpen:boolean,toggle:(open:boolean)=>void
}){
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
   function search(e:KeyboardEvent){
     if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.defaultPrevented)return
     if(document.querySelector(':modal,:popover-open')||document.activeElement?.matches('input,textarea,select,[contenteditable]'))return
     e.preventDefault()
     input.current?.focus()
   }
   document.addEventListener('keydown',search)
   return ()=>document.removeEventListener('keydown',search)
 },[])
 return <div className="view-tools">
   <label className="view-search">
     {icon('M13 13l5 5M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0')}
     <input ref={input} type="search" placeholder={t('accountLabel')} aria-label={t('accountLabel')} aria-keyshortcuts="/"
       value={query} onChange={e=>setQuery(e.target.value)}/>
     {!query&&<kbd aria-hidden="true">/</kbd>}
   </label>
   <span role="status" title={t('officialNote')} aria-description={t('officialNote')}>
     {compactCount(count)} / {compactCount(total)}
     {icon('M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 9v5M10 6v.2')}
   </span>
   {canExpand&&<button className={'account-bulk '+(allOpen?'collapse-all':'expand-all')}
     title={t(allOpen?'collapseAccounts':'expandAccounts')} onClick={()=>toggle(!allOpen)}>
     {icon(allOpen?'M5 3l5 5 5-5M5 17l5-5 5 5':'M5 8l5-5 5 5M5 12l5 5 5-5')}
     {t(allOpen?'collapseAll':'expandAll')}
   </button>}
   <div className="quota-switch" role="group" aria-label={t('view')}>
     {(['list','cards'] as const).map(view=><button key={view} aria-pressed={layout===view} onClick={()=>switchLayout(view)}>
       {icon(view==='cards'?'M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z':'M2 4h1m4 0h11M2 10h1m4 0h11M2 16h1m4 0h11')}{t(view)}
     </button>)}
   </div>
 </div>
}
