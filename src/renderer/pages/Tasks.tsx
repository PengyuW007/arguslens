import React,{useState} from 'react'
import {displayValue,translate,type Language,type Message} from '../../shared/i18n'
import {idleStatus,revealAncestors,savedBranches,sessionList,sessionStatus,taskUsage,tokenLabels} from '../../shared/task'
import type {Display} from '../display'

const metricHelp=['callsHelp','inputHelp','outputHelp','reasoningHelp','cacheReadHelp','cacheWriteHelp'] as const
const revealSession=(button:HTMLButtonElement|null)=>button?.scrollIntoView({block:'nearest'})

const statusPaths={
 succeeded:'M5 10l3.3 3.3L15 6.7',
 failed:'M6.5 6.5l7 7m0-7l-7 7',
 interrupted:'M8 6.5v7m4-7v7',
 running:'M4 10h3l2-5 2 10 2-5h3',
 idle:'M7 10h6',
 unknown:'M7.6 7.6a2.4 2.4 0 1 1 3.6 2.1Q10 10.3 10 11.5M10 14v.1'
}
function SessionStatus({lang,state,outcome,compact=false}:{
 lang:Language,state:ReturnType<typeof sessionStatus>,outcome?:string|null,compact?:boolean
}){
 const label=displayValue(lang,state)
 const help=label+' · '+translate(lang,`${state}Help`)+(state==='unknown'?' · '+outcome:'')
 return <span className={'session-status '+state} title={help} role="img" aria-label={help}>
   <svg width={compact?12:16} height={compact?12:16} viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
     {!compact&&<circle cx="10" cy="10" r="8.5" fill="currentColor" fillOpacity=".13" strokeWidth="1.4"/>}
     {compact&&state==='succeeded'?<circle cx="10" cy="10" r="4.5" fill="currentColor"/>:
       <path d={statusPaths[state]} transform={compact?'translate(-4 -4) scale(1.4)':undefined} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>}
   </svg>{!compact&&label}
 </span>
}

type Selection={id:string,turn:string,search:string}

