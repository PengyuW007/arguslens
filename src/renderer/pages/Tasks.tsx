// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {hourSlot} from '../../shared/calendar'
import {UsageFilters,slotLabel,type Filters,type Drill} from './UsageFilters'
import {Percent} from '../../shared/NumberDetail'
import {ExportMenu} from './ExportMenu'
import {callRows} from '../usage-export'
import {Records} from './Records'
import {Tier} from './Tier'
import {compactCount,UsageNumber,useUsageNumbers} from './UsageNumber'
import React,{useState} from 'react'
import {routingNote,displayValue,translate,type Language,type Message} from '../../shared/i18n'
import {idleStatus,revealAncestors,savedBranches,sessionList,sessionStatus,summarizeCalls,taskUsage,timelineRows,tokenLabels,type TimelineEntry} from '../../shared/task'
import type {Display} from '../display'

const colors=['var(--chart-blue)','var(--chart-violet)','var(--chart-orange)','var(--chart-mint)','var(--chart-pink)']
const revealSession=(button:HTMLButtonElement|null)=>button?.scrollIntoView({block:'nearest'})

const statusPaths={
 succeeded:'M5 10l3.3 3.3L15 6.7',
 failed:'M6.5 6.5l7 7m0-7l-7 7',
 interrupted:'M8 6.5v7m4-7v7',
 running:'M4 10h3l2-5 2 10 2-5h3',
 idle:'M7 10h6',
 unknown:'M7.6 7.6a2.4 2.4 0 1 1 3.6 2.1Q10 10.3 10 11.5M10 14v.1',
 aborted:'M6 10h8',
 cancelled:'M6.5 13.5l7-7',
 stop:'M7.4 7.4h5.2v5.2H7.4z',
 tool:'M17.5 5.2a5.3 5.3 0 0 1-6.8 6.9L5.3 17.4a1.9 1.9 0 0 1-2.7-2.7l5.3-5.3a5.3 5.3 0 0 1 6.9-6.8l-3.6 3.6 2.6 2.6z'
}
function StatusIcon({state,help,compact=false,label}:{
 state:keyof typeof statusPaths,help:string,compact?:boolean,label?:string
}){
 return <span className={'session-status '+state} title={help} role="img" aria-label={help}>
   <svg width={compact?12:16} height={compact?12:16} viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
     {!compact&&state!=='tool'&&<circle cx="10" cy="10" r="8.5" fill="currentColor" fillOpacity=".13" strokeWidth="1.4"/>}
     {compact&&state==='succeeded'?<circle cx="10" cy="10" r="4.5" fill="currentColor"/>:
       <path d={statusPaths[state]} transform={compact?'translate(-4 -4) scale(1.4)':undefined} fill={state==='stop'?'currentColor':'none'}
         strokeWidth={state==='tool'?1.6:2} strokeLinecap="round" strokeLinejoin="round"/>}
   </svg>{label}
 </span>
}

function SessionStatus({lang,state,outcome,compact=false}:{
 lang:Language,state:ReturnType<typeof sessionStatus>,outcome?:string|null,compact?:boolean
}){
 const label=displayValue(lang,state)
 const help=label+' · '+translate(lang,`${state}Help`)+(state==='unknown'?' · '+outcome:'')
 return <StatusIcon state={state} help={help} compact={compact} label={compact?undefined:label}/>
}

const eventIcons=new Map<string,keyof typeof statusPaths>([
 ['aborted','aborted'],['cancelled','cancelled'],['canceled','cancelled'],
 ['stop','stop'],['stopped','stop'],['tool-calls','tool'],['tool-call','tool'],['tool_calls','tool'],
 ['completed','succeeded'],['succeeded','succeeded'],['success','succeeded'],
 ['running','running'],['failed','failed'],['error','failed'],['interrupted','interrupted']
])
function EventStatus({ui,status}:{ui:Display,status?:string}){
 if(!status)return <>—</>
 const icon=eventIcons.get(status),label=ui.value(status)
 return icon?<StatusIcon state={icon} help={label} label={label}/>:<span className="event-value" title={label}>{label}</span>
}

