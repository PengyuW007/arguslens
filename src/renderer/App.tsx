import React,{useState,useEffect,useMemo} from 'react'
import {translate,type Language,type Message} from '../shared/i18n'
import {useQuotaPreferences} from './hooks/useQuotaPreferences'
import {useAlerts} from './hooks/useAlerts'
import type {Lens,Action} from '../shared/ipc'
import {display} from './display'
import {Tasks} from './pages/Tasks'
import {Quota,type Settings} from './pages/Quota'
import {Records} from './pages/Records'

const pages=['taskScheduling','quota','routingRecords'] as const

export function App({initial,api}:{initial:Language,api:Lens}){
 const views=useQuotaPreferences()
 const [settings,setSettings]=useState<Settings>(null)
 const [selection,onChange]=useState({id:'',turn:'',search:''})
 const [lang,setLang]=useState(initial)
 const [d,set]=useState<any>(),[page,nav]=useState(0)
 const reminders=useAlerts(d?.meters)
 const [msg,notice]=useState<Message>(),[busy,wait]=useState(false)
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
 async function act(k:Action,v?:unknown){
   wait(true)
   try{notice(await api[k](v));await refresh()}catch{notice('failed')}finally{wait(false)}
 }
 const languages=<div className="languages" role="group" aria-label={t('language')}>
     {(['zh','en'] as const).map(l=><button key={l} type="button" lang={l} aria-pressed={lang===l} onClick={()=>switchLanguage(l)}>{l==='zh'?'中文':'English'}</button>)}
   </div>
 const header=<header>
   <strong><img src="assets/logo.svg" width="34" height="28" alt=""/>ArgusLens</strong>
   <small className="brand-sub">{t('subtitle')}</small><i/>
   <nav>{pages.map((key,i)=><button key={key} aria-pressed={page===i} className={page===i?'on':''} onClick={()=>nav(i)}>{t(key)}
     {key==='quota'&&reminders.alerts.length>0&&<span className="alert-count" title={t('alerts')}>{reminders.alerts.length}</span>}
   </button>)}</nav>
   {languages}
 </header>
 if(!d)return <main>{header}<div className="loading"><h2>{t(msg||'loading')}</h2></div></main>
 return <main>{header}
   <div className="statusbar">
     <span className={d.installed?'dot active':'dot'}/><b>{t(d.installed?'routingOn':'monitorOnly')}</b>
     <span>{d.error?t(d.error):t('refreshRate')}</span><i/>
     {msg&&!settings&&<span className="notice" role="status">{t(msg)}</span>}
     <button disabled={busy} onClick={()=>act('sync')}>{t(busy?'busy':'sync')}</button>
   </div>
   {page===0?<Tasks d={d} ui={ui} selection={selection} onChange={onChange}/>:
    page===1?<Quota api={api} reminders={reminders} languages={languages} clear={()=>notice(undefined)} d={d} ui={ui} views={views} settings={settings} showSettings={showSettings} busy={busy} msg={msg} act={act}/>:
    <Records d={d} ui={ui}/>}
 </main>
}
