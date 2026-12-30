// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {menuIdentity} from '../shared/accountIdentity'
import {ThemeSwitch} from '../shared/ThemeSwitch'
import {TimeZonePicker} from '../shared/TimeZonePicker'
import {useSystemTime} from '../shared/useSystemTime'
import {Desktop} from './pages/Desktop'
import React,{useState,useEffect,useMemo,useLayoutEffect} from 'react'
import {translate,type Language,type Message} from '../shared/i18n'
import {useQuotaPreferences} from './hooks/useQuotaPreferences'
import {useAlerts} from './hooks/useAlerts'
import type {Lens,Action} from '../shared/ipc'
import {display} from './display'
import {Alerts,icon} from './pages/Alerts'
import {resolveDates,type Drill,type Period} from './pages/UsageFilters'
import {Tasks} from './pages/Tasks'
import {showReading} from './quota-view'
import {Quota} from './pages/Quota'
import {SettingsPage,useRoutingCheck,routingShortcut} from './pages/SettingsPage'
import {Analytics,type HeatView} from './pages/Analytics'
import {HistoryWarning,useTrendSelection} from './pages/Trends'

import {Intelligence,useNews} from './pages/Intelligence'
const pages=['taskAnalysis','quota','analytics','intelligence'] as const

function glyph(path:string){
 return <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
}

function AppMenu({api,t,language,switchLanguage,zonePicker,open}:{language:Language,zonePicker:React.ReactNode,api:Lens,t:(key:Message)=>string,switchLanguage:(next:Language)=>void,open:()=>void}){
 const trigger=React.useRef<HTMLButtonElement>(null)
 const menu=React.useRef<HTMLDivElement>(null)
 const [visible,show]=useState(false)
 const [status,setStatus]=useState<{signIn?:boolean,label?:Message,avatar?:string,address?:string}>()
 useEffect(()=>{
   if(!visible)return
   let active=true
   async function check(){
     try{
       const result=await api.desktop({action:'status'})
       if(!active)return
       if(result==='failed'||!result.configured)setStatus({label:'accountUnavailable'})
       else if(!result.email)setStatus({signIn:true,label:'syncAcross'})
       else {
         const label=result.message?'syncIssue':!result.enabled?'syncOff':
           result.syncMode==='read-only'?'readerMode':!result.last?'syncPending':undefined
         setStatus({...menuIdentity(result.email,result.initial),label})
       }
     }catch{if(active)setStatus({label:'accountUnavailable'})}
   }
   check()
   return ()=>{active=false}
 },[visible,api])
 const languages=<div className="languages" role="group" aria-label={t('language')}>
     {(['zh','en'] as const).map(l=><button key={l} type="button" lang={l} aria-pressed={language===l} onClick={()=>switchLanguage(l)}>{l==='zh'?'中文':'English'}</button>)}
   </div>
 function dismiss(){
   menu.current?.hidePopover()
   trigger.current?.focus()
 }
 return <>
   <button className="app-trigger" ref={trigger} popoverTarget="app-menu" aria-expanded={visible} aria-description={[t('desktopAccount'),t('menuLanguage'),t('appearance'),t('timeZone')].join(' · ')}>
     <strong title={t('subtitle')}><img src="assets/logo.svg" width="28" height="28" alt=""/>ArgusLens</strong>
     {glyph(visible?'M7 14l5-5 5 5':'M7 10l5 5 5-5')}
   </button>
   <div id="app-menu" popover="auto" ref={menu} onToggle={e=>{
     const opened=e.newState==='open'
     show(opened)
     setStatus(undefined)
     if(opened)e.currentTarget.querySelector('button')?.focus()
   }}>
     <button className="account-entry" aria-haspopup="dialog" onClick={()=>{dismiss();open()}}>
       <i aria-hidden="true">{status?.avatar||glyph('M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0')}</i>
       <span>{t(status?.signIn?'desktopLogin':'accountDevices')}
         {status?.address&&<small dir="ltr">{status.address}</small>}
         {!status?<small>{t('loading')}</small>:status.label&&
           <small className={status.address?'account-note':undefined}>{t(status.label)}</small>}
       </span>
       {glyph('M9 6l6 6-6 6')}
     </button>
     <div className="app-language">{glyph('M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18')}{t('menuLanguage')}{languages}</div>
     <ThemeSwitch language={language}/>
     {visible&&zonePicker}
   </div>
 </>
}

