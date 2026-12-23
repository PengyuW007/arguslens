import {expandedQuota,quotaLevel,quotaView} from './quota-view'
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from './collapsible'
import React,{useState,useEffect,useMemo,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {displayValue,formatters,languageOf,quotaStatus,translate,type Language,type Message} from './i18n'
import {sessionTree,taskUsage,tokenLabels} from './task'

const api=(window as any).lens
const pages=['taskScheduling','quota','routingRecords'] as const
const metricHelp=['callsHelp','inputHelp','outputHelp','reasoningHelp','cacheReadHelp','cacheWriteHelp'] as const
const revealSession=(button:HTMLButtonElement|null)=>button?.scrollIntoView({block:'nearest'})
const brands=['OpenCode Go','Codex','DeepSeek API']

function App({initial}:{initial:Language}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [layout,setLayout]=useState(()=>{
   try{return quotaView(localStorage.getItem('quotaView'))}catch{return quotaView(null)}
 })
 function switchLayout(next:typeof layout){
   setLayout(next)
   try{localStorage.setItem('quotaView',next)}catch{/* Keep the current view for this session. */}
 }
 const [settings,showSettings]=useState<'accounts'|'routing'|null>(null)
 useEffect(()=>{if(settings)dialog.current?.showModal()},[settings])
 const [preferences,setPreferences]=useState<Record<string,boolean>>(()=>{
   try{return JSON.parse(localStorage.getItem('quotaExpansion')||'{}')||{}}catch{return {}}
 })
 function expand(names:string[],open:boolean){
   const next={...preferences}
   for(const name of names)next[name]=open
   setPreferences(next)
   try{localStorage.setItem('quotaExpansion',JSON.stringify(next))}catch{/* Keep session preferences when storage is unavailable. */}
 }
 const [lang,setLang]=useState(initial)
 const [d,set]=useState<any>(),[page,nav]=useState(0),[id,pick]=useState(''),[turn,filter]=useState(''),[search,find]=useState('')
 const [msg,notice]=useState<Message>(),[busy,wait]=useState(false)
 const t=(key:Message)=>translate(lang,key)
 const value=(code?:string)=>displayValue(lang,code)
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
 const all=!id&&!search
 const includeAll=page===0&&all
 async function refresh(){
   try{
     const result=await api.dashboard(includeAll)
     if(!result?.rows)throw Error()
     set(result)
   }catch{notice('failed')}
 }
 useEffect(()=>{refresh();const timer=setInterval(refresh,2000);return()=>clearInterval(timer)},[includeAll])
 async function act(k:string,v?:any){
   wait(true)
   try{notice(await api[k](v));await refresh()}catch{notice('failed')}finally{wait(false)}
 }
 const header=<header>
   <strong><svg width="34" height="28" viewBox="0 0 40 32" aria-hidden="true"><path d="M2 16Q20 -8 38 16Q20 40 2 16Z" fill="none" stroke="#68e9c4" strokeWidth="3"/><circle cx="20" cy="16" r="7" fill="#68e9c4"/><circle cx="22" cy="14" r="3" fill="#121920"/></svg>ArgusLens</strong>
   <small className="brand-sub">{t('subtitle')}</small><i/>
   <nav>{pages.map((key,i)=><button key={key} aria-pressed={page===i} className={page===i?'on':''} onClick={()=>nav(i)}>{t(key)}</button>)}</nav>
   <div className="languages" role="group" aria-label={t('language')}>
     {(['zh','en'] as const).map(l=><button key={l} type="button" lang={l} aria-pressed={lang===l} onClick={()=>switchLanguage(l)}>{l==='zh'?'中文':'English'}</button>)}
   </div>
 </header>
 if(!d)return <main>{header}<div className="loading"><h2>{t(msg||'loading')}</h2></div></main>
 const sessions=(d.sessions||[]).filter((s:any)=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const s=all?undefined:sessions.find((x:any)=>x.id===id)||sessions[0]
 const selectedTurn=s?.id===id?turn:''
 const usage=taskUsage(d.rows,s?.id,selectedTurn)
 const {sessionRows:rows,sessionCalls}=usage
 const {calls,totals,distribution}=includeAll&&d.overview?d.overview:usage
 const shown=includeAll?d.rows.filter((x:any)=>x.kind==='assistant').sort((a:any,b:any)=>b.at-a.at).slice(0,200):usage.shown
 const titles=new Map<string,string>(sessions.map((x:any)=>[x.id,x.title]))
 const first=shown[0]?.at
 const nextUser=rows.find((x:any)=>x.kind==='user'&&x.at>first)?.at||Infinity
 const events=(d.events||[]).filter((x:any)=>s&&x.session===s.id.slice(-8)&&(!selectedTurn||x.at>=first&&x.at<nextUser)).map((x:any)=>({...x,kind:'route'}))
 function select(x:string){pick(x);filter('');find('');nav(0)}
 function sessionLink(target:string,label:Message){
   const available=d.sessions.some((item:any)=>item.id===target)
   return <button className="small-button" disabled={!available} title={available?undefined:t('sessionUnavailable')} onClick={()=>select(target)}>{t(label)}</button>
 }
 function period(row:any){
   if(row.period==='hours')return number(row.hours)+' '+t(row.hours===1?'hour':'hours')
   return row.period?t(row.period):row.title||''
 }
 const meters:any[]=d.meters||[]
 const names=brands.filter((_,i)=>meters[i]?.rows?.length&&!meters[i].error)
 const isOpen=(name:string)=>expandedQuota(preferences,name,meters.length)
 const anyOpen=names.some(isOpen)
 function percent(n:number){
   return <span className={'quota-value '+(quotaLevel(n)||'')}>
     <span className="progress-track"><span style={{width:Math.max(0,Math.min(100,n))+'%'}}/></span>
     <b>{number(n)}%</b>
   </span>
 }
 function rowStatus(row:any){
   const level=quotaLevel(row.value)
   return level&&(!row.state||row.state==='ok')?t(level):quotaStatus(lang,row.state)
 }
 function meterGroup(m:any,i:number){
   const name=brands[i],balance=name==='DeepSeek API'
   const rows=m.error?[]:m.rows||[]
   const open=rows.length>0&&isOpen(name)
   const limiting=rows.find((r:any)=>r.value===m.left)||rows[0]
   const level=balance?m.left?null:'noBalance':quotaLevel(m.left)
   const state=m.error?t(m.error):!limiting?t('checking'):level?t(level):quotaStatus(lang,limiting.state)
   const badge=<span className={'quota-state '+(m.error?'quotaEmpty':limiting?level||'good':'')}>{state}</span>
   if(layout==='cards')return <article key={name} className="quota-card">
     <div className="panel-heading"><h3>{name}</h3>{badge}</div>
     <small>{t(balance?'monitorOnly':'subscription')}</small>
     {!limiting?<div className="card-total">—</div>:balance?rows.map((r:any,j:number)=>
       <div key={j}>
         <div className="card-total"><small>{r.currency}</small>{r.value}</div>
         <div className="card-period">{t('paid')}<b>{r.paid}</b></div>
         <div className="card-period">{t('bonus')}<b>{r.bonus}</b></div>
       </div>):<>
       <div className="card-total">{percent(m.left)}<small>{t('remaining')}</small></div>
       {rows.map((r:any,j:number)=><div key={j} className="card-period">
         <span>{period(r)}<small>{rowStatus(r)}</small></span>
         <b className={'card-percent '+(quotaLevel(r.value)||'')}>{number(r.value)}%</b>
         <small>{t('reset')} {time(r.reset)}</small>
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
       {!limiting?<span>—</span>:balance?<b>{rows.map((r:any)=>r.currency+' '+r.value).join(' · ')}</b>:percent(m.left)}
       <span>{balance?t('monitorOnly'):limiting?period(limiting):'—'}</span>
       {badge}
       <span>{time(m.at)}</span>
     </CollapsibleTrigger>
     <CollapsibleContent>
       {rows.map((r:any,j:number)=>balance?
         <div className="quota-line quota-detail" key={j}><span>{r.currency}</span><b>{r.value}</b><span>{t('paid')} {r.paid}</span><span>{t('bonus')} {r.bonus}</span></div>:
         <div className="quota-line quota-detail" key={j}><span>{period(r)}</span>{percent(r.value)}<span>{time(r.reset)}</span><span className={quotaLevel(r.value)||undefined}>{rowStatus(r)}</span></div>)}
     </CollapsibleContent>
   </Collapsible>
 }
 return <main>{header}
   <div className="statusbar">
     <span className={d.installed?'dot active':'dot'}/><b>{t(d.installed?'routingOn':'monitorOnly')}</b>
     <span>{d.error?t(d.error):t('refreshRate')}</span><i/>
     {msg&&!settings&&<span className="notice" role="status">{t(msg)}</span>}
     <button disabled={busy} onClick={()=>act('sync')}>{t(busy?'busy':'sync')}</button>
   </div>
   {page===0?<section className="task-page">
    <div className="token-summary">{(['modelCalls',...tokenLabels] as const).map((key,i)=><article key={key}>
      <span>{t(key)}</span><b>{all&&!d.overview?'—':number(i===0?calls:totals[i-1])}</b><small>{t(all&&i===0?'allCallsHelp':metricHelp[i])}</small>
    </article>)}</div>
    <div className="task-layout">
    <aside className="task-sidebar">
     <article className="session-panel">
       <div className="panel-heading"><h3>{t('tasks')}</h3><span className="count">{number(sessions.length)}</span></div>
       <button className="all-sessions" aria-pressed={all} onClick={()=>select('')}>{t('allSessions')}{all&&d.overview&&<b>{number(d.overview.count)}</b>}</button>
       <input className="search" placeholder={t('search')} aria-label={t('search')} value={search} onChange={e=>{find(e.target.value);filter('')}}/>
       <div className="session-list">{sessionTree(sessions).map(({session:x,depth})=><button key={x.id} ref={x===s?revealSession:null} style={{paddingLeft:7+Math.min(depth,6)*14}} className={'session-item '+(x===s?'selected':'')} aria-pressed={x===s} onClick={()=>{pick(x.id);filter('')}}>
         <span className={'state-dot '+(x.time_busy>x.time_idle?'running':'')}/><span className="session-copy"><b title={x.title}>{x.parent_id?'↳ ':''}{x.title||t('untitled')}</b><small>{value(x.time_busy>x.time_idle?'running':x.idle_outcome||'idle')} · {x.id.slice(-8)}</small></span>
       </button>)}</div>
     </article>
     <article className="distribution">
       <h3>{t('distribution')}</h3>
       {calls?<div className="distribution-list" key={(s?.id||'')+selectedTurn}>
         <table><thead><tr><th>{t('providerModel')}</th><th>{t('variant')}</th><th>{t('callCount')}</th></tr></thead>
         <tbody>{distribution.map(({provider,model,variant,count},i)=><tr key={i}>
           <td><small>{provider||'—'}</small>{model||'—'}</td><td>{variant||'—'}</td><td>{number(count)}</td>
         </tr>)}</tbody></table>
       </div>:<div className="empty">{t('noCalls')}</div>}
     </article>
    </aside>
     <article className="task-detail">
       {s||all&&!d.error?<>{all?<div className="recent-calls"><h3>{t('allSessions')}</h3><small>{t('recentCalls')}</small></div>:<><div className="panel-heading detail-heading"><div><h3 title={s.title}>{s.title||t('untitled')}</h3><small title={s.directory} className="directory">{s.directory}</small></div>{s.parent_id&&sessionLink(s.parent_id,'parent')}</div>
         <div className="task-controls">
           <label>{t('turn')}<select aria-label={t('turn')} value={selectedTurn} onChange={e=>{pick(s.id);filter(e.target.value)}}>
             <option value="">{t('allTurns')} · {number(sessionCalls)} {t(sessionCalls===1?'call':'calls')}</option>
             {rows.filter((x:any)=>x.kind==='user').map((x:any)=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}
           </select></label>
           <div className="task-meta"><span>{t('status')} <b>{value(s.time_busy>s.time_idle?'running':s.idle_outcome||'idle')}</b></span><span>{t('session')} <b>{s.id.slice(-8)}</b></span></div>
         </div></>}
         <div className="timeline" key={(s?.id||'')+selectedTurn}><div className="table-head"><span>{t('timeType')}</span><span>{t('modelEvents')}</span><span>{t('usage')}</span></div>
           {[...shown,...events].sort((a:any,b:any)=>b.at-a.at).map((x:any,i:number)=><div className="timeline-row" key={i}>
             <div className="timeline-time"><small>{time(x.at)}</small><span className={'kind kind-'+x.kind}>{value(x.kind)||x.kind||'—'}</span></div>
             <div className="timeline-main">
               {all&&<button className="session-title" onClick={()=>select(x.session)}>{titles.get(x.session)||t('untitled')} · {x.session.slice(-8)}</button>}
               <div>{x.kind==='route'?t('planned')+' · '+value(x.reason)+' · '+value(x.tier)+' → ':x.kind==='assistant'?t('actual')+' · ':''}{x.provider&&x.provider+'/'}{x.model||''} {x.variant||(x.kind==='assistant'?'· '+t('variantMissing'):'')}</div>
               {x.text&&x.kind!=='route'&&<small>{x.text}</small>}
               {x.kind==='assistant'&&<small className="usage-details">
                 {tokenLabels.map((key,j)=><span key={key}>{t(key)} {number(Number(x.tokens?.[j])||0)}</span>)}
                 <span>{t('cost')} {typeof x.cost==='number'?number(x.cost):x.cost??'—'}</span>
               </small>}
               {x.child&&sessionLink(x.child,'childTask')}
             </div>
             <div className="timeline-usage">{x.kind==='assistant'?<><b>{number((x.tokens||[]).reduce((a:number,n:any)=>a+(Number(n)||0),0))}</b><small>{value(x.status)||x.status||'—'}</small></>:<small>{value(x.status||x.agent)||x.status||x.agent||'—'}</small>}</div>
           </div>)}
           {!shown.length&&!events.length&&<div className="empty">{t(all?'noRecentCalls':'noTaskRecords')}</div>}
         </div>
       </>:<div className="empty">{t(d.error|| (search?'noMatches':'waiting'))}</div>}
     </article>
    </div>
   </section>:page===1?<div className="quota-page">
     <div className="page-title"><h2>{t('quota')}</h2>
       <div className="quota-switch" role="group" aria-label={t('view')}>
         {(['cards','list'] as const).map(view=><button key={view} aria-pressed={layout===view} onClick={()=>switchLayout(view)}>
           <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
             <path d={view==='cards'?'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z':'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'}/>
           </svg>{t(view)}
         </button>)}
       </div>
       <div className="quota-actions">
         {layout==='list'&&<button className="expand-all" disabled={!names.length} onClick={()=>expand(names,!anyOpen)}>{t(anyOpen?'collapseAll':'expandAll')}</button>}
         <button className="primary" onClick={()=>{notice(undefined);showSettings('accounts')}}>{t('accountSettings')}</button>
         <button onClick={()=>{notice(undefined);showSettings('routing')}}>{t('routeSettings')}</button>
       </div>
     </div>
     {layout==='cards'?<div className="quota-cards">
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </div>:<article className="quota-list">
       <div className="quota-line table-head"><span>{t('accountLabel')}</span><span>{t('available')}</span><span>{t('periodReset')}</span><span>{t('status')}</span><span>{t('lastCheck')}</span></div>
       {meters.length?meters.map(meterGroup):<div className="empty">{t('checking')}</div>}
     </article>}
     <small>{t('quotaNote')}</small>
     {settings&&<dialog ref={dialog} className="settings" aria-labelledby="settings-title" onClose={()=>showSettings(null)}>
       <div className="panel-heading"><h2 id="settings-title">{t(settings==='accounts'?'accountSettings':'routeSettings')}</h2>
         <button aria-label={t('close')} onClick={()=>dialog.current?.close()}>×</button>
       </div>
       {settings==='accounts'?<div><p className="help-text">{t('keyHelp')}</p>
         <div className="connection-results">
           {meters.map((m,i)=><div key={brands[i]}><b>{brands[i]}</b>
             <span className={m.error?'quotaEmpty':''}>{m.error?t(m.error):m.rows?.length?displayValue(lang,'ok'):t('checking')}</span>
             <small>{time(m.at)}</small>
           </div>)}
         </div>
         <form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>
           {['go','deepseek'].map((n,i)=>{
             const name=i?'DeepSeek':'Go',label=name+' '+t('apiKey')
             const saved=d.savedKeys?.[n]?t('storedLocally'):undefined
             return <div className="key-row" key={n}>
             <input name={n} type="password" autoComplete="off" placeholder={saved?label+' · '+saved:label} aria-label={label} aria-description={saved}/>
             <label><input type="checkbox" name={'remove'+n}/> {t('remove')} {name} {t('key')}</label>
           </div>})}
           <div className="form-actions"><span>{t('codexCliHelp')}</span><button className="primary" disabled={busy}>{t('save')}</button></div>
         </form>
       </div>:<div><div className="panel-heading"><div><h3>{t('routing')}</h3><small>{t('routeOrder')}</small></div><span className={'tag '+(d.installed?'good':'')}>{t(d.installed?'active':'inactive')}</span></div>
         <p className="help-text">{t('routingHelp')}</p>
         <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
           <label className="free-option"><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> {t('free')}</label>
           <div className="form-actions"><button disabled={busy||d.installed} className="primary">{t('enable')}</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>{t('restore')}</button></div>
         </form>
       </div>}
       {msg&&<p className="dialog-message" role="status">{t(msg)}</p>}
     </dialog>}
   </div>:<div className="records-page">
     <div className="page-title"><div><h2>{t('routingRecords')}</h2><small>{t('recordsHelp')}</small></div><span className="tag">{t(d.installed?'routingOn':'monitorOnly')}</span></div>
     <article className="records-card"><div className="table-head records-head"><span>{t('time')}</span><span>{t('session')}</span><span>{t('quotaSnapshot')}</span><span>{t('decisionModel')}</span></div>
       {!d.events?.length?<div className="empty">{t('noEvents')}</div>:[...d.events].reverse().map((x:any,i:number)=><div key={i} className="record-row">
         <span className="record-time">{time(x.at)}</span><span className="record-session">{x.session||'—'}</span>
         <span className="record-quota"><b>Go {x.go??'—'}%</b><small>Codex {x.codex??'—'}%</small></span>
         <span className="record-decision"><b>{(value(x.kind)||t('decision'))} · {(value(x.reason)||x.reason||'—')}</b><small>{(value(x.tier)||x.tier||'—')} → {x.model||t('noModel')}</small></span>
       </div>)}
     </article>
   </div>}
 </main>
}
const root=createRoot(document.getElementById('root')!)
api.language().then(languageOf,()=>languageOf(null)).then(initial=>root.render(<App initial={initial}/>))
