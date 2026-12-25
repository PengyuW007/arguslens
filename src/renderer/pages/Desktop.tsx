import React,{useEffect,useRef,useState} from 'react'
import type {Lens} from '../../shared/ipc'
import {summary,type DesktopState,type Command} from '../../shared/desktop'
import {monitors} from '../../shared/connections'
import {resetTimestamp} from '../alerts'

type Action=Command['action']
const time=(ms:number)=>new Date(ms).toLocaleTimeString('en-US')
const date=(ms:number)=>new Date(ms).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
const paths={
 all:'M3 3h13v11H3zM6 18h6M9 14v4M19 8h2v13h-6v-4',
 Mac:'M5 5h14v12H5zM2 20h20',Windows:'M2 4h20v13H2zM12 17v4M8 21h8',
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 quota:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
 balance:'M5 6h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12M21 11h-6v4h6'
}
function icon(name:keyof typeof paths){
 return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}

function Readings({state,view}:{state:DesktopState,view:string}){
 const now=Date.now()
 const {meters,usage}=summary(state.devices.filter(d=>!view||view===d.device),now)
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
           <small>{m.source} · {time(m.at)} {stale&&<em> · Stale</em>}</small>
         </span>
         <span className="desk-value">{!first?'Connected':first.currency?
           <>{first.value===null?'Uncapped':first.currency+' '+first.value}<small>{m.id==='openrouter'?'Key limit':'Balance'}</small></>:
           <>{first.value}% left<small>{first.hours?first.hours+'h':first.period}{m.rows.length>1&&' + '+(m.rows.length-1)+' more'}</small>
             <span className="desk-track"><span style={{width:first.value+'%'}}/></span></>}
         </span>
       </summary>
       <div className="desk-more">
         {m.account?'Account · '+m.account.slice(0,8):'Unverified identity'} · {date(m.at)}
         {m.rows.map((r,i)=><div key={i}>{r.currency?(r.credit?'Account credit · ':'')+r.currency+' '+(r.value??'Uncapped'):
           (r.hours?r.hours+'h':r.period)+' · '+r.value+'% left'}
           {r.spent!=null&&' · Spent '+r.spent+' '+r.currency}
           {!!r.reset&&' · Reset '+date(resetTimestamp(r.reset))}</div>)}
       </div>
     </details>
   })}
   <h3>Today’s usage <span>UTC</span></h3>
   {!usage.length?<p>No usage recorded.</p>:<>
     <table aria-label="Today’s usage in UTC">
       <thead><tr><th>Provider</th><th>Calls</th><th>Tokens</th><th>USD</th></tr></thead>
       <tbody>{usage.map(g=>row(g.provider,g))}</tbody>
       <tfoot>{row('Total',total)}</tfoot>
     </table>
     <details className="desk-note"><summary>How totals are calculated</summary>
       USD includes estimates and excludes unpriced calls. Matching hourly call and token totals per provider count once. Matching account balances use the latest reading.
     </details>
   </>}
 </div>
}

