// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useRef,useState} from 'react'
import type {Display} from '../display'
import type {Lens} from '../../shared/ipc'
import {summary,type DesktopState,type Command} from '../../shared/desktop'
import {monitors} from '../../shared/connections'
import {resetTimestamp} from '../alerts'

type Action=Command['action']
const paths={
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 quota:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
 balance:'M5 6h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12M21 11h-6v4h6'
}
function icon(name:keyof typeof paths){
 return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}

function Readings({state,view,ui}:{state:DesktopState,view:string,ui:Display}){
 const {clock:{zone},eventTime,fullTime}=ui
 const now=Date.now()
 const {meters,usage,start,gaps,stale:staleUsage}=summary(state.devices.filter(d=>!view||view===d.device),now,zone)
 const total=usage.reduce((t,g)=>({calls:t.calls+g.calls,tokens:t.tokens+g.tokens,usd:t.usd+g.usd}),{calls:0,tokens:0,usd:0})
 function row(label:string,g:typeof total){
   return <tr key={label}><td>{label}</td><td>{g.calls.toLocaleString('en-US')}</td><td>{g.tokens.toLocaleString('en-US')}</td><td>{g.usd.toFixed(4)}</td></tr>
 }
 return <div className="desk-scroll" key={view}>
   <h3>Provider readings</h3>
   {!meters.length&&<p>No readings available.</p>}
   {meters.map(m=>{
     const first=m.rows[0]
     const stale=now-m.at>180000
     return <details key={m.id+m.source} className="desk-meter">
       <summary>
         <span className={first?.currency?'desk-wallet':'desk-code'}>{icon(first?.currency?'balance':'quota')}</span>
         <span className="desk-fill"><b>{monitors.find(x=>x.id===m.id)?.name}</b>
           <small>{m.source} · <time title={fullTime(m.at)}>{eventTime(m.at)}</time> {stale&&<em> · Stale</em>}</small>
         </span>
         <span className="desk-value">{!first?'Connected':first.currency?
           <>{first.value===null?'Uncapped':first.currency+' '+first.value}<small>{m.id==='openrouter'?'Key limit':'Balance'}</small></>:
           <>{first.value}% left<small>{first.hours?first.hours+'h':first.period}{m.rows.length>1&&' + '+(m.rows.length-1)+' more'}</small>
             <span className="desk-track"><span style={{width:first.value+'%'}}/></span></>}
         </span>
       </summary>
       <div className="desk-more">
         {m.account?'Account · '+m.account.slice(0,8):'Unverified identity'}
         {m.rows.map((r,i)=><div key={i}>{r.currency?(r.credit?'Account credit · ':'')+r.currency+' '+(r.value??'Uncapped'):
           (r.hours?r.hours+'h':r.period)+' · '+r.value+'% left'}
           {r.spent!=null&&' · Spent '+r.spent+' '+r.currency}
           {!!r.reset&&<time title={fullTime(resetTimestamp(r.reset))}> · Reset {eventTime(resetTimestamp(r.reset))}</time>}</div>)}
       </div>
     </details>
   })}
   <details className="desk-period">
     <summary><h3>Today’s usage <span>{ui.shortDate(now)}</span></h3></summary>
     <small>{ui.periodTime(start,now)}</small>
   </details>
   {gaps.length>0&&<p role="status"><em>Partial coverage</em> · Update and sync the source desktops. Some devices lack data for these times.
     {gaps.map(({from,to})=><small key={from+'-'+to}>{ui.periodTime(from,to)}</small>)}
   </p>}
   {staleUsage&&<p role="status">Some usage is stale. Refresh the source desktop.</p>}
   {!usage.length?(!gaps.length&&!staleUsage&&<p>No usage recorded.</p>):<>
     <table aria-label={'Today’s usage in '+zone}>
       <thead><tr><th>Provider</th><th>Calls</th><th>Tokens</th><th>USD</th></tr></thead>
       <tbody>{usage.map(g=>row(g.provider,g))}</tbody>
       <tfoot>{row(gaps.length?'Subtotal':'Total',total)}</tfoot>
     </table>
     <details className="desk-note"><summary>How totals are calculated</summary>
       USD includes estimates and excludes unpriced calls. Matching hourly call and token totals per provider count once across devices after filtering by local day. Matching account balances use the latest reading.
     </details>
   </>}
 </div>
}

