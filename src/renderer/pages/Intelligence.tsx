import React,{useEffect,useMemo,useState} from 'react'
import {monitors} from '../../shared/connections'
import type {Feed,Lens} from '../../shared/ipc'
import {stories,countdown,reminder,type Article,type Story} from '../announcements'
import type {Display} from '../display'

type Item=Story
const names=(feed:Feed)=>monitors.filter(m=>feed.ids.includes(m.id)).map(m=>m.name).join(' · ')
const source=(f:Feed)=>f.author?'@'+f.author:f.id.endsWith('/releases.atom')?new URL(f.id).pathname.split('/')[2]+' · GitHub':new URL(f.id).hostname
const channel=(f:Feed)=>f.author?'newsMirror':f.id.endsWith('/releases.atom')?'releaseNews':'incident'
const key=(item:Item)=>item.url+'|'+item.date+(item.plan?'|'+(item.plan.at??'')+'|'+item.plan.cancelled:'')

export function NewsLabel({item,ui}:{item:Story,ui:Display}){
 const stage=item.kind==='incident'?item.stage??'unknownStage':undefined
 return <span className="news-label" data-kind={item.kind} data-stage={stage}>
  {ui.t(item.kind)}{stage&&<span>{ui.t(stage)}</span>}
 </span>
}

