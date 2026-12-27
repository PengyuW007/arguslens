// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Money,Percent} from '../../shared/NumberDetail'
import {OpenAICredits} from '../../shared/OpenAICredits'
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '../collapsible'
import {monitors} from '../../shared/connections'
import {AccountPanel} from './AccountPanel'
import {compactCount,UsageNumber,useUsageNumbers} from './UsageNumber'
import React,{useEffect,useRef,useState} from 'react'
import {Trends,useTrendSelection} from './Trends'
import {resetTimestamp,type Options} from '../alerts'
import {quotaForecasts,nextForecast,type Forecast} from '../quota-forecasts'
import {Forecasts,ForecastTime,forecastClock} from './QuotaForecasts'
import {countdown} from '../../shared/announcements'
import type {News} from './Intelligence'
import {quotaStatus,type Message} from '../../shared/i18n'
import {expandedQuota,quotaLevel} from '../quota-view'
import type {useQuotaPreferences} from '../hooks/useQuotaPreferences'
import type {Action,Lens} from '../../shared/ipc'
import type {Display} from '../display'

const accounts=new Map<string,typeof monitors[number]>(monitors.map(m=>[m.id,m]))

const previewLimit=3

function CardDetails({name,items,ui}:{name:string,items:React.ReactNode[],ui:Display}){
 const [open,setOpen]=useState(false)
 const modal=useRef<HTMLDialogElement>(null)
 useEffect(()=>{if(open)modal.current?.showModal()},[open])
 const label=ui.lang==='zh'?ui.t('providerView')+ui.t('allProviders'):'View all'
 return <>
   {items.slice(0,previewLimit)}
   {items.length>previewLimit&&<button className="card-more" aria-haspopup="dialog"
     onClick={()=>setOpen(true)}>{label} ({compactCount(items.length)})</button>}
   {open&&<dialog ref={modal} className="settings card-details" aria-label={name}
     onClose={()=>setOpen(false)} onClick={event=>{
       if(event.target===event.currentTarget)modal.current?.close()
     }}>
     <div className="panel-heading">
       <h3>{name}</h3>
       <button aria-label={ui.t('close')} onClick={()=>modal.current?.close()}>×</button>
     </div>
     <div className="card-detail-list">{items}</div>
   </dialog>}
 </>
}

export type Settings='accounts'|'routing'|null