export function Tasks({d,ui,selection,onChange}:{
 d:any,ui:Display,selection:Selection,onChange:(next:Selection)=>void
}){
 const {lang,t,value,number,time}=ui
 const {id,turn,search}=selection
 const [collapsed,setCollapsed]=useState(()=>{
   try{return savedBranches(localStorage.getItem('collapsedSessions'))}catch{return new Set<string>()}
 })
 const [searchCollapsed,setSearchCollapsed]=useState(()=>new Set<string>())
 const folded=search?searchCollapsed:collapsed
 function rememberBranches(next:Set<string>){
   setCollapsed(next)
   try{localStorage.setItem('collapsedSessions',JSON.stringify([...next]))}catch{/* Keep changes in memory. */}
 }
 const updateBranches=search?setSearchCollapsed:rememberBranches
 function toggleBranch(target:string){
   const next=new Set(folded)
   if(next.has(target))next.delete(target)
   else next.add(target)
   updateBranches(next)
 }
 const all=!id&&!search
 const sessions=(d.sessions||[]).filter((s:any)=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const list=sessionList(sessions,folded)
 const s=all?undefined:sessions.find((x:any)=>x.id===id)||sessions[0]
 const selectedTurn=s?.id===id?turn:''
 const usage=taskUsage(d.rows,s?.id,selectedTurn)
 const {sessionRows:rows,sessionCalls}=usage
 const {calls,totals,distribution}=all&&d.overview?d.overview:usage
 const shown=all?d.rows.filter((x:any)=>x.kind==='assistant').sort((a:any,b:any)=>b.at-a.at).slice(0,200):usage.shown
 const titles=new Map<string,string>(sessions.map((x:any)=>[x.id,x.title]))
 const first=shown[0]?.at
 const nextUser=rows.find((x:any)=>x.kind==='user'&&x.at>first)?.at||Infinity
 const events=(d.events||[]).filter((x:any)=>s&&x.session===s.id.slice(-8)&&(!selectedTurn||x.at>=first&&x.at<nextUser)).map((x:any)=>({...x,kind:'route'}))
 function select(x:string,keepSearch=false){
   if(x&&collapsed.size){
     const next=revealAncestors(d.sessions,x,collapsed)
     if(next.size!==collapsed.size)rememberBranches(next)
   }
   onChange({id:x,turn:'',search:keepSearch?search:''})
 }
 function sessionLink(target:string,label:Message){
   const available=d.sessions.some((item:any)=>item.id===target)
   return <button className="small-button" disabled={!available} title={available?undefined:t('sessionUnavailable')} onClick={()=>select(target)}>{t(label)}</button>
 }
 return <section className="task-page">
    <div className="token-summary">{(['modelCalls',...tokenLabels] as const).map((key,i)=><article key={key}>
      <span>{t(key)}</span><b>{all&&!d.overview?'—':number(i===0?calls:totals[i-1])}</b><small>{t(all&&i===0?'allCallsHelp':metricHelp[i])}</small>
    </article>)}</div>
    <div className="task-layout">
    <aside className="task-sidebar">
     <article className="session-panel">
       <div className="panel-heading">
         <h3>{t('tasks')}</h3><span className="count">{number(sessions.length)}</span>
         <button className="expand-all" disabled={!list.hasBranches} onClick={()=>updateBranches(list.toggleAll())}>
           {t(list.anyOpen?'collapseAll':'expandAll')}
         </button>
       </div>
       <input className="search" placeholder={t('search')} aria-label={t('search')} value={search} onChange={e=>{onChange({id,search:e.target.value,turn:''});setSearchCollapsed(new Set())}}/>
       <button className="all-sessions" aria-pressed={all} onClick={()=>select('')}>
         {t('allSessions')}{all&&d.overview&&<span className="count">{number(d.overview.count)}</span>}
       </button>
       <div className="session-list">{list.rows.map(({session:x,depth,hasChildren})=>{
         const open=!folded.has(x.id),title=x.title||t('untitled')
         const action=t(open?'collapseChildren':'expandChildren')
         return <div key={x.id} className="session-row" style={{paddingLeft:Math.min(depth,6)*14}}>
           {hasChildren&&<button className="branch-toggle" aria-expanded={open} aria-label={action+' · '+title} title={action} onClick={()=>toggleBranch(x.id)}>
             <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
           </button>}
           <button ref={x===s?revealSession:null} className={'session-item '+(x===s?'selected':'')} aria-pressed={x===s} onClick={()=>select(x.id,true)}>
             <b title={title}>{x.parent_id&&!depth?'↳ ':''}{title}</b>
             <small><SessionStatus lang={lang} state={sessionStatus(x)} outcome={x.idle_outcome} compact/>{x.id.slice(-8)}</small>
           </button>
         </div>
       })}</div>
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
           <label>{t('turn')}<select aria-label={t('turn')} value={selectedTurn} onChange={e=>{onChange({id:s.id,search,turn:e.target.value})}}>
             <option value="">{t('allTurns')} · {number(sessionCalls)} {t(sessionCalls===1?'call':'calls')}</option>
             {rows.filter((x:any)=>x.kind==='user').map((x:any)=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}
           </select></label>
           <div className="task-meta"><SessionStatus lang={lang} state={sessionStatus(s)} outcome={s.idle_outcome}/><span>{t('session')} <b>{s.id.slice(-8)}</b></span></div>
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
             <div className="timeline-usage">
               {x.kind==='idle'?<SessionStatus lang={lang} state={idleStatus(x.status)} outcome={x.status}/>:
                x.kind==='assistant'?<><b>{number((x.tokens||[]).reduce((a:number,n:any)=>a+(Number(n)||0),0))}</b><small>{value(x.status)||'—'}</small></>:
                <small>{value(x.status||x.agent)||'—'}</small>}
             </div>
           </div>)}
           {!shown.length&&!events.length&&<div className="empty">{t(all?'noRecentCalls':'noTaskRecords')}</div>}
         </div>
       </>:<div className="empty">{t(d.error|| (search?'noMatches':'waiting'))}</div>}
     </article>
    </div>
   </section>
}
