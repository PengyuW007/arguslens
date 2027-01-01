// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {durationValue,percentage} from '../../shared/count'
import {Count,Money,Percent} from '../../shared/NumberDetail'
import {OpenAICredits} from '../../shared/OpenAICredits'
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '../collapsible'
import {isDashScope,matchesClient,monitors,type Installations} from '../../shared/connections'
import {RoutingPanel} from './RoutingPanel'
import type {useRoutingCheck} from './SettingsPage'
import {QuotaActions,AccountTools,TrendIcon} from './QuotaToolbar'
import {AccountPanel} from './AccountPanel'
import {compactCount,UsageNumber,useUsageNumbers} from './UsageNumber'
import React,{useEffect,useRef,useState} from 'react'
import {resetTimestamp,type Options} from '../alerts'
import {nextForecast,quotaPace,type Forecast} from '../quota-forecasts'
import {Forecasts,ForecastTime,forecastClock} from './QuotaForecasts'
import {countdown} from '../../shared/announcements'
import type {News} from './Intelligence'
import {quotaStatus,type Message} from '../../shared/i18n'
import {expandedQuota,quotaLevel} from '../quota-view'
import type {useQuotaPreferences} from '../hooks/useQuotaPreferences'
import type {Action,Lens} from '../../shared/ipc'
import type {Display} from '../display'

// Electron supports DurationFormat. TypeScript 5.9 lacks its declaration.
declare namespace Intl {
 class DurationFormat {
   constructor(locale:string,options:{style:'long'})
   format(duration:{days:number,hours:number,minutes:number,seconds:number}):string
 }
}

const accounts=new Map<string,typeof monitors[number]>(monitors.map(m=>[m.id,m]))

const walletLabels:Record<string,Message>={
  'Cash':'walletCash',
  'Grants':'walletGrants',
  'Available credit':'availableCredit',
  'Frozen funds':'frozenFunds',
  'Credit limit':'creditLimit',
  'Outstanding invoices':'invoicesDue',
  'Pending charges':'pendingCharges',
  'Included':'includedCredit',
  'Granted':'grantedCredit',
  'Purchased':'purchasedCredit',
}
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