export function Quota({news,navigate,api,options,languages,clear,d,ui,views,settings,showSettings,busy,msg,act}:{
 news:News,navigate:()=>void,
 options:Options,
 api:Lens,languages:React.ReactNode,clear:()=>void,
 d:any,ui:Display,views:ReturnType<typeof useQuotaPreferences>,
 settings:Settings,showSettings:(next:Settings)=>void,
 busy:boolean,msg?:Message,act:(key:Action,value?:unknown)=>Promise<void>
}){
 const {lang,t,time,number}=ui
 const {layout,switchLayout,preferences,expand}=views
 const dialog=useRef<HTMLDialogElement>(null)
 const drawer=useRef<HTMLDialogElement>(null)
 const [trends,showTrends]=useState(false)
 const [query,setQuery]=useState('')
 const selection=useTrendSelection()
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,settings??(trends?'trends':layout))
 useEffect(()=>{if(trends)drawer.current?.showModal()},[trends])
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 function period(row:any){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return row.period?t(row.period):row.title||''
 }
 const meters:any[]=(d.meters||[]).filter((m:any)=>accounts.has(m.id))
 const search=query.trim().toLowerCase()
 const visible=meters.filter(m=>accounts.get(m.id)!.name.toLowerCase().includes(search)||m.id.toLowerCase().includes(search))
 const emptyMessage=meters.length?t('noProviderMatches'):Object.keys(d.excluded||{}).some(uid=>uid.startsWith('monitor:'))?
   t('noReadings')+' '+t('accountSettings')+' › '+t('excludedMonitors'):t('checking')
 const names=visible.filter(m=>m.rows?.length&&!m.error).map(m=>accounts.get(m.id)!.name)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const opened=names.filter(isOpen).length
 const duration=React.useMemo(()=>new Intl.DurationFormat(lang,{style:'long'}),[lang])
 const now=Date.now()
 const stamp=React.useMemo(()=>forecastClock(ui),[ui])
 const events:Forecast[]=news.failed?[]:meters.flatMap(m=>{
   const account=accounts.get(m.id)!
   return account.metric==='subscription'?quotaForecasts(m,account.name,news.items,now,ui.calendar):[]
 }).sort((a:Forecast,b:Forecast)=>a.at-b.at)
 const [,tick]=useState(0)
 const [destination,locate]=useState<Forecast>()
 const [selected,select]=useState<string>()
 const [checking,check]=useState<string>()
 const hasForecasts=events.length>0
 useEffect(()=>{
   if(!hasForecasts)return
   const timer=setInterval(()=>tick(n=>n+1),1000)
   return ()=>clearInterval(timer)
 },[hasForecasts])
 const previous=useRef(new Set<string>())
 const queued=useRef(new Set<string>())
 function recheck(id:string){
   check(id)
   act('sync',id).finally(()=>check(undefined))
 }
 // Only request a targeted check for a live transition on this page.
 // Late discovery and revisiting the page use the normal minute poll.
 useEffect(()=>{
   const waiting=events.filter(e=>e.state==='waiting'&&
     (previous.current.has(e.target)||queued.current.has(e.target)))
   previous.current=new Set(events.filter(e=>e.state==='active').map(e=>e.target))
   queued.current=new Set(waiting.map(e=>e.target))
   if(!busy&&!checking&&waiting.length){
     const id=waiting[0].id
     for(const e of waiting)if(e.id===id)queued.current.delete(e.target)
     recheck(id)
   }
 })
 React.useLayoutEffect(()=>{
   if(!destination)return
   const target=Array.from(root.current?.querySelectorAll<HTMLElement>('[data-forecast]')||[])
     .find(node=>node.dataset.forecast===destination.target)
   if(target){
     target.focus({preventScroll:true})
     const bounds=target.getBoundingClientRect()
     const top=root.current?.querySelector('.account-header')?.getBoundingClientRect().bottom??0
     if(bounds.top<top||bounds.bottom>innerHeight)target.scrollIntoView({block:'center'})
   }
   locate(undefined)
 },[destination])
 function choose(event:Forecast){
   if(!visible.some(m=>m.id===event.id))setQuery('')
   if(layout==='list')expand([event.name],true)
   select(event.target)
   locate(event)
 }
 function source(event:Forecast){
   const {story,id,state}=event
   const key=event.target
   const active=selected===key
   return <div className="forecast-source" role="group" aria-label={event.name+' · '+period(event.row)} tabIndex={-1} key={key} data-forecast={key} data-selected={!!active}>
     <span title={ui.fullTime(story.date)}>@{story.feed.author} · {t('newsMirror')}</span>
     <button aria-label={t('newsOriginal')+' · @'+story.feed.author} onClick={()=>{news.open(story);navigate()}}>
       {t('newsOriginal')} ›
     </button>
     <span>{t(event.by?'forecastBy':'forecastEstimate')} {stamp(event.at)} · {state==='active'?countdown(event.at,now):
       t(state==='recovered'?'forecastRecovered':state==='reported'?'forecastReported':'forecastWaiting')}</span>
     {(state==='waiting'||state==='reported')&&<button disabled={busy||!!checking} onClick={()=>recheck(id)}>{checking===id?t('checking'):t('sync')}</button>}
   </div>
 }
 function resetTime(value:unknown,early?:Forecast,view:'card'|'summary'|'detail'='detail'){
   const original=resetTimestamp(value)
   if(!Number.isFinite(original)||original<=0)return view==='card'?null:'—'
   if(early)return <ForecastTime event={early} ui={ui} stamp={stamp}/>
   const seconds=Math.ceil((original-now)/1000)
   const span=seconds>0?duration.format({days:Math.floor(seconds/86400),hours:Math.floor(seconds/3600)%24,minutes:Math.floor(seconds/60)%60,seconds:seconds<60?seconds:0}):''
   const title=span?(lang==='zh'?t('remaining')+' '+span:span+' '+t('remaining')):undefined
   return <time title={title}>{view==='card'&&t('reset')+' '}{time(original)}</time>
 }
 function percent(n:number|null,summary=false){
   if(n===null)return <span className="unlimited">{t('unlimitedWindow')}</span>
   return <span className={'quota-value '+(quotaLevel(n)||'')}>
     <span className="progress-track"><span style={{width:Math.max(0,Math.min(100,n))+'%'}}/></span>
     <b><Percent value={n} summary={summary}/></b>
   </span>
 }
 function rowStatus(row:any){
   if(row.value===null)return ''
   const level=quotaLevel(row.value)
   return level&&(!row.state||row.state==='ok')?t(level):quotaStatus(lang,row.state)
 }
 function budgetDetails(row:any,m:any){
   const items:[string,React.ReactNode][]=[]
   const money=(value:number)=><Money value={value}/>
   if(row.cap!=null)items.push([t('keyLimit')+(row.window?' · '+t(row.window):''),money(row.cap)])
   items.push([t('keySpend'),money(row.spent)])
   if(row.daily!=null)items.push([t('daySpend'),money(row.daily)])
   if(row.weekly!=null)items.push([t('weekSpend'),money(row.weekly)])
   if(row.monthly!=null)items.push([t('monthSpend'),money(row.monthly)])
   if(row.effective!=null)items.push([t('effectiveBudget'),money(row.effective)])
   if(row.freeRequests!=null)items.push([t('freeRequests'),<UsageNumber ui={ui} amount={row.freeRequests}/>])
   if(m.account){
     items.push([t('balance'),money(m.account.balance)],[t('accountSpend'),money(m.account.spent)])
   }else if(m.creditError)items.push([t('balance'),t(m.creditError)])
   return items
 }
 function meterGroup(m:any){
   const {name,metric}=accounts.get(m.id)!
   const balance=metric==='balance',budget=metric==='keyLimit',connection=metric==='connectionOnly'
   const deepseek=m.id==='deepseek'||m.id==='harness'
   const paid=t(deepseek?'paid':'cash'),bonus=t(deepseek?'bonus':'voucher')
   const rows=m.error?[]:m.rows||[]
   const forecasts=events.filter(e=>e.id===m.id)
   const matches=(row:unknown)=>forecasts.filter(e=>e.row===row)
   const soonest=nextForecast(forecasts)
   const open=rows.length>0&&isOpen(name)
   const limiting=rows.find((r:any)=>r.value===m.left)||rows[0]
   let level:Message|null=null
   let summary:React.ReactNode=null
   let details:[string,React.ReactNode][]=[]
   const fundsSummary=()=> <Money value={limiting.value} summary={layout!=='cards'}/>
   if(!limiting)summary=m.notice&&m.identity?m.identity:'—'
   else if(connection){
     const ids:string[]=limiting.models
     summary=compactCount(ids.length)+(limiting.partial?'+':'')
     const title=t('listedModels')+(limiting.partial?' · '+t('partialList'):'')
     details.push([title,ids.slice(0,3).join(' · ')+(ids.length>3?' …':'')||'—'])
   }else if(budget){
     if(limiting.value===0||limiting.effective===0)level='quotaEmpty'
     summary=limiting.value===null?t('noKeyLimit'):fundsSummary()
     details=budgetDetails(limiting,m)
     if(layout!=='cards'&&limiting.value!=null)details.unshift([t('remaining'),<Money value={limiting.value}/>])
   }else if(metric==='teamBalance'){
     summary=fundsSummary()
     if(layout!=='cards')details.push([t('teamBalance'),<Money value={limiting.value}/>])
     details.push([t('spent'),<Money value={limiting.spent}/>])
     if(!m.left)level='noBalance'
   }else if(balance)level=m.left?null:'noBalance'
   else if(m.left!=null)level=quotaLevel(m.left)
   const funds=budget&&!m.creditError?[{currency:'USD',value:m.account?.balance}]:balance||metric==='teamBalance'?rows:[]
   if(!level&&options.balance&&funds.some((r:any)=>
     (r.currency==='USD'||r.currency==='CNY')&&r.value!=null&&Number(r.value)<=options[r.currency as 'USD'|'CNY']
   ))level='lowBalance'
   const modelCount=connection&&limiting?number(limiting.models.length)+(limiting.partial?'+':''):undefined
   const state=m.error?t(m.error):m.notice?t(m.notice):!limiting?t('checking'):level?t(level):connection||budget?t('connected'):quotaStatus(lang,limiting.state)
   const pending=forecasts.some(e=>e.state==='waiting'||e.state==='reported')
   const badge=<span className={'quota-state '+(m.error?'quotaEmpty':limiting?level||(pending?'quotaLow':'good'):'')}>{pending&&!level?t(checking===m.id?'checking':'forecastWaiting'):state}</span>
   const report=m.error&&news.reports?.find(f=>f.ids.includes(m.id))?.items[0]
   const plan=m.cursorPlan
   const cursorDetails:[string,React.ReactNode][]=[]
   if(plan){
     if(plan.tier)cursorDetails.push([t('cursorTier'),plan.tier])
     for(const [key,label] of [['used','cursorUsed'],['limit','cursorLimit'],['extra','cursorExtra']] as const){
       if(plan[key]!=null)cursorDetails.push([t(label),<Money value={plan[key]/100}/>])
     }
   }
   const credits=m.id==='openai-api'&&<OpenAICredits display={ui} open={api.openBulletin} preview={api.previewGrants}/>
   const service=m.id==='cursor'?<div className="cursor-actions">
     {(!m.cursorEnabled||m.error)&&<button className="cursor-usage" disabled={busy} onClick={()=>act('cursorConnect')}>{t('cursorConnect')}</button>}
     <button className="cursor-usage" onClick={()=>api.openBulletin('https://cursor.com/dashboard?tab=usage')}>{t('cursorUsage')} ↗</button></div>:report?.stage&&<button className="service-report" data-stage={report.stage} title={t('incidentNote')} onClick={()=>api.openBulletin(report.url)}>
    <b>{t('incident')} · {t(report.stage)}</b> · {time(report.date)} · {report.text} ↗
   </button>
   if(layout==='cards'&&m.id==='cursor')return <article key={name} className="quota-card cursor-card">
     <div className="panel-heading"><h3>{name}</h3>{badge}</div>
     <div className="card-period"><span>{t('accountLabel')}</span><b>{m.identity||'—'}</b></div>
     <div className="card-period"><span>{t('cursorRemaining')}</span>{limiting?percent(m.left):<small>{t('cursorUnavailable')}</small>}</div>
     {cursorDetails.map(([label,value])=><div className="card-period" key={label}><span>{label}</span><b>{value}</b></div>)}
     {limiting?.reset&&<div className="card-period"><span>{t('reset')}</span>{resetTime(limiting.reset,undefined)}</div>}
     {service}
     <small className="card-check">{t('lastCheck')}<span>{time(m.at)}</span></small>
   </article>
   const wallet=(r:any,value:number|string)=><Money currency={r.currency} value={value} prefix=""/>
   if(layout==='cards'){
     let total:React.ReactNode=summary
     let items:React.ReactNode[]
     if(connection&&limiting?.models.length){
       items=limiting.models.map((id:string,index:number)=><div className="card-period card-model" key={index} title={id}>{id}</div>)
     }else if(summary!==null){
       items=details.map(([label,value])=><div className="card-period" key={label}>
         {label}<b title={typeof value==='string'?value:undefined}>{value}</b>
       </div>)
     }else if(balance){
       if(rows.length===1){
         total=<><small>{limiting.currency}</small>{wallet(limiting,limiting.value)}</>
         items=[
           <div className="card-period" key="paid">{paid}<b>{wallet(limiting,limiting.cash??limiting.paid)}</b></div>,
           <div className="card-period" key="bonus">{bonus}<b>{wallet(limiting,limiting.voucher??limiting.bonus)}</b></div>
         ]
       }else{
         total=null
         items=rows.map((r:any)=><div className="card-period" key={r.currency}>
           <span>{r.currency}<small>{paid} {wallet(r,r.paid)} · {bonus} {wallet(r,r.bonus)}</small></span><b>{wallet(r,r.value)}</b>
         </div>)
       }
     }else{
       total=<>{percent(m.left)}{m.left!==null&&<small>{t('remaining')}</small>}</>
       items=rows.map((r:any,j:number)=><React.Fragment key={j}><div className="card-period">
         <span>{period(r)}<small>{rowStatus(r)}</small></span>
         {r.value===null?<b>{t('unlimitedWindow')}</b>:<b className={'card-percent '+(quotaLevel(r.value)||'')}><Percent value={r.value}/></b>}
         <small>{resetTime(r.reset,nextForecast(matches(r)),'card')}</small>
       </div>{matches(r).map(source)}</React.Fragment>)
     }
     return <article key={name} className="quota-card">
       <div className="panel-heading"><h3>{name}</h3>{badge}</div>
       {service}<small>{t(metric)}{m.identity&&!m.notice&&' · '+m.identity}{connection&&limiting?.partial&&' · '+t('partialList')}</small>
       {total!==null&&<div className="card-total" title={modelCount}>{total}{m.id==='openai-api'&&modelCount&&<small>models</small>}</div>}
       {forecasts.length?items:<CardDetails name={name} items={items} ui={ui}/>}
       {credits}
       <small className="card-check">{t('lastCheck')}<span>{time(m.at)}</span></small>
     </article>
   }
   return <Collapsible className="quota-group" key={name} disabled={!rows.length} open={open} onOpenChange={next=>expand([name],next)}>
     <CollapsibleTrigger className="quota-line quota-summary">
       <b>
         <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
           {rows.length?<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>:
             <circle cx="8" cy="8" r="2" fill="currentColor"/>}
         </svg>
         {name}
       </b>
       {summary!==null?<span title={modelCount}>{summary}</span>:balance?
         <b>{rows.map((r:any,i:number)=><React.Fragment key={i}>{i>0&&' · '}<Money currency={r.currency} value={r.value} summary/></React.Fragment>)}</b>:percent(m.left,true)}
       <span>{metric==='subscription'&&limiting?period(limiting):t(metric)}</span>
       <span>{soonest&&soonest.row!==limiting&&<small className="forecast-period">{period(soonest.row)}</small>}
         {resetTime(soonest?.original??limiting?.reset,soonest,'summary')}</span>
       {badge}
       <span>{time(m.at)}</span>
     </CollapsibleTrigger>
     {service}
     {(!rows.length||open)&&credits}
     <CollapsibleContent>
       {m.identity&&<div className="quota-line quota-detail account-detail"><span>{t('accountLabel')}</span><b>{m.identity}</b></div>}
       {cursorDetails.map(([label,value])=><div className="quota-line quota-detail account-detail" key={label}><span>{label}</span><b>{value}</b></div>)}
       {details.length?details.map(([label,value])=>
         <div className="quota-line quota-detail account-detail" key={label}><span>{label}</span><b>{value}</b></div>):
       rows.map((r:any,j:number)=>balance?
         <div className="quota-line quota-detail" key={j}><span>{r.currency}</span><b>{wallet(r,r.value)}</b><span>{paid} {wallet(r,r.cash??r.paid)}</span><span>—</span><span>{bonus} {wallet(r,r.voucher??r.bonus)}</span></div>:
         <React.Fragment key={j}><div className="quota-line quota-detail"><span></span>{percent(r.value)}<span>{period(r)}</span><span>{resetTime(r.reset,nextForecast(matches(r)))}</span><span className={quotaLevel(r.value)||undefined}>{rowStatus(r)}</span></div>{matches(r).map(source)}</React.Fragment>)}
     </CollapsibleContent>
   </Collapsible>
 }
 return <div className="quota-page" ref={root}>
     <output ref={hint} className="number-hint" hidden/>
     <div className="page-title"><h2>{t('quota')}</h2>
       <div className="monitor-tools">
         <button aria-haspopup="dialog" onClick={()=>showTrends(true)}>{t('trends')}</button>
       </div>
       <div className="quota-actions">
         <button className="primary" onClick={()=>{showSettings('accounts')}}>{t('accountSettings')}</button>
         <button onClick={()=>{showSettings('routing')}}>{t('routeSettings')}</button>
       </div>
     </div>

     <div className="view-tools">
       <label className="view-search">
         <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M12 12L18 18"/></svg>
         <input type="search" placeholder={t('accountLabel')} aria-label={t('accountLabel')} value={query} onChange={e=>setQuery(e.target.value)}/>
       </label>
       <span role="status">{compactCount(visible.length)} / {compactCount(meters.length)}</span>
       <small>{t('officialNote')}</small>
       <div className="quota-switch" role="group" aria-label={t('view')}>
         {(['cards','list'] as const).map(view=><button key={view} aria-pressed={layout===view} onClick={()=>switchLayout(view)}>
           <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
             <path d={view==='cards'?'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z':'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'}/>
           </svg>{t(view)}
         </button>)}
       </div>
     </div>
     <Forecasts {...{ui,stamp,events,now,choose,period}}/>
     {trends&&<dialog ref={drawer} className="quota-drawer" aria-label={t('trends')} onClose={()=>showTrends(false)}
       onClick={e=>{if(e.target===e.currentTarget&&e.clientX<e.currentTarget.getBoundingClientRect().left)e.currentTarget.close()}}>
       <output className="number-hint" hidden/>
       <div className="panel-heading">
         <h3>{t('trends')}</h3>
         <button className="drawer-close" aria-label={t('close')} onClick={()=>drawer.current?.close()}>×</button>
       </div>
       <div className="drawer-body">
         <Trends api={api} ui={ui} busy={busy} catalogAt={d.catalog?.at} selection={selection}/>
       </div>
     </dialog>}
     {layout==='cards'?<div className="quota-cards">
       {visible.length?visible.map(meterGroup):<div className="empty">{emptyMessage}</div>}
     </div>:<article className="quota-list">
       <div className="account-header">
         {names.length>0&&<div className="account-bulk">
           <b>{t('accountList')}</b>
           <small>{compactCount(opened)} / {compactCount(names.length)}</small>
           <button className="expand-all" disabled={opened===names.length} onClick={()=>expand(names,true)}>{t('expandAccounts')}</button>
           <button className="collapse-all" disabled={!opened} onClick={()=>expand(names,false)}>{t('collapseAccounts')}</button>
         </div>}
         <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('reset')}{lang==='zh'&&t('time')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       </div>
       {visible.length?visible.map(meterGroup):<div className="empty">{emptyMessage}</div>}
     </article>}
     <small>{t('quotaNote')}</small>
     {settings&&<dialog ref={dialog} className={settings==='accounts'?'settings connections':'settings'} aria-labelledby="settings-title" onClose={()=>showSettings(null)}>
       <output className="number-hint" hidden/>
       <div className="panel-heading"><h2 id="settings-title">{t(settings==='accounts'?'accountSettings':'routeSettings')}</h2>
         {settings==='accounts'&&languages}
         <button aria-label={t('close')} onClick={()=>dialog.current?.close()}>×</button>
       </div>
       {settings==='accounts'?<AccountPanel lang={lang} clock={ui.clock} msg={msg} api={api} dashboard={d} busy={busy} act={act} t={t} time={time} number={number} clear={clear}/>:<div><div className="panel-heading"><div><h3>{t('routing')}</h3><small>{t('routeOrder')}</small></div><span className={'tag '+(d.installed?'good':'')}>{t(d.installed?'active':'inactive')}</span></div>
         <p className="help-text">{t('routingHelp')}</p>
         <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
           <label className="free-option"><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> {t('free')}</label>
           <div className="form-actions"><button disabled={busy||d.installed} className="primary">{t('enable')}</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>{t('restore')}</button></div>
         </form>
       </div>}
       {settings!=='accounts'&&msg&&<p className="dialog-message" role="status">{t(msg)}</p>}
     </dialog>}
   </div>
}
