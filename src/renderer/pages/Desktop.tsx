// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {menuIdentity} from '../../shared/accountIdentity'
import {compactCount,durationValue} from '../../shared/count'
import {Count,Money,Percent} from '../../shared/NumberDetail'
import React,{useEffect,useRef,useState} from 'react'
import {desktopMessage,type Message} from '../../shared/i18n'
import type {Display} from '../display'
import type {Lens} from '../../shared/ipc'
import {summary,type DesktopState,type Command} from '../../shared/desktop'
import {monitors} from '../../shared/connections'
import {resetTimestamp} from '../alerts'

type Action=Command['action']
const paths={
 desktop:'M4 4h16a2 2 0 0 1 2 2v10H2V6a2 2 0 0 1 2-2ZM12 16v4m-4 0h8',
 exit:'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m-1-9h12m-5-5 5 5-5 5',
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 quota:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
 balance:'M5 6h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12M21 11h-6v4h6'
}
function icon(name:keyof typeof paths){
 return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}

function SyncPanel({state,ui,view,select,refreshing,failed}:{
 state:DesktopState,ui:Display,view:string,select:(id:string)=>void,refreshing:boolean,failed:boolean
}){
 const {t}=ui
 const sources=state.devices.map(d=>({
   id:d.device,label:d.platform+' · '+d.device.slice(0,6)+(d.device===state.device?' · '+t('thisDevice'):'')
 }))
 const issue=failed||!!state.message
 const reader=state.syncMode==='read-only'
 const status=refreshing?t('syncing'):issue?t('syncIssue'):reader?t('readerMode'):
   !state.last?t('syncPending'):t('lastSync')+' · '+ui.value('success')
 const tone=refreshing?'pending':issue?'issue':!state.last||reader?'pending':'success'
 return <div className="desk-sync">
   <div className="desk-source">
     {icon('desktop')}
     {sources.length>1?<select aria-label={t('readingSource')} aria-describedby="source-scope"
       title={t('sourceScope')} value={view} onChange={e=>select(e.target.value)}>
       <option value="">{t('allDevices')} ({compactCount(sources.length)})</option>
       {sources.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
     </select>:sources[0]?.label??t('readingSource')+' —'}
     {sources.length>1&&<span hidden id="source-scope">{t('sourceScope')}</span>}
   </div>
   <div className={'desk-status '+tone} role="status">
     <span>{status}</span>
     <small>{t('thisDevice')}
       {state.last&&<> · {(issue||reader||refreshing)&&t('lastSync')+' '}<time title={ui.fullTime(state.last)}>{ui.eventTime(state.last)}</time></>}
       {!issue&&<> · {t(reader?'readOnlyRefresh':'autoSync')}</>}
     </small>
     {state.message&&!failed&&<small className="desk-feedback">{desktopMessage(ui.lang,state.message)}</small>}
   </div>
 </div>
}

function Readings({state,view,ui}:{state:DesktopState,view:string,ui:Display}){
 const {t,clock:{zone},eventTime,fullTime}=ui
 const now=Date.now()
 const {meters,usage,start,gaps,stale:staleUsage}=summary(state.devices.filter(d=>!view||view===d.device),now,zone)
 const total=usage.reduce((t,g)=>({calls:t.calls+g.calls,tokens:t.tokens+g.tokens,usd:t.usd+g.usd}),{calls:0,tokens:0,usd:0})
 type Reading=typeof meters[number]['rows'][number]
 function period(r:Reading){
   if(r.hours)return durationValue(r.hours)+' '+t(r.hours===1?'hour':'hours')
   return r.period?t(r.period):'—'
 }
 const [before,after]=t('quotaLeft').split('{value}%')
 const left=(r:Reading,summary=false)=><>{before}<Percent value={r.value} summary={summary}/>{after}</>
 const amount=(r:Reading)=>r.value===null?t('uncapped'):<Money currency={r.currency} value={r.value} summary/>
 function row(label:string,g:typeof total){
   return <tr key={label}><td>{label}</td><td><Count value={g.calls}/></td><td><Count value={g.tokens}/></td><td><Money value={g.usd} prefix=""/></td></tr>
 }
 return <div className="desk-scroll" key={view}>
   <h3>{t('providerReadings')}</h3>
   {!meters.length&&<p>{t('noReadings')}</p>}
   {meters.map(m=>{
     const first=m.rows[0]
     const stale=now-m.at>180000
     return <details key={m.id+m.source} className="desk-meter">
       <summary>
         <span className={first?.currency?'desk-wallet':'desk-code'}>{icon(first?.currency?'balance':'quota')}</span>
         <span className="desk-fill"><b>{monitors.find(x=>x.id===m.id)?.name}</b>
           <small>{m.source} · <time title={fullTime(m.at)}>{eventTime(m.at)}</time> {stale&&<em> · {t('staleReading')}</em>}</small>
         </span>
         <span className="desk-value">{!first?t('connected'):first.currency?
           <>{amount(first)}<small>{t(m.id==='openrouter'?'keyLimit':'shortBalance')}</small></>:
           <>{left(first,true)}<small>{period(first)}{m.rows.length>1&&' · '+t('moreReadings').replace('{count}',compactCount(m.rows.length-1))}</small>
             <span className="desk-track"><span style={{width:first.value+'%'}}/></span></>}
         </span>
       </summary>
       <div className="desk-more">
         {m.account?t('accountLabel')+' · '+m.account.slice(0,8):t('unverifiedIdentity')}
         {m.rows.map((r,i)=><div key={i}>{r.currency?<>{r.credit&&t('accountCredit')+' · '}{r.value===null?t('uncapped'):<Money value={r.value} currency={r.currency}/>}</>:
           <>{period(r)} · {left(r)}</>}
           {r.spent!=null&&<> · {t('amountSpent').replace('{amount}','')}<Money value={r.spent} currency={r.currency}/></>}
           {!!r.reset&&<time title={fullTime(resetTimestamp(r.reset))}> · {t('resetsAt').replace('{time}',eventTime(resetTimestamp(r.reset)))}</time>}</div>)}
       </div>
     </details>
   })}
   <details className="desk-period">
     <summary><h3>{t('todayUsage')} <span>{ui.shortDate(now)}</span></h3></summary>
     <small>{ui.periodTime(start,now)}</small>
   </details>
   {gaps.length>0&&<p role="status"><em>{t('partialCoverage')}</em> · {t('coverageHelp')}
     {gaps.map(({from,to})=><small key={from+'-'+to}>{ui.periodTime(from,to)}</small>)}
   </p>}
   {staleUsage&&<p role="status">{t('staleUsage')}</p>}
   {!usage.length?(!gaps.length&&!staleUsage&&<p>{t('noDailyUsage')}</p>):<>
     <table aria-label={t('usageZone').replace('{zone}',zone)}>
       <thead><tr><th>{t('usageProvider')}</th><th>{t('usageCalls')}</th><th>{t('usageTokens')}</th><th>{t('usageCost')}</th></tr></thead>
       <tbody>{usage.map(g=>row(g.provider,g))}</tbody>
       <tfoot>{row(t(gaps.length?'usageSubtotal':'usageTotal'),total)}</tfoot>
     </table>
     <details className="desk-note"><summary>{t('usageCalculation')}</summary>
       {t('desktopTotals')}
     </details>
   </>}
 </div>
}

const providers={
 github:{name:'GitHub',icon:<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.5c-2.2.5-2.7-1-2.7-1-.4-.9-1-1.1-1-1.1-.7-.5.1-.5.1-.5.8 0 1.3.9 1.3.9.7 1.3 2 1 2.4.8.1-.5.3-.9.6-1.1-1.8-.2-3.7-.9-3.7-4 0-.9.3-1.6.8-2.2-.1-.2-.4-1 .1-2.2 0 0 .7-.2 2.2.8a8 8 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.5 1.2.2 2 .1 2.2.5.6.8 1.3.8 2.2 0 3.1-1.9 3.8-3.7 4 .4.3.6.8.6 1.6v1.9c0 .2.1.5.5.4A8 8 0 0 0 8 0"/></svg>},
 google:{name:'Google',icon:<svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="3.6"><path stroke="#ea4335" d="M3 6A8 8 0 0 1 15.5 4"/><path stroke="#fbbc05" d="M3 6Q1 10 3 14"/><path stroke="#34a853" d="M3 14A8 8 0 0 0 15.5 16"/><path stroke="#4285f4" d="M15.5 16Q18 14 18 10H10"/></svg>}
}
type AuthPage='scope'|'methods'|'email'|'inbox'|'success'

export function Desktop({api,close,ui}:{api:Lens,ui:Display,close:()=>void}){
 const {t}=ui
 const dialog=useRef<HTMLDialogElement>(null),password=useRef<HTMLInputElement>(null)
 const [state,set]=useState<DesktopState>(),[busy,wait]=useState<Action>(),[failed,error]=useState(false)
 const [email,address]=useState(''),[view,select]=useState(''),[signup,register]=useState(false)
 const [page,setPage]=useState<AuthPage>('scope')
 const [sync,consent]=useState(false)
 const [validation,validate]=useState<Message>()
 const [visible,reveal]=useState(false)
 const [confirm,ask]=useState<'stop'|'logout'>()
 const logoutButton=useRef<HTMLButtonElement>(null),stopButton=useRef<HTMLButtonElement>(null)
 const cancelled=useRef<typeof confirm>(undefined)
 useEffect(()=>{
   if(cancelled.current){
     const button=cancelled.current==='logout'?logoutButton:stopButton
     button.current?.focus()
     cancelled.current=undefined
   }
 },[confirm])
 const browser=busy==='github'||busy==='google'
 function navigate(next:AuthPage,create=false){
   if(password.current)password.current.value=''
   reveal(false)
   validate(undefined)
   register(create)
   setPage(next)
   error(false)
   set(current=>current&&{...current,message:undefined})
 }
 function submit(event:React.FormEvent<HTMLFormElement>){
   event.preventDefault()
   if(busy)return
   const field=event.currentTarget.querySelector<HTMLInputElement>('input:invalid')
   if(field){
     validate(field.type==='email'?'validEmail':field.value?'passwordLength':'requiredPassword')
     field.focus()
     return
   }
   validate(undefined)
   run(signup?'signup':'login')
 }
 async function run(action:Action){
   if(action!=='status')wait(action)
   try{
     const credentials=action==='login'||action==='signup'
     const share=sync&&['login','github','google'].includes(action)
     const request=api.desktop({action,...(share?{sync:true}:{}),
       ...(credentials?{email:email.trim(),password:password.current?.value}:{})})
     if(action!=='status'&&password.current)password.current.value=''
     if(credentials)reveal(false)
     const result=await request
     if(result==='failed')throw Error()
     set(result)
     error(false)
     if(!result.email)ask(undefined)
     select(current=>result.enabled&&result.devices.length>1&&result.devices.some(d=>d.device===current)?current:'')
     if(result.email||action==='logout')address('')
     if(result.confirmationSent)setPage('inbox')
     else if(result.email&&(action==='login'||action==='github'||action==='google'))setPage(share?'methods':'success')
     else if(action==='logout'||action==='status'&&!result.email){
       consent(false)
       setPage(result.syncMode==='read-only'?'methods':'scope')
     }
     if(result.email||result.confirmationSent)register(false)
   }catch{error(true)}finally{if(action!=='status')wait(undefined)}
 }
 useEffect(()=>{
   dialog.current?.showModal()
   run('status')
 },[])
 useEffect(()=>{
   if(busy||!state?.enabled)return
   const timer=setInterval(()=>run('status'),5000)
   return ()=>clearInterval(timer)
 },[busy,state?.enabled])
 function dismiss(){
   if(browser||busy==='login'&&sync)void api.desktop({action:'cancel'})
   dialog.current?.close()
   close()
 }
 const feedback=desktopMessage(ui.lang,state?.message)
 if(state?.configured&&(!state.email||page==='success')){
   const provider=busy==='github'||busy==='google'?providers[busy]:undefined
   const message=validation?t(validation):failed?t('desktopUnavailable'):feedback
   return <dialog ref={dialog} className="desktop access" onCancel={dismiss} aria-label={t('desktopAccount')}>
     <button className="desk-quiet access-close" aria-label={t('close')} onClick={dismiss}>×</button>
     <div className="access-body">
       <img src="assets/logo.svg" width="62" height="62" alt=""/>
       <div key={provider?.name??page+signup} className="access-step" aria-live="polite">
         {provider?<>
           <h2>{t('browserContinue')}</h2>
           <p>{t('browserWaiting').replace('{name}',provider.name)}</p>
           <button onClick={()=>run('cancel')}>{t('cancel')}</button>
         </>:page==='scope'?<>
           <h2>{t('reviewSharing')}</h2>
           <p className="access-scope">{t('desktopSharing')} {t('deviceSigning')}</p>
           <button className="access-main" onClick={()=>{consent(true);navigate('methods')}}>{t('loginSync')}</button>
           <button onClick={()=>{consent(false);navigate('methods')}}>{t('signInToView')}</button>
           <button className="desk-quiet" onClick={dismiss}>{t('withoutAccount')}</button>
         </>:page==='success'?<>
           <h2>{t('signedIn')}</h2>
           <p>{t(state.syncMode==='read-only'?'readerSetup':'syncOptIn')}</p>
           <div className="access-detail">{state.email}<small>{t('localOnly')}</small></div>
           <button className="access-main" onClick={()=>navigate('methods')}>{t('manageAccount')}</button>
           <button className="desk-quiet" disabled={!!busy} onClick={()=>{navigate('methods');ask('logout')}}>{t('signOut')}</button>
         </>:page==='inbox'?<>
           <h2>{t('checkInbox')}</h2>
           <p>{t('inboxHelp')}</p>
           <div className="access-detail">{email.trim()}</div>
           <button className="access-main" onClick={()=>navigate('email')}>{t('backToLogin')}</button>
         </>:page==='email'?<>
           <h2>{t(signup?'emailSignup':'emailLogin')}</h2>
           <p>{t(signup?'confirmEmail':sync?'loginSync':'accountDetails')}</p>
           <form noValidate onSubmit={submit} onInput={()=>validate(undefined)} autoComplete="off">
             <label>{t('email')}<input type="email" required maxLength={254} disabled={!!busy} autoComplete="off" value={email} onChange={e=>address(e.target.value)}/></label>
             <div className="access-password">
               <label>{t('password')}<input ref={password} type={visible?'text':'password'} disabled={!!busy} required minLength={signup?8:1} maxLength={1024} autoComplete="off"/></label>
               <button type="button" className="access-link" disabled={!!busy} aria-label={t(visible?'hidePassword':'showPassword')} onClick={()=>reveal(!visible)}>{t(visible?'hide':'show')}</button>
             </div>
             {signup&&<small>{t('passwordLength')}</small>}
             <button className="access-main" disabled={!!busy}>{t(busy?'busy':signup?'createAccount':'signIn')}</button>
           </form>
           <button className="desk-quiet" disabled={!!busy} onClick={()=>navigate('methods',signup)}>{t('otherMethods')}</button>
           <button className="access-link" disabled={!!busy} onClick={()=>navigate('email',!signup)}>{t(signup?'backToLogin':'createAccount')}</button>
         </>:<>
           <h2>{t(signup?'createYourAccount':'desktopLogin')}</h2>
           <p>{t(signup?'oneAccount':sync?'loginSync':state.syncMode==='read-only'?'signInToView':'accessUsage')}</p>
           {(['github','google'] as const).map(id=><button key={id} className={id==='github'?'access-main':''} disabled={!!busy} onClick={()=>run(id)}>
             {providers[id].icon}{t('continueWith').replace('{name}',providers[id].name)}
           </button>)}
           <button disabled={!!busy} onClick={()=>navigate('email',signup)}>
             <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1.5" y="3.5" width="17" height="13" rx="3"/><path d="m2 5 8 6 8-6"/></svg>
             {t('continueEmail')}
           </button>
           <div className="access-switch">{t(signup?'haveAccount':'newAccount')} <button className="access-link" onClick={()=>navigate('methods',!signup)}>{t(signup?'signIn':'createAccount')}</button></div>
           {state.syncMode!=='read-only'?<button className="desk-quiet" disabled={!!busy} onClick={()=>{consent(false);navigate('scope')}}>{t('reviewSharing')}</button>:
             <button className="desk-quiet" onClick={dismiss}>{t('withoutAccount')}</button>}
         </>}
         {!browser&&page!=='inbox'&&message&&<p role="alert">{message}</p>}
       </div>
     </div>
   </dialog>
 }
 return <dialog ref={dialog} className="desktop" onCancel={dismiss} aria-label={t('accountDevices')}>
   <div className="desk-head">
     {state?.email&&<i className="desk-avatar" aria-hidden="true">{menuIdentity(state.email,state.initial).avatar}</i>}
     <div className="desk-fill"><h2>{t('accountDevices')}</h2><small title={state?.email}>{state?.email||'ArgusLens'}</small></div>
     <button className="desk-quiet" aria-label={t('close')} onClick={dismiss}>×</button>
   </div>
   {failed&&<p role="alert">{t('desktopLoadFailed')}</p>}
   {state&&!state.enabled&&state.message&&<p role="status">{feedback}</p>}
   {state&&(!state.configured?<p>{t('configureAccount')}</p>:
     !state.enabled?<div className="desk-auth">
       <h3>{t('localOnly')}</h3>
       {state.syncMode==='read-only'?
         <p>{t('readerSetup')}</p>:
         <p>{t('desktopSharing')} {t(state.syncMode==='mac'?'macSigning':'deviceSigning')}</p>}
     </div>:<>
       <SyncPanel state={state} ui={ui} view={view} select={select} refreshing={busy==='refresh'} failed={failed}/>
       <Readings ui={ui} state={state} view={view}/>
     </>)}
   {confirm?<footer key="confirm">
     <div className="desk-fill" id="desk-question">{t(confirm==='stop'?'stopQuestion':'logoutQuestion')}<small>{t('lastShared')}</small></div>
     <button autoFocus aria-describedby="desk-question" onClick={()=>{cancelled.current=confirm;ask(undefined)}}>{t('cancel')}</button>
     <button onClick={()=>{ask(undefined);run(confirm)}}>{t(confirm==='stop'?'confirmStop':'confirmLogout')}</button>
   </footer>:state?.email&&<footer key="actions">
     <button ref={logoutButton} className="desk-logout" disabled={!!busy} onClick={()=>ask('logout')}>{icon('exit')}{t('signOut')}</button>
     {state.enabled?<>
       <button disabled={!!busy} className="primary" onClick={()=>run('refresh')}>{icon('refresh')}{t(state.message?'retry':'refresh')}</button>
       <button ref={stopButton} disabled={!!busy} onClick={()=>ask('stop')}>{t('stopSync')}</button>
     </>:state.configured&&<button disabled={!!busy} className="primary" onClick={()=>run('start')}>{t(state.syncMode==='read-only'?'viewSynced':'enableSync')}</button>}
   </footer>}
 </dialog>
}