export function Quota({query,setQuery,folded,setFolded,analyze,news,navigate,api,options,clear,d,ui,views,settings,routing,routingVisible,showSettings,busy,msg,act}:{
 folded:Set<string>,setFolded:React.Dispatch<React.SetStateAction<Set<string>>>,
 query:string,setQuery:(v:string)=>void,analyze:(provider?:string)=>void,news:News,navigate:()=>void,
 options:Options,
 api:Lens,clear:()=>void,
 d:any,ui:Display,views:ReturnType<typeof useQuotaPreferences>,
 settings:Settings,routing:ReturnType<typeof useRoutingCheck>,routingVisible:boolean,showSettings:(next:Settings)=>void,
 busy:boolean,msg?:Message,act:(key:Action,value?:unknown)=>Promise<void>
}){
 const {lang,t,time,number}=ui
 const {layout,switchLayout,preferences,expand}=views
 const dialog=useRef<HTMLDialogElement>(null)
 const [initialMonitor,openMonitor]=useState<string>()
 useEffect(()=>{if(!settings)openMonitor(undefined)},[settings])
 const {root,hint}=useUsageNumbers<HTMLDivElement>(ui,settings??layout)
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 function period(row:any){
   if(row.period==='subscription'&&row.group)return row.group==='Session'?t('sessionWindow'):row.group
   const label=row.period==='hours'?durationValue(row.hours)+' '+t(row.hours===1?'hour':'hours'):
     row.period?t(row.period):row.title||''
   return row.group?row.group+' · '+label:label
 }
 const meters=news.meters.filter(m=>accounts.has(m.id))
 const search=query.trim().toLowerCase()
 const visible=meters.filter(m=>matchesClient(accounts.get(m.id)!,search))
 const [installed,setInstalled]=useState<Installations>({})
 const [allClients,expandClients]=useState(false)
 useEffect(()=>{
   if(settings||!api.discover)return
   let active=true
   const scan=()=>api.discover('installations').then(result=>{
     if(active&&result!=='failed')setInstalled(result.installations??{})
   }).catch(()=>{})
   void scan()
   window.addEventListener('focus',scan)
   return ()=>{active=false;window.removeEventListener('focus',scan)}
 },[settings,api])
 // Installation hints never join the balances, totals, alerts or routing pool.
 const pending=monitors.flatMap(m=>{
   const found=installed[m.id]
   if(!(found?.app||found?.cli)||d.excluded?.['monitor:'+m.id]||!matchesClient(m,search)||
      meters.some(reading=>reading.id===m.id))return []
   const reading=d.meters.find((r:any)=>r.id===m.id)
   if(reading?.notice==='sharedPool')return []
   const error=reading?.error
   const label:Message=found.cli===false?'needsCli':
     error==='museNoAllowance'||error==='clientNoAllowance'?'noPlanReading':
     ['clientSignedOut','codexSignedOut','harnessSignedOut','cursorExpired'].includes(error)?'signInNeeded':
     error&&error!=='cliMissing'&&error!=='codexMissing'?'needsAttention':reading?'pendingCheck':'connect'
   return [{id:m.id,name:m.name,label,app:!!found.app,checked:!!reading}]
 }).sort((a,b)=>Number(b.app)-Number(a.app)||Number(b.checked)-Number(a.checked))
 const limit=allClients||search?pending.length:3
 const emptyMessage=meters.length?t('noProviderMatches'):<>
   {t('noReadings')} <button onClick={()=>showSettings('accounts')}>{ui.providerConnections}</button>
   {Object.keys(d.excluded||{}).some(uid=>uid.startsWith('monitor:'))&&' › '+t('excludedMonitors')}
 </>
 const names=visible.filter(m=>m.rows?.length&&!m.error).map(m=>accounts.get(m.id)!.name)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const expanded=(name:string)=>layout==='list'?isOpen(name):!folded.has(name)
 function toggle(targets:string[],open:boolean){
   if(layout==='list')return expand(targets,open)
   setFolded(previous=>{
     const next=new Set(previous)
     for(const name of targets){
       if(open)next.delete(name)
       else next.add(name)
     }
     return next
   })
 }
 const duration=React.useMemo(()=>new Intl.DurationFormat(lang,{style:'long'}),[lang])
 const now=Date.now()
 const stamp=React.useMemo(()=>forecastClock(ui),[ui])
 const events=news.events
 const [destination,locate]=useState<Forecast>()
 const [selected,select]=useState<string>()
 const [checking,check]=useState<string>()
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
     const top=root.current?.querySelector(layout==='list'?'.account-header':'.view-tools')?.getBoundingClientRect().bottom??0
     if(bounds.top<top||bounds.bottom>innerHeight)target.scrollIntoView({block:'center'})
   }
   locate(undefined)
 },[destination])
 function choose(event:Forecast){
   if(!visible.some(m=>m.id===event.id))setQuery('')
   toggle([event.name],true)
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
   const {name,metric,provider}=accounts.get(m.id)!
   const balance=metric==='balance',budget=metric==='keyLimit',connection=metric==='connectionOnly'
   const dashScope=isDashScope(m.id)
   const metricLabel=dashScope?t('modelRateLimits'):t(metric)
   const deepseek=m.id==='deepseek'||m.id==='harness'
   const paid=t(deepseek?'paid':'cash'),bonus=t(deepseek?'bonus':'voucher')
   const rows=m.error?[]:m.rows||[]
   const forecasts=events.filter(e=>e.id===m.id)
   const matches=(row:unknown)=>forecasts.filter(e=>e.row===row)
   const soonest=nextForecast(forecasts)
   const open=rows.length>0&&expanded(name)
   const heading=<h3>{rows.length?<button className="card-toggle" aria-expanded={open} onClick={()=>toggle([name],!open)}>
     <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2"/></svg>{name}
   </button>:name}</h3>
   const limiting=rows.find((r:any)=>r.value===m.left)||rows[0]
   const fresh=Number.isSafeInteger(m.at)&&m.at<=now&&now-m.at<60000
   const pace=metric==='subscription'&&limiting&&fresh&&!soonest?quotaPace(limiting,m.at):undefined
   const projection=pace&&<small className="pace" data-risk={pace.exhausted!==undefined}>
     {pace.exhausted!==undefined?t('paceExhausted').replace('{time}',stamp(pace.exhausted)):
       t('paceRemaining').replace('{value}',percentage(pace.remaining))}
   </small>
   const trendLabel=name+' · '+t('trends')
   const trendLink=metric==='subscription'&&limiting&&<button className="provider-trends" aria-label={trendLabel}
     data-tooltip={trendLabel} onClick={()=>analyze(provider)}>
     <TrendIcon/><span>{t('trends')}</span>
   </button>
   let level:Message|null=null
   let summary:React.ReactNode=null
   let details:[string,React.ReactNode][]=[]
   const fundsSummary=()=> <Money value={limiting.value} summary={layout!=='cards'}/>
   if(!limiting)summary=m.notice&&m.identity?m.identity:'—'
   else if(connection){
     const ids:string[]=limiting.models
     summary=compactCount(ids.length)+(limiting.partial?'+':'')
     const title=(dashScope?t('reportedLimits'):t('listedModels'))+(limiting.partial?' · '+(dashScope?t('partialResults'):t('partialList')):'')
     details.push([title,ids.slice(0,3).join(' · ')+(ids.length>3?' …':'')||'—'])
   }else if(budget){
     if(limiting.value===0||limiting.effective===0)level='quotaEmpty'
     summary=limiting.value===null?t('noKeyLimit'):fundsSummary()
     details=budgetDetails(limiting,m)
     if(layout!=='cards'&&limiting.value!=null)details.unshift([t('remaining'),<Money value={limiting.value}/>])
   }else if(metric==='teamBalance'){
     summary=fundsSummary()
     if(layout!=='cards')details.push([t('teamBalance'),<Money value={limiting.value}/>])
     if(limiting.spent!=null)details.push([t('spent'),<Money value={limiting.spent}/>])
     if(!m.left)level='noBalance'
   }else if(balance&&(limiting.unit||limiting.parts)){
     const value=limiting.unit?<>{number(limiting.value)} {t(limiting.unit==='points'?'pointUnit':'creditUnit')}</>:<Money currency={limiting.currency} value={limiting.value} summary={layout!=='cards'}/>
     summary=value
     if(layout!=='cards'||!Object.keys(limiting.parts??{}).length)details.push([limiting.unit?t('availableAmount'):t('walletBalance'),value])
     for(const [key,amount] of Object.entries<number>(limiting.parts??{})){
       details.push([walletLabels[key]?t(walletLabels[key]):key,<Money currency={limiting.currency} value={amount}/>])
     }
     if(m.id==='venice'){
       details.push(['DIEM',number(m.diem)],[t('bundledCredits'),number(m.bundled)],[t('inferenceKey'),t(m.accessPermitted?'supported':'unsupported')])
     }
     if(!m.left)level=m.id==='venice'&&(m.diem>0||m.bundled>0)?'lowBalance':'noBalance'
   }else if(m.id==='trae-cn'&&m.left===null){
     summary='0 '+t('creditUnit')
     details.push([t('creditsUsed'),number(m.creditsUsed)])
     level='quotaEmpty'
   }else if(m.id==='ollama-cloud'&&m.left===null){
     level='quotaEmpty'
     summary=<Money value={m.includedUSD}/>
     details.push([t('includedAllowance'),<Money value={m.allowanceUSD}/>])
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
   if(m.planName)cursorDetails.push([t('cursorTier'),m.planName])
   if(m.id==='codex'&&m.codexCredits!=null)cursorDetails.push([t('codexCredits'),<Count value={m.codexCredits}/>])
   if(m.id==='harness'&&m.profileUnavailable){
     cursorDetails.push([t('accountProfile'),m.profileBlock==='blocked'?t('blockedProfile'):
       m.profileBlock==='challenge'?t('verifyProfile'):t('missingProfile')])
     if(m.previousContact)cursorDetails.push([t('contactPrevious'),m.previousContact.value+' · '+time(m.previousContact.at)])
   }
   if(m.billingMode)cursorDetails.push([t('billingMode'),m.billingMode])
   if(m.requests!=null)cursorDetails.push([t('requestsUsed'),number(m.requests)+' / '+number(m.requestLimit)])
   if(m.refill!=null)cursorDetails.push([t('replenishment'),stamp(m.refill)])
   if(m.cycle!=null&&m.cycles!=null)cursorDetails.push([t('currentCycle'),number(m.cycle)+' / '+number(m.cycles)])
   if(m.expires!=null)cursorDetails.push([m.id.startsWith('huggingface')?t('creditExpiry'):t('packageExpiry'),stamp(m.expires)])
   if(m.includedUSD!=null&&m.left!==null)cursorDetails.push([t('includedBalance'),<><Money value={m.includedUSD}/> / <Money value={m.allowanceUSD}/></>])
   if(m.creditsLeft!=null&&m.creditsTotal>0){
     const label=m.id==='workbuddy'||m.expires?t('packageRemaining'):m.id==='mimo-plan'?t('periodRemaining'):
       m.id==='synthetic'?t('weeklyRemaining'):m.id==='trae-cn'?t('creditsRemaining'):t('baseRemaining')
     cursorDetails.push([label,number(m.creditsLeft)+' / '+number(m.creditsTotal)])
     if(m.creditsUsed>m.creditsTotal)cursorDetails.push([t('creditsUsed'),number(m.creditsUsed)])
   }
   if(m.extraUSD!=null)cursorDetails.push([t('extraUsageBalance'),<Money value={m.extraUSD}/>])
   if(plan){
     if(plan.tier)cursorDetails.push([t('cursorTier'),plan.tier])
     for(const [key,label] of [['used','cursorUsed'],['limit','cursorLimit'],['extra','cursorExtra']] as const){
       if(plan[key]!=null)cursorDetails.push([t(label),<Money value={plan[key]/100}/>])
     }
   }
   const credits=m.id==='openai-api'&&<OpenAICredits display={ui} open={api.openBulletin} preview={api.previewGrants}/>
   const service=dashScope?<button className="model-limits" onClick={()=>{openMonitor(m.id);showSettings('accounts')}}>
     {m.error?ui.providerConnections:t('viewModelLimits')} ↗
   </button>:m.id==='cursor'?<div className="cursor-actions">
     {(!m.cursorEnabled||m.error)&&<button className="cursor-usage" disabled={busy} onClick={()=>act('cursorConnect')}>{t('cursorConnect')}</button>}
     <button className="cursor-usage" onClick={()=>api.openBulletin('https://cursor.com/dashboard?tab=usage')}>{t('cursorUsage')} ↗</button></div>:report?.stage&&<button className="service-report" data-stage={report.stage} title={t('incidentNote')} onClick={()=>api.openBulletin(report.url)}>
    <b>{t('incident')} · {t(report.stage)}</b> · {time(report.date)} · {report.text} ↗
   </button>
   const cardHeader=<div className="panel-heading"><div className="quota-title">{heading}{trendLink}</div>{badge}</div>
   if(layout==='cards'&&m.id==='cursor')return <article key={name} className="quota-card cursor-card">
     {cardHeader}
     <div className="card-period"><span>{t('accountLabel')}</span><b>{m.identity||'—'}</b></div>
     <div className="card-period"><span>{t('cursorRemaining')}</span>{limiting?percent(m.left):<small>{t('cursorUnavailable')}</small>}</div>
     {(!rows.length||open)&&cursorDetails.map(([label,value])=><div className="card-period" key={label}><span>{label}</span><b>{value}</b></div>)}
     {open&&limiting?.reset&&<div className="card-period"><span>{t('reset')}</span>{resetTime(limiting.reset,undefined)}</div>}
     {open&&projection}{service}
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
         total=open?null:rows.map((r:any)=><span key={r.currency}>{r.currency} {wallet(r,r.value)}</span>)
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
       {cardHeader}
       {service}<small>{metricLabel}{m.identity&&!m.notice&&' · '+m.identity}{connection&&limiting?.partial&&' · '+(dashScope?t('partialResults'):t('partialList'))}</small>
       {total!==null&&<div className="card-total" title={modelCount}>{total}{modelCount&&<small>{t('modelCount').replace('{count}','').trim()}</small>}</div>}
       {open&&projection}
       {open&&cursorDetails.map(([label,value])=><div className="card-period" key={label}><span>{label}</span><b>{value}</b></div>)}
       {open&&(forecasts.length?items:<CardDetails name={name} items={items} ui={ui}/>)}
       {(!rows.length||open)&&credits}
       <small className="card-check">{t('lastCheck')}<span>{time(m.at)}</span></small>
     </article>
   }
   return <Collapsible className="quota-group" key={name} disabled={!rows.length} open={open} onOpenChange={next=>expand([name],next)}>
     <div className="quota-line quota-overview" onClick={event=>{
       if(!rows.length||(event.target as Element).closest('button'))return
       const trigger=event.currentTarget.querySelector<HTMLButtonElement>('.quota-summary')!
       trigger.focus({preventScroll:true})
       trigger.click()
     }}>
       <div className="quota-title">
         <CollapsibleTrigger className="quota-summary">
           <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
             {rows.length?<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>:
               <circle cx="8" cy="8" r="2" fill="currentColor"/>}
           </svg>
           <b>{name}</b>
         </CollapsibleTrigger>
         {trendLink}
       </div>
       {summary!==null?<span title={modelCount}>{modelCount?t('modelCount').replace('{count}',String(summary)):summary}</span>:balance?
         <b>{rows.map((r:any,i:number)=><React.Fragment key={i}>{i>0&&' · '}<Money currency={r.currency} value={r.value} summary/></React.Fragment>)}</b>:percent(m.left,true)}
       <span>{metric==='subscription'&&limiting?period(limiting):metricLabel}</span>
       <span>{soonest&&soonest.row!==limiting&&<small className="forecast-period">{period(soonest.row)}</small>}
         {resetTime(soonest?.original??limiting?.reset,soonest,'summary')}{projection}</span>
       {badge}
       <span>{time(m.at)}</span>
     </div>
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
     <QuotaActions ui={ui} installed={d.installed} routingVisible={routingVisible} trends={()=>analyze()} showSettings={showSettings}/>
     <Forecasts {...{ui,stamp,events,now,choose,period}}/>
     <AccountTools {...{ui,query,setQuery,layout,switchLayout}} count={visible.length} total={meters.length}
       canExpand={names.length>0} allOpen={names.every(expanded)} toggle={open=>toggle(names,open)}/>
     {!!pending.length&&<div className="local-clients">
       <b>{t('installedClients')}</b>
       {pending.slice(0,limit).map(({id,name,label})=>
         <button key={id} aria-haspopup="dialog" onClick={()=>{openMonitor(id);showSettings('accounts')}}>
           {name} <span>{t(label)} ›</span>
         </button>)}
       {!search&&pending.length>3&&<button aria-expanded={allClients} onClick={()=>expandClients(!allClients)}>
         {allClients?t('collapseAll'):'+'+number(pending.length-limit)}
       </button>}
     </div>}
     {!visible.length&&pending.length?null:layout==='cards'?<div className="quota-cards">
       {visible.length?visible.map(meterGroup):<div className="empty">{emptyMessage}</div>}
     </div>:<article className="quota-list">
       <div className="account-header">
         <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('reset')}{lang==='zh'&&t('time')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       </div>
       {visible.length?visible.map(meterGroup):<div className="empty">{emptyMessage}</div>}
     </article>}
     {routingVisible&&<small>{t('quotaNote')}</small>}
     {settings&&<dialog ref={dialog} className={settings==='accounts'?'settings connections':'settings routing-settings'} aria-labelledby="settings-title" onClose={()=>showSettings(null)}>
       <output className="number-hint" hidden/>
       <div className="panel-heading"><h2 id="settings-title">{settings==='accounts'?ui.providerConnections:'OpenCode '+t('routeSettings')}</h2>
         <button aria-label={t('close')} onClick={()=>dialog.current?.close()}>×</button>
       </div>
       {settings==='accounts'?<AccountPanel initialMonitor={initialMonitor} lang={lang} clock={ui.clock} msg={msg} api={api} dashboard={d} busy={busy} act={act} t={t} time={time} number={number} clear={clear}/>:<RoutingPanel {...routing} {...{d,ui,busy,act,msg,clear}}/>}
     </dialog>}
   </div>
}