export function App({initial,api}:{initial:Language,api:Lens}){
 const [desktop,open]=useState(false)
 const [review,setReview]=useState(false)
 useEffect(()=>{
   if(desktop||!api.desktop)return
   let active=true
   void api.desktop({action:'status'}).then(state=>{
     if(active&&state!=='failed')setReview(!!state?.reviewRequired)
   }).catch(()=>{})
   return ()=>{active=false}
 },[desktop,api])
 const views=useQuotaPreferences()
 const [settings,setSettings]=useState<'accounts'|'tools'|'routing'|null>(null)
 const preferences=settings==='tools'
 const settingsButton=React.useRef<HTMLButtonElement>(null)
 const settingsOrigin=React.useRef<{page:number,top:number}>(null)
 const [selection,onChange]=useState({id:'',turn:'',search:''})
 const [lang,setLang]=useState(initial)
 const [d,set]=useState<any>(),[page,nav]=useState(0)
 const trends=useTrendSelection()
 const [showTrends,setTrends]=useState(false)
 const [period,setPeriod]=useState<Period>(1)
 const [heat,setHeat]=useState<HeatView>(false)
 const [fromQuota,setFromQuota]=useState(false)
 const [source,setSource]=useState<{period:Period,provider:string,drill:Drill}>()
 function change(period:Period,provider:string){
   setPeriod(period)
   trends.filter(provider)
   trends.select(undefined)
   onChange({id:'',turn:'',search:''})
   setSource(undefined)
 }
 function inspect(drill:Drill){
   change(drill.day?{from:drill.day,to:drill.day}:period,drill.provider??trends.provider)
   setSource({period,provider:trends.provider,drill})
   nav(0)
 }
 function returnToChart(){
   if(source)change(source.period,source.provider)
   nav(2)
 }
 const [query,setQuery]=useState('')
 const [folded,setFolded]=useState(new Set<string>())
 const quotaScroll=React.useRef(0)
 function navigate(next:number){
   showSettings(null)
   if(next!==page){
     setFromQuota(false)
     setSource(undefined)
     quotaScroll.current=0
     setFolded(new Set())
     setQuery('')
     trends.select(undefined)
     trends.selectInterval('daily')
   }
   nav(next)
 }
 function analyze(provider=trends.provider){
   quotaScroll.current=window.scrollY
   change(period,provider)
   setFromQuota(true)
   setTrends(true)
   nav(2)
 }
 useLayoutEffect(()=>{
   const origin=settingsOrigin.current
   if(preferences)window.scrollTo(0,0)
   else{
     window.scrollTo(0,origin?.page===page?origin.top:page===1?quotaScroll.current:0)
     settingsOrigin.current=null
   }
 },[page,preferences])
 const routing=useRoutingCheck(api,!!d&&(page===1||preferences),d?.installed)
 const reminders=useAlerts(d?.meters)
 const codex=d?.meters?.find(m=>m.id==='codex')
 const [visit,reveal]=useState(0)
 function showIntelligence(){navigate(3);reveal(v=>v+1)}
 const [msg,notice]=useState<Message>(),[action,wait]=useState<Action>()
 const [syncHint,showHint]=useState(false)
 const busy=!!action,syncing=action==='sync'
 const clock=useSystemTime()
 const ui=useMemo(()=>display(lang,clock),[lang,clock])
 const meters=(d?.meters||[]).filter((m:any)=>!d.excluded?.['monitor:'+m.id]&&showReading(m,d.savedKeys?.[m.id]))
 const news=useNews(api,JSON.stringify([d?.excluded,d?.savedKeys,!!codex?.rows?.length&&!codex.error]),meters,ui)
 const tickForecasts=page===1&&news.events.length>0
 const [,tick]=useState(0)
 useEffect(()=>{
   if(!tickForecasts)return
   const timer=setInterval(()=>tick(n=>n+1),1000)
   return ()=>clearInterval(timer)
 },[tickForecasts])
 const {t}=ui
 function showSettings(next:typeof settings){
   if(next==='tools')settingsOrigin.current={page,top:window.scrollY}
   if(next)notice(undefined)
   setSettings(next)
 }
 useEffect(()=>{
   document.documentElement.lang=lang==='zh'?'zh-CN':'en'
   document.title='ArgusLens · '+translate(lang,'subtitle')
 },[lang])
 async function switchLanguage(next:Language){
   try{
     if(await api.language(next)!==next)throw Error()
     setLang(next)
     if(msg==='languageError')notice(undefined)
   }catch{notice('languageError')}
 }
 const dates=resolveDates(period,clock.day)
 const filters={period,dates,provider:trends.provider,change}
 const tasks=!preferences&&page===0
 const scope=tasks?[dates.from,dates.to,clock.zone].join('/'):''
 const [loaded,setLoaded]=useState('')
 const sequence=React.useRef(0)
 async function refresh(){
   const request=++sequence.current
   try{
     const result=await api.dashboard(tasks?{interval:'tasks',...dates,zone:clock.zone}:false)
     if(request!==sequence.current)return
     if(!result?.rows)throw Error()
     set(result)
     setLoaded(scope)
   }catch{if(request===sequence.current)notice('failed')}
 }
 useEffect(()=>{
   let active=true,timer:ReturnType<typeof setTimeout>
   async function poll(){
     await refresh()
     if(active)timer=setTimeout(poll,tasks&&dates.from!==clock.day?30000:2000)
   }
   poll()
   return ()=>{active=false;sequence.current++;clearTimeout(timer)}
 },[scope,clock.day])
 useEffect(()=>{
   if(msg!=='synced'||busy)return
   const timer=setTimeout(()=>notice(undefined),5000)
   return()=>clearTimeout(timer)
 },[msg,busy])
 useEffect(()=>{
   if(!syncHint&&msg!=='synced')return
   function dismiss(event:KeyboardEvent){
     if(event.key!=='Escape')return
     showHint(false)
     if(msg==='synced')notice(undefined)
   }
   document.addEventListener('keydown',dismiss)
   return()=>document.removeEventListener('keydown',dismiss)
 },[syncHint,msg])
 async function act(k:Action,v?:unknown){
   wait(k)
   try{notice(await api[k](v));await refresh()}catch{notice('failed')}finally{wait(undefined)}
 }
 const header=<header>
   {desktop&&<Desktop ui={ui} api={api} close={()=>open(false)}/>}
   <AppMenu language={lang} zonePicker={<TimeZonePicker clock={clock} language={lang}/>} api={api} t={t} switchLanguage={switchLanguage} open={()=>open(true)}/>
   <nav>{pages.map((key,i)=><button key={key} aria-pressed={!preferences&&page===i} onClick={()=>navigate(i)}>{t(key)}</button>)}</nav>
   <div className="header-tools">
     {d&&<div className="statusbar">
       <div className="clock-status">{d.installed&&<b title={t('refreshRate')}><span className="dot active"/>{t('routingOn')}</b>}
         <small title={ui.currentOffset}>{clock.zone}</small>
       </div>
       <button aria-disabled={busy} aria-busy={syncing} aria-label={t(syncing?'busy':'sync')} aria-description={t('refreshRate')}
         onMouseEnter={()=>showHint(true)} onMouseLeave={()=>showHint(false)}
         onFocus={()=>showHint(true)} onBlur={()=>showHint(false)}
         onClick={()=>{if(!busy){showHint(false);act('sync')}}}>
         <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
           <path d="M3 8a7.3 7.3 0 0 1 13-2l1 2m0-5v5h-5M17 12a7.3 7.3 0 0 1-13 2l-1-2m0 5v-5h5"/>
         </svg>
       </button>
     </div>}
     {d&&<button ref={settingsButton} className="preferences-open" aria-pressed={preferences} aria-label={t('preferences')}
       onClick={()=>showSettings(preferences?null:'tools')}>{icon('gear')}<span>{t('preferences')}</span></button>}
     <Alerts state={reminders} ui={ui} meters={d?.meters||[]} news={news} navigate={showIntelligence}/>
     {msg==='synced'&&!settings&&!busy?<div className="notice sync-feedback" role="status">
       {t(msg)}<button aria-label={t('close')} onClick={()=>notice(undefined)}>×</button>
     </div>:syncHint&&!busy&&<div className="sync-hint" role="tooltip">
       {t('sync')}<small>{t('refreshRate')}</small>
     </div>}
   </div>
 </header>
 if(!d)return <main>{header}<div className="loading"><h2>{t(msg||'loading')}</h2></div></main>
 return <main>{header}
   {review&&!desktop&&<div className="dashboard-error sync-review" role="status">
     {t('syncReview')}<button onClick={()=>open(true)}>{t('reviewSharing')}</button>
   </div>}
   {!preferences&&page===0&&loaded===scope&&<HistoryWarning result={d} ui={ui}/>}
   {msg&&msg!=='synced'&&!settings&&<div className="notice" role="status">{t(msg)}
     <button aria-label={t('close')} onClick={()=>notice(undefined)}>×</button>
   </div>}
   {preferences?<SettingsPage {...{api,ui,d,busy,act,msg,reminders,routing}}
     returnLabel={t(pages[page])} close={()=>{showSettings(null);settingsButton.current?.focus({preventScroll:true})}} clear={()=>notice(undefined)}/>:
    page===0?<Tasks d={loaded===scope?d:{sessions:[],rows:[],pending:true}} ui={ui} filters={filters}
      drill={source?.drill} parent={showTrends?'trends':'usageOverview'} back={returnToChart} selection={selection} onChange={onChange}/>:
    page===1?<Quota folded={folded} setFolded={setFolded} query={query} setQuery={setQuery} analyze={analyze} news={news} navigate={showIntelligence} api={api} options={reminders.options} clear={()=>notice(undefined)} d={d} ui={ui} views={views} settings={settings} routing={routing} routingVisible={routingShortcut(d.installed,routing.report)} showSettings={showSettings} busy={busy} msg={msg} act={act}/>:
    page===2?<Analytics api={api} ui={ui} busy={busy} catalogAt={d.catalog?.at} selection={trends} showTrends={showTrends} setTrends={setTrends}
      filters={filters} heat={heat} setHeat={setHeat} inspect={inspect} back={fromQuota?()=>nav(1):undefined}/>:<Intelligence key={visit} news={news} ui={ui} meters={d.meters||[]} api={api}/>}
 </main>
}
