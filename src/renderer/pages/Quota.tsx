import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '../collapsible'
import {monitors} from '../../shared/connections'
import {AccountPanel} from './AccountPanel'
import React,{useEffect,useRef,useState} from 'react'
import {Trends,useTrendSelection} from './Trends'
import {Alerts} from './Alerts'
import type {useAlerts} from '../hooks/useAlerts'
import {quotaStatus,type Message} from '../../shared/i18n'
import {expandedQuota,quotaLevel} from '../quota-view'
import type {useQuotaPreferences} from '../hooks/useQuotaPreferences'
import type {Action,Lens} from '../../shared/ipc'
import type {Display} from '../display'

const accounts=new Map<string,typeof monitors[number]>(monitors.map(m=>[m.id,m]))

export type Settings='accounts'|'routing'|null

export function Quota({api,reminders,languages,clear,d,ui,views,settings,showSettings,busy,msg,act}:{
 reminders:ReturnType<typeof useAlerts>,
 api:Lens,languages:React.ReactNode,clear:()=>void,
 d:any,ui:Display,views:ReturnType<typeof useQuotaPreferences>,
 settings:Settings,showSettings:(next:Settings)=>void,
 busy:boolean,msg?:Message,act:(key:Action,value?:unknown)=>Promise<void>
}){
 const {lang,t,time,number}=ui
 const {layout,switchLayout,preferences,expand}=views
 const dialog=useRef<HTMLDialogElement>(null)
 const drawer=useRef<HTMLDialogElement>(null)
 const [panel,setPanel]=useState<'trends'|'alerts'|null>(null)
 const selection=useTrendSelection()
 useEffect(()=>{if(panel)drawer.current?.showModal()},[panel])
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 function period(row:any){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return row.period?t(row.period):row.title||''
 }
 const meters:any[]=(d.meters||[]).filter((m:any)=>accounts.has(m.id))
 const names=meters.filter(m=>m.rows?.length&&!m.error).map(m=>accounts.get(m.id)!.name)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const opened=names.filter(isOpen).length
 function percent(n:number|null){
   if(n===null)return <span className="unlimited">{t('unlimitedWindow')}</span>
   return <span className={'quota-value '+(quotaLevel(n)||'')}>
     <span className="progress-track"><span style={{width:Math.max(0,Math.min(100,n))+'%'}}/></span>
     <b>{number(n)}%</b>
   </span>
 }
 function rowStatus(row:any){
   if(row.value===null)return ''
   const level=quotaLevel(row.value)
   return level&&(!row.state||row.state==='ok')?t(level):quotaStatus(lang,row.state)
 }
 function budgetDetails(row:any,m:any){
   const items:[string,string][]=[]
   const money=(value:number)=>'USD '+number(value)
   if(row.cap!=null)items.push([t('keyLimit')+(row.window?' · '+t(row.window):''),money(row.cap)])
   items.push([t('keySpend'),money(row.spent)])
   if(row.daily!=null)items.push([t('daySpend'),money(row.daily)])
   if(row.weekly!=null)items.push([t('weekSpend'),money(row.weekly)])
   if(row.monthly!=null)items.push([t('monthSpend'),money(row.monthly)])
   if(row.effective!=null)items.push([t('effectiveBudget'),money(row.effective)])
   if(row.freeRequests!=null)items.push([t('freeRequests'),number(row.freeRequests)])
   if(m.account){
     items.push([t('balance'),money(m.account.balance)],[t('accountSpend'),money(m.account.spent)])
   }else if(m.creditError)items.push([t('balance'),t(m.creditError)])
   return items
 }
 function meterGroup(m:any){
   const {name,metric}=accounts.get(m.id)!
   const balance=metric==='balance',budget=metric==='keyLimit',connection=metric==='connectionOnly'
   const paid=t(m.id==='deepseek'?'paid':'cash'),bonus=t(m.id==='deepseek'?'bonus':'voucher')
   const rows=m.error?[]:m.rows||[]
   const open=rows.length>0&&isOpen(name)
   const limiting=rows.find((r:any)=>r.value===m.left)||rows[0]
   let level:Message|null=null
   let summary:string|null=null
   let details:[string,string][]=[]
   if(!limiting)summary='—'
   else if(connection){
     const ids:string[]=limiting.models
     summary=number(ids.length)+(limiting.partial?'+':'')
     const title=t('listedModels')+(limiting.partial?' · '+t('partialList'):'')
     details.push([title,ids.slice(0,3).join(' · ')+(ids.length>3?' …':'')||'—'])
   }else if(budget){
     if(limiting.value===0||limiting.effective===0)level='quotaEmpty'
     summary=limiting.value===null?t('noKeyLimit'):limiting.value==null?'—':'USD '+number(limiting.value)
     details=budgetDetails(limiting,m)
   }else if(metric==='teamBalance'){
     summary='USD '+number(limiting.value)
     details.push([t('spent'),'USD '+number(limiting.spent)])
     if(!m.left)level='noBalance'
   }else if(balance)level=m.left?null:'noBalance'
   else if(m.left!=null)level=quotaLevel(m.left)
   const state=m.error?t(m.error):!limiting?t('checking'):level?t(level):connection||budget?t('connected'):quotaStatus(lang,limiting.state)
   const badge=<span className={'quota-state '+(m.error?'quotaEmpty':limiting?level||'good':'')}>{state}</span>
   if(layout==='cards')return <article key={name} className="quota-card">
     <div className="panel-heading"><h3>{name}</h3>{badge}</div>
     <small>{t(metric)}</small>
     {summary!==null?<>
       <div className="card-total">{summary}</div>
       {details.map(([label,value])=><div className={connection?'card-period card-models':'card-period'} key={label}>
         {label}<b title={value}>{value}</b>
       </div>)}
     </>:balance?rows.map((r:any,j:number)=>
       <div key={j}>
         <div className="card-total"><small>{r.currency}</small>{typeof r.value==='number'?number(r.value):r.value}</div>
         <div className="card-period">{paid}<b>{r.cash==null?r.paid:number(r.cash)}</b></div>
         <div className="card-period">{bonus}<b>{r.voucher==null?r.bonus:number(r.voucher)}</b></div>
       </div>):<>
       <div className="card-total">{percent(m.left)}{m.left!==null&&<small>{t('remaining')}</small>}</div>
       {rows.map((r:any,j:number)=><div key={j} className="card-period">
         <span>{period(r)}<small>{rowStatus(r)}</small></span>
         {r.value===null?<b>{t('unlimitedWindow')}</b>:<b className={'card-percent '+(quotaLevel(r.value)||'')}>{number(r.value)}%</b>}
         <small>{r.reset&&t('reset')+' '+time(r.reset)}</small>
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
       {summary!==null?<span>{summary}</span>:balance?<b>{rows.map((r:any)=>r.currency+' '+(typeof r.value==='number'?number(r.value):r.value)).join(' · ')}</b>:percent(m.left)}
       <span>{metric==='subscription'&&limiting?period(limiting):t(metric)}</span>
       {badge}
       <span>{time(m.at)}</span>
     </CollapsibleTrigger>
     <CollapsibleContent>
       {details.length?details.map(([label,value])=>
         <div className="quota-line quota-detail account-detail" key={label}><span>{label}</span><b>{value}</b></div>):
       rows.map((r:any,j:number)=>balance?
         <div className="quota-line quota-detail" key={j}><span>{r.currency}</span><b>{typeof r.value==='number'?number(r.value):r.value}</b><span>{paid} {r.cash==null?r.paid:number(r.cash)}</span><span>{bonus} {r.voucher==null?r.bonus:number(r.voucher)}</span></div>:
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
         <button className="primary" onClick={()=>{showSettings('accounts')}}>{t('accountSettings')}</button>
         <button onClick={()=>{showSettings('routing')}}>{t('routeSettings')}</button>
       </div>
     </div>
     <div className="monitor-tools">
       <button aria-haspopup="dialog" onClick={()=>setPanel('trends')}>{t('trends')}</button>
       <button aria-haspopup="dialog" onClick={()=>setPanel('alerts')}>{t('alerts')}
         {reminders.alerts.length>0&&<span className="alert-count">{reminders.alerts.length}</span>}
       </button>
       <small>{t('officialNote')}</small>
     </div>
     {panel&&<dialog ref={drawer} className="quota-drawer" aria-label={t(panel)} onClose={()=>setPanel(null)}
       onClick={e=>{if(e.target===e.currentTarget&&e.clientX<e.currentTarget.getBoundingClientRect().left)e.currentTarget.close()}}>
       <div className="panel-heading">
         {(['trends','alerts'] as const).map(key=><button key={key} aria-pressed={panel===key} onClick={()=>setPanel(key)}>{t(key)}</button>)}
         <button className="drawer-close" aria-label={t('close')} onClick={()=>drawer.current?.close()}>×</button>
       </div>
       <div className="drawer-body" key={panel}>
         {panel==='alerts'?<Alerts state={reminders} ui={ui}/>:
           <Trends api={api} ui={ui} busy={busy} catalogAt={d.catalog?.at} selection={selection}/>}
       </div>
     </dialog>}
     {layout==='cards'?<div className="quota-cards">
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </div>:<article className="quota-list">
       <div className="account-header">
         {names.length>0&&<div className="account-bulk">
           <b>{t('accountList')}</b>
           <small>{opened} / {names.length}</small>
           <button className="expand-all" disabled={opened===names.length} onClick={()=>expand(names,true)}>{t('expandAccounts')}</button>
           <button className="collapse-all" disabled={!opened} onClick={()=>expand(names,false)}>{t('collapseAccounts')}</button>
         </div>}
         <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       </div>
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