const providers={
 github:{name:'GitHub',icon:<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.5c-2.2.5-2.7-1-2.7-1-.4-.9-1-1.1-1-1.1-.7-.5.1-.5.1-.5.8 0 1.3.9 1.3.9.7 1.3 2 1 2.4.8.1-.5.3-.9.6-1.1-1.8-.2-3.7-.9-3.7-4 0-.9.3-1.6.8-2.2-.1-.2-.4-1 .1-2.2 0 0 .7-.2 2.2.8a8 8 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.5 1.2.2 2 .1 2.2.5.6.8 1.3.8 2.2 0 3.1-1.9 3.8-3.7 4 .4.3.6.8.6 1.6v1.9c0 .2.1.5.5.4A8 8 0 0 0 8 0"/></svg>},
 google:{name:'Google',icon:<svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="3.6"><path stroke="#ea4335" d="M3 6A8 8 0 0 1 15.5 4"/><path stroke="#fbbc05" d="M3 6Q1 10 3 14"/><path stroke="#34a853" d="M3 14A8 8 0 0 0 15.5 16"/><path stroke="#4285f4" d="M15.5 16Q18 14 18 10H10"/></svg>}
}
type AuthPage='methods'|'email'|'inbox'|'success'

export function Desktop({api,close,ui}:{api:Lens,ui:Display,close:()=>void}){
 const {t}=ui
 const dialog=useRef<HTMLDialogElement>(null),password=useRef<HTMLInputElement>(null)
 const [state,set]=useState<DesktopState>(),[busy,wait]=useState<Action>(),[failed,error]=useState(false)
 const [email,address]=useState(''),[view,select]=useState(''),[signup,register]=useState(false)
 const [page,setPage]=useState<AuthPage>('methods')
 const [visible,reveal]=useState(false)
 const [confirm,ask]=useState<'stop'|'logout'>()
 const browser=busy==='github'||busy==='google'
 function navigate(next:AuthPage,create=false){
   if(password.current)password.current.value=''
   reveal(false)
   register(create)
   setPage(next)
   error(false)
   set(current=>current&&{...current,message:undefined})
 }
 async function run(action:Action){
   if(action!=='status')wait(action)
   try{
     const credentials=action==='login'||action==='signup'
     const request=api.desktop(credentials?{action,email:email.trim(),password:password.current?.value}:{action})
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
     else if(result.email&&(action==='login'||action==='github'||action==='google'))setPage('success')
     else if(action==='logout'||action==='status'&&!result.email)setPage('methods')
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
   if(browser)void api.desktop({action:'cancel'})
   dialog.current?.close()
   close()
 }
 const devices=state?.devices??[]
 const sources=devices.map(d=>({
   id:d.device,label:d.platform+' · '+d.device.slice(0,6)+(d.device===state?.device?' · '+t('thisDevice'):'')
 }))
 const source=sources.find(s=>s.id===view)?.label??t('allDevices')
 if(state?.configured&&(!state.email||page==='success')){
   const provider=busy==='github'||busy==='google'?providers[busy]:undefined
   const message=failed?'Could not reach the account service. Try again.':state.message
   return <dialog ref={dialog} className="desktop access" onCancel={dismiss} aria-label="ArgusLens account">
     <button className="desk-quiet access-close" aria-label="Close" onClick={dismiss}>×</button>
     <div className="access-body">
       <img src="assets/logo.svg" width="62" height="62" alt=""/>
       <div key={provider?.name??page+signup} className="access-step" aria-live="polite">
         {provider?<>
           <h2>Continue in your browser</h2>
           <p>Waiting for {provider.name} authorization…</p>
           <button onClick={()=>run('cancel')}>Cancel</button>
         </>:page==='success'?<>
           <h2>You’re signed in</h2>
           <p>Sync stays off until you enable it on this desktop.</p>
           <div className="access-detail">{state.email}<small>Local only</small></div>
           <button className="access-main" onClick={()=>navigate('methods')}>Manage account</button>
           <button className="desk-quiet" disabled={!!busy} onClick={()=>{navigate('methods');ask('logout')}}>Sign out</button>
         </>:page==='inbox'?<>
           <h2>Check your inbox</h2>
           <p>Open the confirmation link in your email, then return here to sign in.</p>
           <div className="access-detail">{email.trim()}</div>
           <button className="access-main" onClick={()=>navigate('email')}>Back to sign in</button>
         </>:page==='email'?<>
           <h2>{signup?'Create with email':'Sign in with email'}</h2>
           <p>{signup?'Confirm your email once to finish setup.':'Enter your ArgusLens account details.'}</p>
           <form onSubmit={e=>{e.preventDefault();if(!busy)run(signup?'signup':'login')}} autoComplete="off">
             <label>Email<input type="email" required maxLength={254} disabled={!!busy} autoComplete="off" value={email} onChange={e=>address(e.target.value)}/></label>
             <div className="access-password">
               <label>Password<input ref={password} type={visible?'text':'password'} disabled={!!busy} required minLength={signup?8:1} maxLength={1024} autoComplete="off"/></label>
               <button type="button" className="access-link" disabled={!!busy} onClick={()=>reveal(!visible)}>{visible?'Hide':'Show'}</button>
             </div>
             {signup&&<small>Use at least eight characters.</small>}
             <button className="access-main" disabled={!!busy}>{busy?'Please wait…':signup?'Create account':'Sign in'}</button>
           </form>
           <button className="desk-quiet" disabled={!!busy} onClick={()=>navigate('methods',signup)}>Other sign-in options</button>
           <button className="access-link" disabled={!!busy} onClick={()=>navigate('email',!signup)}>{signup?'Back to sign in':'Create account'}</button>
         </>:<>
           <h2>{signup?'Create your account':'Sign in to ArgusLens'}</h2>
           <p>{signup?'One account for all your desktops.':'Access your usage across desktops.'}</p>
           {(['github','google'] as const).map(id=><button key={id} className={id==='github'?'access-main':''} disabled={!!busy} onClick={()=>run(id)}>
             {providers[id].icon}Continue with {providers[id].name}
           </button>)}
           <button disabled={!!busy} onClick={()=>navigate('email',signup)}>
             <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1.5" y="3.5" width="17" height="13" rx="3"/><path d="m2 5 8 6 8-6"/></svg>
             Continue with email
           </button>
           <div className="access-switch">{signup?'Already have an account?':'New to ArgusLens?'} <button className="access-link" onClick={()=>navigate('methods',!signup)}>{signup?'Sign in':'Create account'}</button></div>
           <button className="desk-quiet" onClick={dismiss}>Use locally without an account →</button>
         </>}
         {!browser&&page!=='inbox'&&message&&<p role="alert">{message}</p>}
       </div>
     </div>
   </dialog>
 }
 return <dialog ref={dialog} className="desktop" onCancel={dismiss} aria-label="Account and devices">
   <div className="desk-head">
     <div className="desk-fill"><h2>Account &amp; devices</h2><small title={state?.email}>{state?.email||'ArgusLens'}</small></div>
     {state?.email&&<button className="desk-quiet" disabled={!!busy} onClick={()=>ask('logout')}>Sign out</button>}
     <button className="desk-quiet" aria-label="Close" onClick={dismiss}>×</button>
   </div>
   {failed&&<p role="alert">Could not load account settings.</p>}
   {state&&!state.enabled&&state.message&&<p role="status">{state.message}</p>}
   {state&&(!state.configured?<p>Local only. Configure the Supabase URL and publishable key to enable sign-in.</p>:
     !state.enabled?<div className="desk-auth">
       <h3>Local only</h3>
       {state.syncMode==='read-only'?
         <p>View your synced readings. Set up a device key to upload from this Mac.</p>:
         <p>Share masked accounts, balances, quotas, resets, news and estimated costs by provider in 15-minute intervals for the last 26 hours. Share usage history by model, provider and reasoning level, including token counts, account-specific call fingerprints and 15-minute time slots for recent calls. Credentials and conversations stay here. {state.syncMode==='mac'?'This Mac signs each upload automatically. The first sync links its key to this account.':'Windows requires separate approval.'}</p>}
       {!confirm&&<button disabled={!!busy} className="primary" onClick={()=>run('start')}>{state.syncMode==='read-only'?'View synced data':'Enable sync'}</button>}
     </div>:<>
       {sources.length===1&&<small className="desk-source">{t('readingSource')} · {sources[0].label}</small>}
       {sources.length>1&&<details className="desk-source">
         <summary>{t('readingSource')} · {source}</summary>
         <select aria-label={t('readingSource')} aria-describedby="source-scope" value={view} onChange={e=>select(e.target.value)}>
           <option value="">{t('allDevices')}</option>
           {sources.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
         </select>
         <small id="source-scope">{t('sourceScope')}</small>
       </details>}
       <Readings ui={ui} state={state} view={view}/>
     </>)}
   {confirm?<footer>
     <div className="desk-fill">{confirm==='stop'?'Stop sync on this device?':'Sign out on this device?'}<small>Other devices can still see the last shared readings.</small></div>
     <button onClick={()=>ask(undefined)}>Cancel</button>
     <button onClick={()=>{ask(undefined);run(confirm)}}>{confirm==='stop'?'Confirm stop':'Confirm sign out'}</button>
   </footer>:state?.enabled&&<footer>
     <div className="desk-fill" role="status"><span className={'desk-dot'+(state.message?' issue':'')}/>
       {busy?'Syncing…':<>Last sync · {state.last?<time title={ui.fullTime(state.last)}>{ui.eventTime(state.last)}</time>:'Pending'}</>}
       <small>{state.message||(state.syncMode==='read-only'?'Read only · Refreshes every minute':'Automatically every minute')}</small>
     </div>
     <button disabled={!!busy} className="primary" onClick={()=>run('refresh')}>{icon('refresh')}{state.message?'Retry':'Refresh'}</button>
     <button disabled={!!busy} onClick={()=>ask('stop')}>Stop sync</button>
   </footer>}
 </dialog>
}