export function Desktop({api,close}:{api:Lens,close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),password=useRef<HTMLInputElement>(null)
 const [state,set]=useState<DesktopState>(),[busy,wait]=useState<Action>(),[failed,error]=useState(false)
 const [email,address]=useState(''),[view,select]=useState(''),[signup,register]=useState(false)
 const [confirm,ask]=useState<'stop'|'logout'>()
 const browser=busy==='github'||busy==='google'
 async function run(action:Action){
   if(action!=='status')wait(action)
   try{
     const credentials=action==='login'||action==='signup'
     const request=api.desktop(credentials?{action,email:email.trim(),password:password.current?.value}:{action})
     if(action!=='status'&&password.current)password.current.value=''
     const result=await request
     if(result==='failed')throw Error()
     set(result)
     error(false)
     if(!result.email)ask(undefined)
     select(current=>result.enabled&&result.devices.some(d=>d.device===current)?current:'')
     if(result.email||action==='logout')address('')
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
   close()
 }
 const devices=state?.devices??[]
 const options=[{id:'',label:'All devices',icon:'all' as const},...devices.map(d=>({
   id:d.device,icon:d.platform==='Mac'?'Mac' as const:'Windows' as const,
   label:d.platform+(devices.filter(x=>x.platform===d.platform).length>1?' · '+d.device.slice(0,6):'')+(d.device===state?.device?' · This device':'')
 }))]
 return <dialog ref={dialog} className="desktop" onCancel={dismiss} aria-label="Account and devices">
   <div className="desk-head">
     <div className="desk-fill"><h2>Account &amp; devices</h2><small title={state?.email}>{state?.email||'ArgusLens'}</small></div>
     {state?.email&&<button className="desk-quiet" disabled={!!busy} onClick={()=>ask('logout')}>Sign out</button>}
     <button className="desk-quiet" aria-label="Close" onClick={dismiss}>×</button>
   </div>
   {failed&&<p role="alert">Could not load account settings.</p>}
   {state&&!state.enabled&&state.message&&<p role="status">{state.message}</p>}
   {state&&(!state.configured?<p>Local only. Configure the Supabase URL and publishable key to enable sign-in.</p>:
     !state.email?<div className="desk-auth">
       {browser?<><p>Complete sign-in in your browser.</p><button onClick={()=>run('cancel')}>Cancel</button></>:<>
         <div className="desk-social">{(['github','google'] as const).map(p=><button key={p} disabled={!!busy} onClick={()=>run(p)}>Continue with {p==='github'?'GitHub':'Google'}</button>)}</div>
         <form onSubmit={e=>{e.preventDefault();if(!busy)run(signup?'signup':'login')}} autoComplete="off">
           <label>Email<input type="email" required autoComplete="off" value={email} onChange={e=>address(e.target.value)}/></label>
           <label>Password<input ref={password} type="password" required minLength={signup?8:1} maxLength={1024} autoComplete="off"/></label>
           {signup&&<small>Use at least eight characters. Confirm your email before signing in.</small>}
           <button className="primary" disabled={!!busy}>{signup?'Create account':'Sign in'}</button>
           <button className="desk-quiet" type="button" disabled={!!busy} onClick={()=>{register(!signup);if(password.current)password.current.value=''}}>{signup?'Back to sign in':'Create account'}</button>
         </form>
       </>}
     </div>:!state.enabled?<div className="desk-auth">
       <h3>Local only</h3>
       <p>Share pseudonymous monitor IDs, balances, quotas, resets and today’s usage across your desktops. Credentials and conversations stay here.</p>
       {!confirm&&<button disabled={!!busy} className="primary" onClick={()=>run('start')}>Enable sync</button>}
     </div>:<>
       {devices.length>2?<select aria-label="Device" value={view} onChange={e=>select(e.target.value)}>
         {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
       </select>:<div className="desk-tabs" role="group" aria-label="Device">
         {options.map(o=><button key={o.id} aria-pressed={o.id===view} onClick={()=>select(o.id)}>{icon(o.icon)}{o.label}</button>)}
       </div>}
       <Readings state={state} view={view}/>
     </>)}
   {confirm?<footer>
     <div className="desk-fill">{confirm==='stop'?'Stop sync on this device?':'Sign out on this device?'}<small>Other devices can still see the last shared readings.</small></div>
     <button onClick={()=>ask(undefined)}>Cancel</button>
     <button onClick={()=>{ask(undefined);run(confirm)}}>{confirm==='stop'?'Confirm stop':'Confirm sign out'}</button>
   </footer>:state?.enabled&&<footer>
     <div className="desk-fill" role="status"><span className={'desk-dot'+(state.message?' issue':'')}/>
       {busy?'Syncing…':'Last sync · '+(state.last?date(state.last):'Pending')}
       <small>{state.message||'Automatically every minute'}</small>
     </div>
     <button disabled={!!busy} className="primary" onClick={()=>run('refresh')}>{icon('refresh')}{state.message?'Retry':'Refresh'}</button>
     <button disabled={!!busy} onClick={()=>ask('stop')}>Stop sync</button>
   </footer>}
 </dialog>
}