function EarlierIssues({ui,calls}:{ui:Display,calls:NonNullable<TimelineEntry['calls']>}){
 const counts=new Map<keyof typeof statusPaths,number>()
 const latest=eventIcons.get(calls[0].status||'')
 for(const call of calls){
   const icon=eventIcons.get(call.status||'')
   if(icon&&icon!==latest&&['failed','interrupted','aborted','cancelled'].includes(icon)){
     counts.set(icon,(counts.get(icon)||0)+1)
   }
 }
 if(!counts.size)return null
 return <div className="call-issues">{Array.from(counts,([state,count])=>
   <StatusIcon key={state} state={state} label={compactCount(count)}
     help={ui.value(state)+' · '+ui.number(count)+' '+ui.t(count===1?'call':'calls')}/>
 )}</div>
}

type Selection={id:string,turn:string,search:string}

function TimelineRow({row,ui,session,child,detail=false,openLog}:{
 openLog?:()=>void,
 row:TimelineEntry,ui:Display,session?:React.ReactNode,child?:React.ReactNode,detail?:boolean
}){
 const {lang,t,value,number}=ui
 const [open,setOpen]=useState(false)
 const calls=row.calls
 const range=calls&&ui.periodTime(calls.at(-1)!.at,row.at)+' · '+number(calls.length)+' '+t('calls')
 const call=row.kind==='assistant',planned=row.kind==='route'
 const tokens=call?tokenLabels.map((_,i)=>Number(row.tokens?.[i])||0):[]
 const cost=row.priceSource==='subscription'?<span title={t('subscription')}>{lang==='en'?'Plan':t('subscription')}</span>:
   typeof row.cost==='number'?<UsageNumber ui={ui} amount={row.cost} money estimated={row.priceSource==='catalogPrice'}/>:row.cost??'—'
 const description=!call&&(planned||row.text||child)
 const model=[row.provider,row.model].filter(Boolean).join('/')
 const provider=(call||row.provider)&&<small>{session?row.provider||'—':[call&&t('actual'),row.provider].filter(Boolean).join(' · ')}</small>
 const tier=call||row.variant?<Tier ui={ui} variant={row.variant}/>:'—'
 return <><tr className={detail?'call-detail':undefined}>
   <td className="timeline-time" title={range}>
     <time title={ui.fullTime(row.at)}>{ui.taskTime(row.at)}</time>
     <div className="event-meta">
       {calls?<button type="button" className="kind kind-assistant call-group" aria-expanded={open}
         aria-label={range} onClick={()=>setOpen(!open)}>
         <svg width="10" height="10" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
         {session&&calls.length>=100?'×'+compactCount(calls.length):compactCount(calls.length)+' '+t('calls')}
       </button>:<span className={'kind kind-'+row.kind}>{value(row.kind)||'—'}</span>}
       {row.agent&&<span className="event-agent" title={row.agent}>{row.agent}</span>}
     </div>
   </td>
   {session&&<td>{session}</td>}
   {description?<td colSpan={tokenLabels.length+4}>
     <div className="event-description">
       {planned&&<small>{t('planned')} · {value(row.reason)} · {value(row.tier)} →</small>}
       {row.provider&&row.provider+'/'}{row.model} {ui.value(row.variant)}
       {planned&&<small>{row.note&&routingNote(lang,row.note)+' · '}Go <Percent value={row.go}/> · Codex <Percent value={row.codex}/> <button className="small-button task-log" aria-haspopup="dialog" onClick={openLog}>{t('log')} ↗</button></small>}
       {!planned&&row.text&&<small>{row.text}</small>}{child}
     </div>
   </td>:<>
     <td className="timeline-main" title={model}>
       {!session&&provider}
       <span className="model-id">{row.model||(call?'—':'')}</span>
       {session&&<div className="model-meta">{provider}<div className="timeline-tier">{tier}</div></div>}
     </td>
     {!session&&<td className="timeline-tier">{tier}</td>}
     {call?<>{tokens.map((n,i)=><td className="numeric" key={tokenLabels[i]}>{i===4&&(row.missingWrite||row.tokens?.[i]==null)?'—':<UsageNumber ui={ui} amount={n}/>}</td>)}
       <td className="numeric timeline-usage"><UsageNumber ui={ui} amount={tokens.reduce((sum,n)=>sum+n,0)}/></td>
       <td className="numeric timeline-cost">{cost}</td>
     </>:<td colSpan={tokenLabels.length+2}/>}
   </>}
   <td className="timeline-status">{row.kind==='idle'
     ?<SessionStatus lang={lang} state={idleStatus(row.status)} outcome={row.status}/>
     :<EventStatus ui={ui} status={row.status}/>}
     {calls&&<EarlierIssues ui={ui} calls={calls}/>}
   </td>
 </tr>
 {open&&calls?.map((call,i)=><TimelineRow key={calls.length-i} row={call} ui={ui} session={session} detail/>)}
 </>
}

