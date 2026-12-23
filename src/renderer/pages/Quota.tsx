import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '../collapsible'
import {monitors} from '../../shared/connections'
import {AccountPanel} from './AccountPanel'
import React,{useEffect,useRef} from 'react'
import {quotaStatus,type Message} from '../../shared/i18n'
import {expandedQuota,quotaLevel} from '../quota-view'
import type {useQuotaPreferences} from '../hooks/useQuotaPreferences'
import type {Action,Lens} from '../../shared/ipc'
import type {Display} from '../display'

export type Settings='accounts'|'routing'|null

export function Quota({api,languages,clear,d,ui,views,settings,showSettings,busy,msg,act}:{
 api:Lens,languages:React.ReactNode,clear:()=>void,
 d:any,ui:Display,views:ReturnType<typeof useQuotaPreferences>,
 settings:Settings,showSettings:(next:Settings)=>void,
 busy:boolean,msg?:Message,act:(key:Action,value?:unknown)=>Promise<void>
}){
 const {lang,t,time,number}=ui
 const {layout,switchLayout,preferences,expand}=views
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 function period(row:any){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return row.period?t(row.period):row.title||''
 }
 const meters=monitors.flatMap(monitor=>{
   const meter=d.meters?.find((m:any)=>m.id===monitor.id)
   return meter?[{monitor,meter}]:[]
 })
 const names=meters.filter(({meter})=>meter.rows?.length&&!meter.error).map(({monitor})=>monitor.name)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const anyOpen=names.some(isOpen)
 function percent(n:number){
   return <span className={'quota-value '+(quotaLevel(n)||'')}>
     <span className="progress-track"><span style={{width:Math.max(0,Math.min(100,n))+'%'}}/></span>
     <b>{number(n)}%</b>
   </span>
 }
 function rowStatus(row:any){
   const level=quotaLevel(row.value)
   return level&&(!row.state||row.state==='ok')?t(level):quotaStatus(lang,row.state)
 }
 function breakdown(row:any){
   if('cash' in row)return [[t('cash'),number(row.cash)],[t('voucher'),number(row.voucher)]]
   if('spent' in row){
     const fields=[[t('spent'),number(row.spent)]]
     if(row.cap!==undefined)fields.unshift([t('keyLimit')+' · '+t(row.window),number(row.cap)])
     return fields
   }
   return [[t('paid'),row.paid],[t('bonus'),row.bonus]]
 }
 function meterGroup({monitor,meter:m}:typeof meters[number]){
   const {name,metric}=monitor
   function amount(row:any,withCurrency=false){
     if(row.value===null&&metric==='keyLimit')return t('noKeyLimit')
     if(row.value==null)return '—'
     const value=typeof row.value==='number'?number(row.value):row.value
     return withCurrency?row.currency+' '+value:value
   }
   const monetary=metric!=='subscription'
   const rows=m.error?[]:m.rows||[]
   const open=rows.length>0&&isOpen(name)
   const limiting=monetary?rows[0]:rows.find((r:any)=>r.value===m.left)||rows[0]
   const empty=metric==='keyLimit'?'quotaEmpty':'noBalance'
   const level=monetary?(m.left===false?empty:null):quotaLevel(m.left)
   const state=m.error?t(m.error):!limiting?t('checking'):level?t(level):quotaStatus(lang,limiting.state)
   const badge=<span className={'quota-state '+(m.error?'quotaEmpty':limiting?level||'good':'')}>{state}</span>
   if(layout==='cards')return <article key={name} className="quota-card">
     <div className="panel-heading"><h3>{name}</h3>{badge}</div>
     <small>{t(metric)}</small>
     {!limiting?<div className="card-total">—</div>:monetary?rows.map((r:any,j:number)=>
       <div key={j}>
         <div className="card-total">
           {r.value!==null&&<small>{r.currency}</small>}{amount(r)}
           {metric==='keyLimit'&&r.value!==null&&<small>{t('remaining')}</small>}
         </div>
         {breakdown(r).map(([label,value])=>
           <div className="card-period" key={label}>{label}<b>{r.currency} {value}</b></div>)}
       </div>):<>
       <div className="card-total">{percent(m.left)}<small>{t('remaining')}</small></div>
       {rows.map((r:any,j:number)=><div key={j} className="card-period">
         <span>{period(r)}<small>{rowStatus(r)}</small></span>
         <b className={'card-percent '+(quotaLevel(r.value)||'')}>{number(r.value)}%</b>
         <small>{t('reset')} {time(r.reset)}</small>
       </div>)}
     </>}
     <small className="card-check">{t('lastCheck')}<span>{time(m.at)}</span></small>
   </article>
   return <Collapsible className="quota-group" key={name} disabled={!rows.length} open={open} onOpenChange={next=>expand([name],next)}>
     <CollapsibleTrigger className="quota-line quota-summary">
       <b>
         <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
           {rows.length?<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>:
             <circle cx="8" cy="8" r="2" fill="currentColor"/>}
         </svg>
         {name}
       </b>
       {!limiting?<span>—</span>:monetary?<b>{rows.map((r:any)=>amount(r,true)).join(' · ')}</b>:percent(m.left)}
       <span>{monetary?t(metric):limiting?period(limiting):'—'}</span>
       {badge}
       <span>{time(m.at)}</span>
     </CollapsibleTrigger>
     <CollapsibleContent>
       {rows.map((r:any,j:number)=>monetary?
         <div className="quota-line quota-detail money-detail" key={j}>
           <span>{r.currency}</span><b>{amount(r)}</b>
           {breakdown(r).map(([label,value])=><span key={label}>{label} {value}</span>)}
         </div>:
         <div className="quota-line quota-detail" key={j}><span>{period(r)}</span>{percent(r.value)}<span>{time(r.reset)}</span><span className={quotaLevel(r.value)||undefined}>{rowStatus(r)}</span></div>)}
     </CollapsibleContent>
   </Collapsible>
 }
 return <div className="quota-page">
     <div className="page-title"><h2>{t('quota')}</h2>
       <div className="quota-switch" role="group" aria-label={t('view')}>
         {(['cards','list'] as const).map(view=><button key={view} aria-pressed={layout===view} onClick={()=>switchLayout(view)}>
           <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
             <path d={view==='cards'?'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z':'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'}/>
           </svg>{t(view)}
         </button>)}
       </div>
       <div className="quota-actions">
         {layout==='list'&&<button className="expand-all" disabled={!names.length} onClick={()=>expand(names,!anyOpen)}>{t(anyOpen?'collapseAll':'expandAll')}</button>}
         <button className="primary" onClick={()=>{showSettings('accounts')}}>{t('accountSettings')}</button>
         <button onClick={()=>{showSettings('routing')}}>{t('routeSettings')}</button>
       </div>
     </div>
     {layout==='cards'?<div className="quota-cards">
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </div>:<article className="quota-list">
       <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </article>}
     <small>{t('quotaNote')}</small>
     {settings&&<dialog ref={dialog} className={settings==='accounts'?'settings connections':'settings'} aria-labelledby="settings-title" onClose={()=>showSettings(null)}>
       <div className="panel-heading"><h2 id="settings-title">{t(settings==='accounts'?'accountSettings':'routeSettings')}</h2>
         {settings==='accounts'&&languages}
         <button aria-label={t('close')} onClick={()=>dialog.current?.close()}>×</button>
       </div>
       {settings==='accounts'?<AccountPanel api={api} dashboard={d} busy={busy} act={act} t={t} time={time} number={number} clear={clear}/>:<div><div className="panel-heading"><div><h3>{t('routing')}</h3><small>{t('routeOrder')}</small></div><span className={'tag '+(d.installed?'good':'')}>{t(d.installed?'active':'inactive')}</span></div>
         <p className="help-text">{t('routingHelp')}</p>
         <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
           <label className="free-option"><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> {t('free')}</label>
           <div className="form-actions"><button disabled={busy||d.installed} className="primary">{t('enable')}</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>{t('restore')}</button></div>
         </form>
       </div>}
       {msg&&<p className="dialog-message" role="status">{t(msg)}</p>}
     </dialog>}
   </div>
}