export function Schedule({item,ui}:{item:Story,ui:Display}){
 const [now,tick]=useState(Date.now)
 const plan=item.plan,at=plan?.at
 useEffect(()=>{
  tick(Date.now())
  if(!at||at<=Date.now())return
  const id=setInterval(()=>{tick(Date.now());if(Date.now()>=at)clearInterval(id)},1000)
  return ()=>clearInterval(id)
 },[at])
 if(!plan)return null
 const {t}=ui
 if(plan.cancelled)return <small>{t(plan.reportedComplete?'resetReported':'resetStopped')}</small>
 if(!at)return <small>{t('resetUnknown')}</small>
 const local=new Date(at).toLocaleString(ui.lang==='zh'?'zh-CN':'en-US',{
  year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'})
 return <span className="news-schedule">
  <b>{t(plan.by?'resetDeadline':'announcedReset')} · {t('localReset')}</b>
  <span>{local}</span>
  {at>now?<strong>{countdown(at,now)}</strong>:<small>{t('resetElapsed')}</small>}
 </span>
}

function useList(name:string){
 const [list,set]=useState<string[]>(()=>{
  try{
   const data=JSON.parse(localStorage.getItem(name)||'[]')
   if(Array.isArray(data))return data.filter(x=>typeof x==='string')
  }catch{}
  return []
 })
 useEffect(()=>localStorage.setItem(name,JSON.stringify(list)),[list])
 function toggle(id:string){set(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
 return {list,toggle,add:(ids:string[])=>set(old=>Array.from(new Set([...ids,...old])).slice(0,3000))}
}

export function useNews(api:Lens,accounts:string){
 const [feeds,set]=useState<Feed[]>(),[failed,fail]=useState(false)
 const disabled=useList('disabledSources'),read=useList('readNews'),following=useList('followedSources')
 const [focus,select]=useState('')
 useEffect(()=>{
  if(!api.intelligence)return
  let active=true
  async function refresh(){
   const next=await api.intelligence(disabled.list).catch(()=>'failed' as const)
   if(!active)return
   fail(next==='failed')
   if(next!=='failed')set(next)
  }
  refresh()
  const timer=setInterval(refresh,30000)
  return ()=>{active=false;clearInterval(timer)}
 },[accounts,disabled.list])
 const items=useMemo(()=>{
  const unique=new Map<string,Article>()
  const originals=new Map<string,Article>()
  for(const feed of feeds??[]){
   if(disabled.list.includes(feed.id)||disabled.list.includes('*'))continue
   for(const item of feed.items){
    const identity=feed.author+'|'+item.date+'|'+item.text
    const original=originals.get(identity)
    if(feed.mirror&&original){
     if(original.feed.failed)unique.set(original.url,{...original,feed})
     continue
    }
    const old=unique.get(item.url)
    if(!old||old.feed.failed||item.date>old.date){
     const next={...item,feed}
     unique.set(item.url,next)
     if(feed.author)originals.set(identity,next)
    }
   }
  }
  return stories(Array.from(unique.values()))
 },[feeds,disabled.list])
 const seen=new Set(read.list)
 const unread=(item:Item)=>!seen.has(key(item))
 const now=Date.now()
 const alerts=items.filter(i=>{
  if(failed||i.feed.failed)return false
  const phase=reminder(i,now)
  if(phase==='off')return false
  if(phase==='due')return !seen.has('due:'+key(i))
  return unread(i)&&(following.list.includes(source(i.feed))||['resetNews','correction','incident'].includes(i.kind))
 })
 function mark(items:Item[]){
  read.add(items.flatMap(i=>reminder(i,Date.now())==='due'?[key(i),'due:'+key(i)]:[key(i)]))
 }
 function open(item:Item){select(item.plan?.history[0].url??item.url);mark([item])}
 return {feeds,items,disabled,following,mark,alerts,open,focus,unread,failed}
}
export type News=ReturnType<typeof useNews>

export function Intelligence({news:n,ui,meters,api}:{news:News,ui:Display,meters:any[],api:Lens}){
 const {t,time}=ui
 const [manage,show]=useState(false),[query,search]=useState(''),[kind,filter]=useState(''),[only,limit]=useState(false)
 const [account,choose]=useState(''),[error,fail]=useState(false)
 const paused=n.disabled.list.includes('*')
 const accounts=monitors.filter(m=>n.feeds?.some(f=>f.ids.includes(m.id)))
 const list=n.items.filter(i=>(!account||i.feed.ids.includes(account))&&(!only||n.unread(i))&&(!kind||kind===i.kind||kind==='resetNews'&&i.plan)&&
  (source(i.feed)+' '+(i.plan?.history.map(h=>h.text).join(' ')??i.text)).toLowerCase().includes(query.trim().toLowerCase()))
 const current=list.find(i=>i.url===n.focus||i.plan?.history[0].url===n.focus)??list[0]
 const feed=current?.feed
 const stamp=useMemo(()=>new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{dateStyle:'medium',timeStyle:'short'}).format,[ui.lang])
 const warning=n.feeds?.some(f=>f.failed&&!n.disabled.list.includes(f.id))
 return <section className="intel">
  <div className="page-title">
   <div><h2>{t(manage?'newsSources':'intelligence')}</h2><small>{t('newsInfo')} {paused?t('newsOff'):warning&&<em>{t('newsStale')}</em>}</small></div>
   <button className="primary" onClick={()=>show(!manage)}>{t(manage?'intelligence':'newsSources')}</button>
  </div>
  {(error||n.failed)&&<div className="dashboard-error">{t('failed')}</div>}
  {manage&&<label><input type="checkbox" checked={paused} onChange={()=>n.disabled.toggle('*')}/> {t('newsPause')}</label>}
  {!n.feeds?.length?<article className="empty">{n.feeds?t('newsConnect'):n.failed?t('newsStale'):t('busy')}</article>:
   manage?<article>{n.feeds.map(f=>{
    const off=paused||n.disabled.list.includes(f.id)
    const state=off?'newsOff':f.failed?'newsStale':'connected'
    return <label className="intel-source" key={f.id}>
     <b>{names(f)}</b><span>{source(f)}<small>{f.author?(f.mirror?'Bluesky':'X')+' · '+t('newsMirror'):t(channel(f))} {f.id.includes('with_replies')&&t('newsReplies')}</small></span>
     <span data-sync={state}>
      {t(state)}<small>{f.at?stamp(f.at):'—'}</small>
     </span>
     <input type="checkbox" disabled={paused} checked={!off} onChange={()=>n.disabled.toggle(f.id)}/>
    </label>
   })}</article>:
   <div className="intel-grid">
    <article>
     <div className="intel-tools">
      <select aria-label={t('allProviders')} value={account} onChange={e=>choose(e.target.value)}>
       <option value="">{t('allProviders')}</option>{accounts.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <select aria-label={t('newsAll')} value={kind} onChange={e=>filter(e.target.value)}>
       <option value="">{t('newsAll')}</option>
       {(['resetNews','incident','correction','releaseNews','priceNews','posts'] as const).map(k=><option key={k} value={k}>{t(k)}</option>)}
      </select>
      <input placeholder={t('newsFilter')} value={query} onChange={e=>search(e.target.value)}/>
      <label><input type="checkbox" checked={only} onChange={()=>limit(!only)}/> {t('newsUnread')}</label>
      <button onClick={()=>n.mark(list)}>{t('newsRead')} ({list.length})</button>
     </div>
     <div className="intel-list">{list.map(i=><button key={key(i)} aria-pressed={i===current} onClick={()=>{n.open(i);limit(false);fail(false)}}>
      <small className="news-meta">
       <NewsLabel item={i} ui={ui}/>{i.reply&&t('newsReply')}
       <span>{stamp(i.date)} {n.unread(i)&&<span className="news-unread" role="img" aria-label={t('unreadItem')} title={t('unreadItem')}>●</span>}</span>
      </small>
      <b>{i.text}</b><small>{source(i.feed)} · {names(i.feed)}</small>
     </button>)}</div>
    </article>
    <article className="intel-detail">{!current||!feed?<div className="empty">{paused?t('newsOff'):t('newsEmpty')}</div>:<>
     <div className="page-title"><h2><NewsLabel item={current} ui={ui}/> {current.reply&&' · '+t('newsReply')}</h2>
      <button className="primary" onClick={async()=>{n.open(current);fail(await api.openBulletin(current.url).catch(()=>false)!==true)}}>{t('newsOriginal')} ↗</button></div>
     <b>{source(feed)} · {t(channel(feed))}</b>
     {feed.failed&&<em>{t('newsStale')} · {stamp(feed.at)}</em>}
     <small>{t('newsTime')} · {stamp(current.date)} · {new Date(current.date).toISOString().slice(0,16).replace('T',' ')} UTC</small>
     <p>{current.text}</p>
     {current.kind==='incident'&&<small>{t('incidentNote')}</small>}
     <Schedule item={current} ui={ui}/>
     {current.plan?.at&&current.plan.at>Date.now()&&!feed.failed&&<small>{t('resetLead')}</small>}
     {current.plan&&current.plan.history.length>1&&<div className="news-history">
      <h3>{t('resetHistory')}</h3>
      {current.plan.history.slice(0,-1).map(h=><button key={h.url} onClick={async()=>fail(await api.openBulletin(h.url).catch(()=>false)!==true)}>
       <small>{stamp(h.date)} ↗</small>{h.text}
      </button>)}
     </div>}
     <small>{t('newsScope')}</small><b>{names(feed)}</b>
     <h3>{t('newsChecks')}</h3>
     {meters.filter(m=>feed.ids.includes(m.id)).map(m=><div key={m.id}>
      <small>{monitors.find(mon=>mon.id===m.id)?.name} · {t('lastCheck')} {time(m.at)}</small>
      {m.error||!m.at||Date.now()-m.at>=60000||m.at>Date.now()?'—':m.rows?.filter((r:any)=>r.period&&Number.isFinite(r.value)).map((r:any,j:number)=>
       <div className="page-title" key={j}><span>{r.hours?r.hours+' '+t('hours'):t(r.period==='weekly'||r.period==='monthly'||r.period==='mcpQuota'?r.period:'subscription')} · {t('remaining')} {r.value}%</span><span>{t('reset')} {time(r.reset)}</span></div>)}
     </div>)}
     <small>{t('newsSafe')}</small>
     <div className="page-title"><small>{t('newsNotify')}</small><button className="primary" onClick={()=>n.following.toggle(source(feed))}>{t(n.following.list.includes(source(feed))?'newsFollowing':'newsFollow')}</button></div>
    </>}</article>
   </div>}
 </section>
}
