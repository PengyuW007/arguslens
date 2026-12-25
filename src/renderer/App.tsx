import {Desktop} from './pages/Desktop'
import React,{useState,useEffect,useMemo} from 'react'
import {translate,type Language,type Message} from '../shared/i18n'
import {useQuotaPreferences} from './hooks/useQuotaPreferences'
import {useAlerts} from './hooks/useAlerts'
import type {Lens,Action} from '../shared/ipc'
import {display} from './display'
import {Alerts} from './pages/Alerts'
import {Tasks} from './pages/Tasks'
import {Quota,type Settings} from './pages/Quota'
import {Records} from './pages/Records'

import {Intelligence,useNews} from './pages/Intelligence'
const pages=['taskScheduling','quota','routingRecords','intelligence'] as const

export function App({initial,api}:{initial:Language,api:Lens}){
 const [desktop,open]=useState(false)
 const views=useQuotaPreferences()
 const [settings,setSettings]=useState<Settings>(null)
 const [selection,onChange]=useState({id:'',turn:'',search:''})
 const [lang,setLang]=useState(initial)
 const [d,set]=useState<any>(),[page,nav]=useState(0)
 const reminders=useAlerts(d?.meters)
 const codex=d?.meters?.find(m=>m.id==='codex')
 const news=useNews(api,JSON.stringify([d?.savedKeys,!!codex?.rows?.length&&!codex.error]))
 const [visit,reveal]=useState(0)
 function showIntelligence(){nav(3);reveal(v=>v+1)}
 const [msg,notice]=useState<Message>(),[action,wait]=useState<Action>()
 const [syncHint,showHint]=useState(false)
 const busy=!!action,syncing=action==='sync'
 const ui=useMemo(()=>display(lang),[lang])
 const {t}=ui
 function showSettings(next:Settings){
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
 const all=!selection.id&&!selection.search
 const includeAll=page===0&&all
 async function refresh(){
   try{
     const result=await api.dashboard(includeAll)
     if(!result?.rows)throw Error()
     set(result)
   }catch{notice('failed')}
 }
 useEffect(()=>{refresh();const timer=setInterval(refresh,2000);return()=>clearInterval(timer)},[includeAll])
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
 const languages=<div className="languages" role="group" aria-label={t('language')}>
     {(['zh','en'] as const).map(l=><button key={l} type="button" lang={l} aria-pressed={lang===l} onClick={()=>switchLanguage(l)}>{l==='zh'?'中文':'English'}</button>)}
   </div>
 const header=<header>
   {desktop&&<Desktop api={api} close={()=>open(false)}/>}
   <button className="brand-account" title="Account & devices" aria-label="Account & devices" onClick={()=>open(true)}><strong title={t('subtitle')}><img src="assets/logo.svg" width="34" height="28" alt=""/>ArgusLens</strong></button>
   <nav>{pages.map((key,i)=><button key={key} aria-pressed={page===i} onClick={()=>nav(i)}>{t(key)}</button>)}</nav>
   <div className="header-tools">
     {d&&<div className="statusbar">
       <b title={t('refreshRate')}><span className={d.installed?'dot active':'dot'}/>{t(d.installed?'routingOn':'monitorOnly')}</b>
       <button aria-disabled={busy} aria-busy={syncing} aria-label={t(syncing?'busy':'sync')} aria-description={t('refreshRate')}
         onMouseEnter={()=>showHint(true)} onMouseLeave={()=>showHint(false)}
         onFocus={()=>showHint(true)} onBlur={()=>showHint(false)}
         onClick={()=>{if(!busy){showHint(false);act('sync')}}}>
         <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
           <path d="M3 8a7.3 7.3 0 0 1 13-2l1 2m0-5v5h-5M17 12a7.3 7.3 0 0 1-13 2l-1-2m0 5v-5h5"/>
         </svg>
       </button>
     </div>}
     {languages}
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
   {d.historyErrors?.length>0&&<div className="dashboard-error" role="alert">{d.historyErrors.join(' / ')} · {t('history')} · {t('failed')}</div>}
   {d.error&&<div className="dashboard-error" role="alert">{t(d.error)}</div>}
   {msg&&msg!=='synced'&&!settings&&<div className="notice" role="status">{t(msg)}
     <button aria-label={t('close')} onClick={()=>notice(undefined)}>×</button>
   </div>}
   {page===0?<Tasks d={d} ui={ui} selection={selection} onChange={onChange}/>:
    page===1?<Quota news={news} navigate={showIntelligence} api={api} options={reminders.options} languages={languages} clear={()=>notice(undefined)} d={d} ui={ui} views={views} settings={settings} showSettings={showSettings} busy={busy} msg={msg} act={act}/>:
    page===2?<Records d={d} ui={ui}/>:<Intelligence key={visit} news={news} ui={ui} meters={d.meters||[]} api={api}/>}
 </main>
}
