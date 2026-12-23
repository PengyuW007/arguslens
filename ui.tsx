import React,{useState,useEffect,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {displayValue,formatters,languageOf,translate,type Language,type Message} from './i18n'

const api=(window as any).lens
const pages=['monitor','log','settings'] as const
const tokenLabels=['input','output','reasoning','cacheRead','cacheWrite'] as const
const brands=['OpenCode Go','Codex','DeepSeek API']

function App({initial}:{initial:Language}){
 const [lang,setLang]=useState(initial)
 const [d,set]=useState<any>(),[page,nav]=useState(0),[id,pick]=useState(''),[turn,filter]=useState(''),[search,find]=useState('')
 const [msg,notice]=useState<Message>(),[busy,wait]=useState(false)
 const t=(key:Message)=>translate(lang,key)
 const value=(code:string)=>displayValue(lang,code)
 const {time,number}=useMemo(()=>formatters(lang),[lang])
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
 async function refresh(){
   try{
     const result=await api.dashboard()
     if(!result?.rows)throw Error()
     set(result)
   }catch{notice('failed')}
 }
 useEffect(()=>{refresh();const timer=setInterval(refresh,2000);return()=>clearInterval(timer)},[])
 async function act(k:string,v?:any){
   wait(true)
   try{notice(await api[k](v));await refresh()}catch{notice('failed')}finally{wait(false)}
 }
 const header=<header>
   <strong><svg width="40" height="32" viewBox="0 0 40 32" aria-hidden="true"><path d="M2 16Q20 -8 38 16Q20 40 2 16Z" fill="none" stroke="#68e9c4" strokeWidth="3"/><circle cx="20" cy="16" r="7" fill="#68e9c4"/><circle cx="22" cy="14" r="3" fill="#121920"/></svg>ArgusLens</strong>
   <small>{t('subtitle')}</small><i/>
   <nav>{pages.map((key,i)=><button key={key} aria-pressed={page===i} className={page===i?'on':''} onClick={()=>nav(i)}>{t(key)}</button>)}</nav>
   <div className="languages" role="group" aria-label={t('language')}>
     {(['zh','en'] as const).map(l=><button key={l} type="button" lang={l} aria-pressed={lang===l} onClick={()=>switchLanguage(l)}>{l==='zh'?'中文':'English'}</button>)}
   </div>
 </header>
 if(!d)return <main>{header}<h2>{t(msg||'loading')}</h2></main>
 const sessions=d.sessions.filter(s=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const s=sessions.find(x=>x.id===id)||sessions[0],rows=d.rows.filter(x=>x.session===s?.id)
 const shown=rows.filter(x=>!turn||x.turn===turn)
 const calls=shown.filter(x=>x.kind==='assistant')
 const events=d.events.filter(x=>s&&x.session===s.id.slice(-8)&&(!turn||x.at>=shown[0]?.at&&x.at<(rows.find(y=>y.kind==='user'&&y.at>shown[0]?.at)?.at||Infinity))).map(x=>({...x,kind:'route'}))
 function select(x){pick(x);filter('');find('');nav(0)}
 function period(row){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return t(row.period)
 }
 function meterCard(m,i){
   const balance=m.rows?.[0]
   const title=brands[i]+' · '+t(i===2?'monitorOnly':'subscription')
   return <article key={i}>
     <small>{title}</small>
     <h2>{m.error?t(m.error):!balance?t('checking'):i===2?balance.currency+' '+balance.value:number(m.left)+'% '+t('remaining')}</h2>
     {i<2&&<progress aria-label={title} max="100" value={m.left??0}/>}
     {m.rows?.map((v,j)=><p key={j}>{i===2
       ?[v.currency,t('paid')+' '+v.paid,t('bonus')+' '+v.bonus].join(' · ')
       :[period(v),number(v.value)+'%',t('reset')+' '+time(v.reset),value(v.state)].filter(Boolean).join(' · ')}</p>)}
     <small>{t('lastCheck')}　{time(m.at)}</small>
   </article>
 }
 return <main>{header}
   <section>{d.meters.map(meterCard)}</section>
   <aside>
     <b>{t(d.installed?'routingOn':'monitorOnly')}</b>{t(d.error||'refreshRate')}<i/>
     <div role="status">{msg&&t(msg)}</div>
     <button disabled={busy} onClick={()=>act('sync')}>{t(busy?'busy':'sync')}</button>
   </aside>
   {page===0?<div className="grid">
     <article className="list">
       <input placeholder={t('search')} aria-label={t('search')} value={search} onChange={e=>{find(e.target.value);filter('')}}/>
       {sessions.map(x=><button key={x.id} className={x===s?'on':''} onClick={()=>{pick(x.id);filter('')}}>
         {x.parent_id?'↳ ':''}{x.title}
         <small>{value(x.time_busy>x.time_idle?'running':x.idle_outcome||'idle')} · {x.id.slice(-8)}</small>
       </button>)}
     </article>
     <article>{s?<><h3>{s.title}</h3><small>{s.directory}</small>
       {s.parent_id&&<button onClick={()=>select(s.parent_id)}>{t('parent')}</button>}
       <select aria-label={t('allTurns')} value={turn} onChange={e=>filter(e.target.value)}>
         <option value="">{t('allTurns')} · {number(calls.length)} {t(calls.length===1?'call':'calls')}</option>
         {rows.filter(x=>x.kind==='user').map(x=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}
       </select>
       <aside>{tokenLabels.map((key,i)=><span key={key}>{t(key)} <b>{number(calls.reduce((a,x)=>a+x.tokens[i],0))}</b></span>)}</aside>
       {[...shown,...events].sort((a,b)=>b.at-a.at).map((x,i)=><div className="line" key={i}>
         <small>{[time(x.at),value(x.kind),x.agent,value(x.status)].filter(Boolean).join(' · ')}</small>
         <div>{x.kind==='route'?t('planned')+' · '+value(x.reason)+' · '+value(x.tier)+' → ':x.kind==='assistant'?t('actual')+' · ':''}
           {x.provider&&x.provider+'/'}{x.model} {x.variant||(x.kind==='assistant'?'· '+t('variantMissing'):'')}{x.text}
         </div>
         {x.kind==='assistant'&&<small>{tokenLabels.map((key,j)=>t(key)+' '+number(x.tokens[j])).join('　')}　{t('cost')} {typeof x.cost==='number'?number(x.cost):x.cost??'—'}</small>}
         {x.child&&<button onClick={()=>select(x.child)}>{t('childTask')}</button>}
       </div>)}
     </>:<h3>{t('waiting')}</h3>}</article>
   </div>:page===1?<article>
     <h3>{t('recent')}</h3>{!d.events.length&&t('noEvents')}
     {[...d.events].reverse().map((x,i)=><div key={i} className="line">
       <small>{time(x.at)}　{x.session}　Go {x.go??'—'} · Codex {x.codex??'—'}</small>
       {[value(x.kind),value(x.reason),value(x.tier),x.model||'—'].filter(Boolean).join(' · ')}
     </div>)}
   </article>:<section className="settings">
     <article><h3>{t('accounts')}</h3><p>{t('keyHelp')}</p>
       <form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>
         {['go','deepseek'].map((n,i)=>{
           const name=i?'DeepSeek':'Go'
           const label=name+' '+t('apiKey')
           return <div key={n}>
             <input name={n} type="password" autoComplete="off" placeholder={label} aria-label={label}/>
             <label><input type="checkbox" name={'remove'+n}/> {t('remove')} {name} {t('key')}</label>
           </div>
         })}
         <button className="on" disabled={busy}>{t('save')}</button>
       </form>
     </article>
     <article><h3>{t('routing')}</h3><p>{t('routingHelp')}</p>
       <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
         <label><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> {t('free')}</label>
         <button disabled={busy||d.installed} className="on">{t('enable')}</button>
         <button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>{t('restore')}</button>
       </form>
     </article>
   </section>}
 </main>
}
const root=createRoot(document.getElementById('root')!)
api.language().then(languageOf,()=>languageOf(null)).then(initial=>root.render(<App initial={initial}/>))
