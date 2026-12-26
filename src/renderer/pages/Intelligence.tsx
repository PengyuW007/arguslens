// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useMemo,useRef,useState} from 'react'
import {monitors,type Monitor} from '../../shared/connections'
import type {Feed,Lens} from '../../shared/ipc'
import {stories,countdown,reminder,type Article,type Story} from '../announcements'
import type {Display} from '../display'
import {quotaLevel} from '../quota-view'

type Item=Story
const names=(feed:Feed)=>monitors.filter(m=>feed.ids.includes(m.id)).map(m=>m.name).join(' · ')
const source=(f:Feed)=>(f.official?'':'@')+f.author
const key=(item:Item)=>item.url+'|'+item.date+(item.plan?'|'+(item.plan.at??'')+'|'+item.plan.cancelled:'')

export function NewsLabel({item,ui}:{item:Story,ui:Display}){
 return <span className="news-label" data-kind={item.kind}>{ui.t(item.kind)}</span>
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
 const [snapshot,set]=useState<{accounts:string,feeds:Feed[]}>(),[failed,fail]=useState(false)
 const feeds=snapshot?.accounts===accounts?snapshot.feeds:undefined
 const disabled=useList('disabledSources'),read=useList('readNews'),following=useList('followedSources')
 const [focus,select]=useState('')
 useEffect(()=>{
  if(!api.intelligence)return
  let active=true
  async function refresh(){
   const next=await api.intelligence(disabled.list).catch(()=>'failed' as const)
   if(!active)return
   fail(next==='failed')
   if(next!=='failed')set({accounts,feeds:next})
  }
  refresh()
  const timer=setInterval(refresh,30000)
  return ()=>{active=false;clearInterval(timer)}
 },[accounts,disabled.list])
 const items=useMemo(()=>{
  const unique=new Map<string,Article>()
  const originals=new Map<string,Article>()
  for(const feed of feeds??[]){
   if(!feed.author||disabled.list.includes(feed.id)||disabled.list.includes('*'))continue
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
  return stories(Array.from(unique.values())).flatMap<Story>(item=>{
   if(item.plan||item.kind==='resetNews'||item.kind==='correction'&&/reset|quota|usage limits?|\u989d\u5ea6|\u91cd\u7f6e/i.test(item.text))
    return [{...item,kind:'resetNews'}]
   return item.kind==='releaseNews'||item.kind==='featureNews'?[item]:[]
  })
 },[feeds,disabled.list])
 const seen=new Set(read.list)
 const unread=(item:Item)=>!seen.has(key(item))
 const now=Date.now()
 const alerts=items.filter(i=>{
  if(failed||i.feed.failed)return false
  const phase=reminder(i,now)
  if(phase==='off')return false
  if(phase==='due')return !seen.has('due:'+key(i))
  return unread(i)&&(following.list.includes(source(i.feed))||i.kind!=='featureNews')
 })
 function mark(items:Item[]){
  read.add(items.flatMap(i=>reminder(i,Date.now())==='due'?[key(i),'due:'+key(i)]:[key(i)]))
 }
 function open(item:Item){select(item.plan?.history[0].url??item.url);mark([item])}
 const reports=failed?[]:feeds?.filter(f=>!f.author&&!f.failed&&!disabled.list.includes('*')&&!disabled.list.includes(f.id))
 return {feeds:feeds?.filter(f=>f.author),reports,items,disabled,following,mark,alerts,open,focus,unread,failed}
}
export type News=ReturnType<typeof useNews>

function AccountReading({monitor,meter,ui}:{monitor:Monitor,meter:any,ui:Display}){
 const {t,time}=ui
 const now=Date.now()
 const fresh=Number.isSafeInteger(meter?.at)&&meter.at<=now&&now-meter.at<60000
 return <div className="intel-account">
  <div className="panel-heading">
   <b>{monitor.name}</b><small>{t('lastCheck')} {time(meter?.at)}</small>
  </div>
  {meter?.error?<em>{t('checkFailed')}</em>:monitor.metric==='connectionOnly'?<small>{t('connectionOnly')}</small>:
   !fresh||!meter.rows?.length?'—':meter.rows.map((row:any,index:number)=>{
    if(monitor.metric!=='subscription')return <div className="panel-heading" key={index}>
     <span>{t(monitor.metric)}{monitor.metric==='keyLimit'&&' · '+t('remaining')}</span>
     <b>{row.value===null?t('noKeyLimit'):row.currency+' '+row.value}</b>
    </div>
    const period=row.hours?row.hours+' '+t(row.hours===1?'hour':'hours'):t(row.period==='weekly'||row.period==='monthly'||['mcpQuota','premium_interactions','chat','completions'].includes(row.period)?row.period:'subscription')
    return <div className="intel-window" key={index}>
     <span>{period}</span>
     {row.value===null?<span>{t('unlimitedWindow')}</span>:!Number.isFinite(row.value)?<span>—</span>:<span className={'quota-value '+(quotaLevel(row.value)||'')}>
      <span className="progress-track"><span style={{width:row.value+'%'}}/></span>
      <b>{ui.lang==='zh'?t('remaining')+' '+row.value+'%':row.value+'% '+t('remaining')}</b>
     </span>}
     <small>{row.reset?t('reset')+' '+time(row.reset):null}</small>
    </div>
   })}
 </div>
}

export function Intelligence({news:n,ui,meters,api}:{news:News,ui:Display,meters:any[],api:Lens}){
 const {t}=ui
 const [manage,show]=useState(false),[query,search]=useState(''),[kind,filter]=useState(''),[only,limit]=useState(false)
 const [account,choose]=useState(''),[error,fail]=useState(false)
 const paused=n.disabled.list.includes('*')
 const accounts=monitors.filter(m=>n.feeds?.some(f=>f.ids.includes(m.id)))
 const term=query.trim().toLowerCase()
 const matches=n.items.filter(i=>(!account||i.feed.ids.includes(account))&&(!only||n.unread(i))&&
  (!term||(source(i.feed)+' '+(i.plan?.history.map(h=>h.text).join(' ')??i.text)).toLowerCase().includes(term)))
 const list=matches.filter(i=>!kind||kind===i.kind)
 const current=list.find(i=>i.url===n.focus||i.plan?.history[0].url===n.focus)??list[0]
 const feed=current?.feed
 const related=list.filter(i=>i!==current&&i.feed.ids.some(id=>feed.ids.includes(id))).slice(0,3)
 const selected=useRef<HTMLButtonElement>(null)
 useEffect(()=>{selected.current?.scrollIntoView({block:'nearest'})},[current?.url,manage,only,kind,account,term])
 function open(item:Item){n.open(item);limit(false);fail(false)}
 const stamp=useMemo(()=>new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{dateStyle:'medium',timeStyle:'short'}).format,[ui.lang])
 const brief=useMemo(()=>new Intl.DateTimeFormat(ui.lang==='zh'?'zh-CN':'en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format,[ui.lang])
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
     <b>{names(f)}</b><span>{source(f)}<small>{f.official?'RSS':(f.mirror?'Bluesky':'X')+' · '+t('newsMirror')} {f.id.includes('with_replies')&&t('newsReplies')}</small></span>
     <span data-sync={state}>
      {t(state)}<small>{f.at?stamp(f.at):'—'}</small>
     </span>
     <input type="checkbox" disabled={paused} checked={!off} onChange={()=>n.disabled.toggle(f.id)}/>
    </label>
   })}</article>:
   <div className="intel-grid">
    <article>
     <div className="intel-tools">
      <select aria-label={t('accountLabel')} title={accounts.find(m=>m.id===account)?.name} value={account} onChange={e=>choose(e.target.value)}>
       <option value="">{t('accountLabel')} · {t('allProviders')}</option>{accounts.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <select aria-label={t('newsAll')} value={kind} onChange={e=>filter(e.target.value)}>
       <option value="">{t('newsAll')} ({matches.length})</option>
       {(['resetNews','releaseNews','featureNews'] as const).map(k=><option key={k} value={k}>{t(k)} ({matches.filter(i=>i.kind===k).length})</option>)}
      </select>
      <input type="search" placeholder={t('newsFilter')} value={query} onChange={e=>search(e.target.value)}/>
      <label><input type="checkbox" checked={only} onChange={()=>limit(!only)}/> {t('newsUnread')} ({list.filter(n.unread).length})</label>
      <button disabled={!list.length} onClick={()=>n.mark(list)}>{t('newsRead')}</button>
     </div>
     <div className="intel-list">{list.map(i=><button key={key(i)} ref={i===current?selected:null} aria-pressed={i===current} onClick={()=>open(i)}>
      <small className="news-meta">
       <NewsLabel item={i} ui={ui}/>{i.reply&&t('newsReply')}
       <span title={stamp(i.date)}>{brief(i.date)} {n.unread(i)&&<span className="news-unread" role="img" aria-label={t('unreadItem')} title={t('unreadItem')}>●</span>}</span>
      </small>
      <b>{i.text}</b><small>{source(i.feed)} · {names(i.feed)}</small>
     </button>)}</div>
    </article>
    <article className="intel-detail" key={current?.url}>{!current||!feed?<div className="empty">{paused?t('newsOff'):t('newsEmpty')}</div>:<>
     <div className="page-title"><h2><NewsLabel item={current} ui={ui}/> {current.reply&&' · '+t('newsReply')}</h2>
      <button className="primary" onClick={async()=>{n.open(current);fail(await api.openBulletin(current.url).catch(()=>false)!==true)}}>{t('newsOriginal')} ↗</button></div>
     <div className="intel-byline">
      <b>{source(feed)}</b><small>{feed.official?'RSS':(feed.mirror?'Bluesky':'X')+' · '+t('newsMirror')}</small>
      <small>{feed.failed?<em>{t('newsStale')}</em>:t('lastCheck')} {feed.at?stamp(feed.at):'—'}</small>
     </div>
     <small>{t('newsTime')} · {stamp(current.date)} · {new Date(current.date).toISOString().slice(0,16).replace('T',' ')} UTC</small>
     <p>{current.text}</p>
     {current.kind==='featureNews'&&<div className="page-title intel-follow"><small>{t('newsNotify')}</small><button className="primary" onClick={()=>n.following.toggle(source(feed))}>{t(n.following.list.includes(source(feed))?'newsFollowing':'newsFollow')}</button></div>}
     <Schedule item={current} ui={ui}/>
     {current.plan?.at&&current.plan.at>Date.now()&&!feed.failed&&<small>{t('resetLead')}</small>}
     {current.plan&&current.plan.history.length>1&&<div className="news-history">
      <h3>{t('resetHistory')}</h3>
      {current.plan.history.slice(0,-1).map(h=><button key={h.url} onClick={async()=>fail(await api.openBulletin(h.url).catch(()=>false)!==true)}>
       <small>{stamp(h.date)} ↗</small>{h.text}
      </button>)}
     </div>}
     <h3>{t('newsScope')} · {t('quotaSnapshot')}</h3>
     {accounts.filter(m=>feed.ids.includes(m.id)).map(m=>
      <AccountReading key={m.id} monitor={m} meter={meters.find(x=>x.id===m.id)} ui={ui}/>)}
     <small>{t('newsSafe')}</small>
     {related.length>0&&<div className="intel-related">
      <h3>{t('newsScope')} · {t('posts')}</h3>
      {related.map(item=><button key={key(item)} onClick={()=>open(item)}>
       <small className="news-meta">
        <NewsLabel item={item} ui={ui}/>{source(item.feed)}<span>{brief(item.date)}</span>
       </small>
       <span>{item.text}</span>
      </button>)}
     </div>}
    </>}</article>
   </div>}
 </section>
}