export function Tasks({d,ui,selection,onChange,filters,drill,parent,back}:{
 filters:Filters,drill?:Drill,parent:'trends'|'usageOverview',back:()=>void,
 d:any,ui:Display,selection:Selection,onChange:(next:Selection)=>void
}){
 const {lang,t,number}=ui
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
 const {provider,dates}=filters
 const {rows:filtered,providers,visible}=React.useMemo(()=>{
   const slot=drill?.slot===undefined?undefined:hourSlot(ui.clock.zone)
   const providers=new Set<string>()
   const visible=new Set<string>()
   const rows=d.rows.filter((row:TimelineEntry)=>{
     if(row.kind==='assistant'&&row.provider)providers.add(row.provider)
     if(slot&&slot(row.at)!==drill?.slot)return false
     if(row.kind!=='assistant')return true
     if(provider&&row.provider!==provider||drill?.model!==undefined&&(row.model||'')!==drill.model)return false
     visible.add(row.session)
     return true
   })
   return {rows,providers:[...providers],visible}
 },[d.rows,drill,provider,ui.clock.zone])
 const sessions=d.sessions.filter((s:any)=>(visible.has(s.id)||!provider&&!drill)&&
   (s.title+' '+s.directory+' '+s.id).toLowerCase().includes(search.toLowerCase()))
 const list=sessionList(sessions,folded)
 const s=all?undefined:sessions.find((x:any)=>x.id===id)||sessions[0]
 const selectedTurn=s?.id===id?turn:''
 const usage=taskUsage(filtered,s?.id,selectedTurn)
 const {sessionRows:rows,sessionCalls}=usage
 const {calls,totals,distribution}=all?summarizeCalls(filtered):usage
 const byId=new Map<string,{title:string,source?:string}>(sessions.map((x:any)=>[x.id,x]))
 const modelHeader=all?(lang==='en'?'Model':t('models'))+' / '+t('variant'):t('modelEvents')
 // Omit the localized token unit in compact labels.
 const shortLabel=(key:Message)=>t(key).replace(/ tokens?$|\u8bcd\u5143$/i,'')
 const tokenHeader=(key:typeof tokenLabels[number])=>all?shortLabel(key):t(key)
 const first=usage.shown[0]?.at
 const nextUser=rows.find((x:any)=>x.kind==='user'&&x.at>first)?.at||Infinity
 const events=(d.events||[]).filter((x:any)=>{
   if(!s||s.source||x.session!==s.id.slice(-8)||drill?.slot!==undefined||!Number.isFinite(x.at))return false
   const day=ui.calendar(x.at)
   return day>=dates.from&&day<=dates.to&&(!selectedTurn||x.at>=first&&x.at<nextUser)
 }).map((x:any)=>({...x,kind:'route'}))
 const scope=JSON.stringify([s?.id,selectedTurn,dates,provider,drill,ui.clock.zone])
 const [page,setPage]=useState({scope,limit:200})
 const limit=page.scope===scope?page.limit:200
 const shown=timelineRows(all?filtered:[...usage.shown,...events],all,limit+1)
 function select(x:string,keepSearch=false){
   if(x&&collapsed.size){
     const next=revealAncestors(d.sessions,x,collapsed)
     if(next.size!==collapsed.size)rememberBranches(next)
   }
   onChange({id:x,turn:'',search:keepSearch?search:''})
 }
 function sessionLink(target:string,label:Message){
   const available=sessions.some((item:any)=>item.id===target)
   return <button className="small-button" disabled={!available} title={available?undefined:t('sessionUnavailable')} onClick={()=>select(target)}>{t(label)}</button>
 }
 const {root,hint}=useUsageNumbers(ui,(s?.id||'')+selectedTurn)
 const inputVolume=totals[0]+totals[3]+totals[4]
 const hitRate=inputVolume?<Percent value={100*totals[3]/inputVolume} fixed/>:'—'
 const total=totals.reduce((sum,n)=>sum+n,0)
 const metrics=[
   ['modelCalls',calls,all?'allCallsHelp':'callsHelp'],
   ['totalTokens',total,'totalHelp'],
   ['cacheHitRate',hitRate,'cacheHitHelp'],
 ] as const
 const [full,maximize]=useState(false)
 let offset=0
 const stops=totals.map((n,i)=>{
   const start=offset
   offset+=total?100*n/total:0
   return colors[i]+' '+start+'% '+offset+'%'
 })
 const focus=drill?.slot!==undefined?slotLabel(ui,drill.slot):drill?.model
 React.useEffect(()=>{
   if(!full)return
   function escape(e:KeyboardEvent){if(e.key==='Escape'&&!document.querySelector(':popover-open,dialog[open]'))maximize(false)}
   document.addEventListener('keydown',escape)
   return ()=>document.removeEventListener('keydown',escape)
 },[full])
 const log=React.useRef<HTMLDialogElement>(null)
 const [logSession,showLog]=useState('')
 React.useEffect(()=>{if(logSession)log.current?.showModal()},[logSession])
 const cards=<div className="token-summary">{metrics.map(([key,value,help])=>
      <article key={key} className={key} title={t(key)+' · '+t(help)}>
        <span>{key==='totalTokens'?t(key):shortLabel(key)}</span>
        <b>{d.pending?'—':typeof value==='number'?<UsageNumber ui={ui} amount={value}/>:value}</b>
        <small>{t(help)}</small>
      </article>
    )}</div>
 return <section className="task-page" ref={root}>
    <output ref={hint} className="number-hint" hidden/>
    {logSession&&<dialog ref={log} className="routing-log" aria-label={t('routingRecords')} onClose={()=>showLog('')}>
      <Records d={d} ui={ui} initialQuery={logSession} close={()=>log.current?.close()}/>
    </dialog>}
    <div className="task-layout" data-full={full}>
    <aside className="task-sidebar">
     <article className="session-panel">
       <div className="panel-heading">
         <h3>{t('tasks')}</h3><span className="count">{compactCount(sessions.length)}</span>
         <button className="expand-all" disabled={!list.hasBranches} onClick={()=>updateBranches(list.toggleAll())}>
           {t(list.anyOpen?'collapseAll':'expandAll')}
         </button>
       </div>
       <input className="search" placeholder={t('search')} aria-label={t('search')} value={search} onChange={e=>{onChange({id,search:e.target.value,turn:''});setSearchCollapsed(new Set())}}/>
       <button className="all-sessions" aria-pressed={all} onClick={()=>select('')}>
         {t('allSessions')}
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
    </aside>
     <article className="task-detail">
       <div className="usage-toolbar">
         <div className="task-path">
           {drill&&<><button onClick={back}>‹ {t(parent)}</button><span>/</span></>}
           <h2 title={s?s.title+' · '+s.directory:undefined}>{s?s.title||t('untitled'):t('taskOverview')}</h2>
           {focus&&<span title={focus}>{focus}</span>}
         </div>
         <UsageFilters ui={ui} filters={filters} providers={providers}/>
       </div>
       {!full&&<>
         {cards}
         <div className="usage-split task-split">
           <article>
             <h3>{t('distribution')} <small>{compactCount(distribution.length)}</small></h3>
             <div className="rank-list" key={scope}>
               {distribution.map(({provider,model,variant,count,totalTokens},i)=>
                 <div className="rank-row" key={i} title={[provider,model,ui.value(variant),number(totalTokens)+' '+t('usageTokens')].filter(Boolean).join(' · ')}>
                   <span>{model||'—'} {variant&&'· '+ui.value(variant)}</span>
                   <i><i style={{width:100*count/calls+'%',background:colors[(i+3)%colors.length]}}/></i>
                   <b title={number(count)}>{compactCount(count)}</b>
                 </div>)}
               {!calls&&<small>{t('noCalls')}</small>}
             </div>
           </article>
           <article>
             <h3>{t('composition')}</h3>
             <div className="token-parts">
               <div style={{background:total?'conic-gradient('+stops.join(',')+')':'var(--border)'}}><b title={number(total)}>{compactCount(total)}</b></div>
               <div>{[3,0,1,2,4].map(i=><div key={i} title={number(totals[i])}>
                 <i style={{background:colors[i]}}/>{shortLabel(tokenLabels[i])}
                 <b className={tokenLabels[i]}><UsageNumber amount={totals[i]} ui={ui}/></b><span title=""><Percent value={total?100*totals[i]/total:null}/></span>
               </div>)}</div>
             </div>
           </article>
         </div>
       </>}
       <div className="detail-bar"><h3>{t('callDetails')}</h3>
         {s&&<small title={s.directory}>{s.directory}</small>}
         {s?.parent_id&&sessionLink(s.parent_id,'parent')}
         <ExportMenu ui={ui} detail dates={dates} disabled={!calls||!!d.error||!!d.historyErrors?.length}
           contents={()=>({
             headings:[t('callTimestamp'),t('session'),t('callSessionId'),t('routingAgent'),t('usageProvider'),t('callModel'),t('variant'),
               ...tokenLabels.map(key=>t(key)),t('totalTokens'),t('usageCost'),t('callPriceSource'),t('status')],
             rows:callRows(all?filtered:usage.shown,byId)
           })}/>
         <button className="maximize" aria-pressed={full} onClick={()=>maximize(!full)}>{t(full?'restoreTable':'maximizeTable')}
           <svg viewBox="0 0 16 16" width="14" height="14" stroke="currentColor" fill="none" aria-hidden="true"><path d={full?'M1 5h4V1m6 0v4h4M1 11h4v4m6 0v-4h4':'M1 5V1h4m6 0h4v4M1 11v4h4m6 0h4v-4'}/></svg>
         </button>
       </div>
       {s&&<div className="task-controls">
           <label>{t('turn')}<select aria-label={t('turn')} value={selectedTurn} onChange={e=>{onChange({id:s.id,search,turn:e.target.value})}}>
             <option value="" title={number(sessionCalls)}>{t('allTurns')} · {compactCount(sessionCalls)} {t(sessionCalls===1?'call':'calls')}</option>
             {rows.filter((x:any)=>x.kind==='user').map((x:any)=><option key={x.turn} value={x.turn}>{ui.turnTime(x.at)} {x.text}</option>)}
           </select></label>
           <div className="task-meta"><SessionStatus lang={lang} state={sessionStatus(s)} outcome={s.idle_outcome}/><span>{t('session')} <b>{s.id.slice(-8)}</b></span></div>
         </div>}
         <div className={all?'timeline with-sessions':'timeline'} key={scope}>
           {!shown.length?<div className="empty">{t(d.pending?'loading':search&&!s?'noMatches':all?'noUsage':'noTaskRecords')}</div>:
           <table aria-label={t('modelEvents')}>
             <thead><tr>
               <th>{t('timeType')}</th>{all&&<th>{t('session')}</th>}
               <th className="timeline-main">{modelHeader}</th>{!all&&<th className="timeline-tier">{t('variant')}</th>}
               {tokenLabels.map(key=><th className="numeric" key={key} title={t(key)} aria-label={t(key)}>{tokenHeader(key)}</th>)}
               <th className="numeric timeline-usage" title={t('totalTokens')} aria-label={t('totalTokens')}>{all&&lang==='en'?'Total':t('totalTokens')}</th>
               <th className="numeric timeline-cost" title={t('estimateHelp')} aria-label={t('cost')} aria-description={t('estimateHelp')}>USD <span aria-hidden="true">ⓘ</span></th>
               <th className="timeline-status">{t('status')}</th>
             </tr></thead>
             <tbody>{shown.slice(0,all?limit:undefined).map((x,i)=>{
               const item=byId.get(x.session)
               const title=item?.title||t('untitled')
               // Local history adds the source to titles. The adjacent agent already identifies it.
               const prefix=item?.source&&item.source===x.agent?item.source+' · ':''
               const caption=prefix&&title.startsWith(prefix)?title.slice(prefix.length):title
               const key=x.calls?JSON.stringify([x.session,x.calls.at(-1)!.at,x.provider,x.model,x.variant]):i
               return <TimelineRow key={key} row={x} ui={ui} openLog={()=>showLog(x.session.slice(-8))}
                 session={all&&<button className="session-title" title={title} onClick={()=>select(x.session)}>
                   <span>{caption||title}</span><small title={x.session}>{x.session.slice(-8)}</small>
                 </button>}
                 child={x.child&&sessionLink(x.child,'childTask')}/>
             })}</tbody>
           </table>}
           {all&&shown.length>limit&&<button className="more-calls" onClick={()=>setPage({scope,limit:limit+200})}>{t('moreCalls')}</button>}
         </div>
     </article>
    </div>
   </section>
}
