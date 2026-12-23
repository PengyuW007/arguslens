import React from 'react'
import type {Message} from '../../shared/i18n'
import {sessionTree,taskUsage,tokenLabels} from '../../shared/task'
import type {Display} from '../display'

const metricHelp=['callsHelp','inputHelp','outputHelp','reasoningHelp','cacheReadHelp','cacheWriteHelp'] as const
const revealSession=(button:HTMLButtonElement|null)=>button?.scrollIntoView({block:'nearest'})

type Selection={id:string,turn:string,search:string}

export function Tasks({d,ui,selection,onChange}:{
 d:any,ui:Display,selection:Selection,onChange:(next:Selection)=>void
}){
 const {t,value,number,time}=ui
 const {id,turn,search}=selection
 const all=!id&&!search
 const sessions=(d.sessions||[]).filter((s:any)=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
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
 function select(x:string){onChange({id:x,turn:'',search:''})}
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
       <div className="panel-heading"><h3>{t('tasks')}</h3><span className="count">{number(sessions.length)}</span></div>
       <button className="all-sessions" aria-pressed={all} onClick={()=>select('')}>{t('allSessions')}{all&&d.overview&&<b>{number(d.overview.count)}</b>}</button>
       <input className="search" placeholder={t('search')} aria-label={t('search')} value={search} onChange={e=>{onChange({id,search:e.target.value,turn:''})}}/>
       <div className="session-list">{sessionTree(sessions).map(({session:x,depth})=><button key={x.id} ref={x===s?revealSession:null} style={{paddingLeft:7+Math.min(depth,6)*14}} className={'session-item '+(x===s?'selected':'')} aria-pressed={x===s} onClick={()=>{onChange({id:x.id,search,turn:''})}}>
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
           <label>{t('turn')}<select aria-label={t('turn')} value={selectedTurn} onChange={e=>{onChange({id:s.id,search,turn:e.target.value})}}>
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
   </section>
}
