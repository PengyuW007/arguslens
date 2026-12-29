// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount,durationValue} from '../../shared/count'
import {Money,Percent} from '../../shared/NumberDetail'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {monitors,type Monitor} from '../../shared/connections'
import type {Feed,Lens} from '../../shared/ipc'
import {stories,countdown,reminder,type Article,type Story} from '../../shared/announcements'
import type {Display} from '../display'
import {resetTimestamp} from '../alerts'
import {quotaForecasts,recoveredStories} from '../quota-forecasts'
import {quotaLevel} from '../quota-view'

type Item=Story
const names=(feed:Feed)=>monitors.filter(m=>feed.ids.includes(m.id)).map(m=>m.name).join(' · ')
const source=(f:Feed)=>(f.official?'':'@')+f.author
function channel(feed:Feed,ui:Display){
 if(feed.official)return 'RSS'
 const host=feed.mirror?'Bluesky':'X · '+new URL(feed.id).hostname
 return host+' · '+ui.t('newsMirror')+(feed.id.includes('with_replies')?' · '+ui.t('newsReplies'):'')
}
const key=(item:Item)=>item.url+'|'+item.date+(item.plan?'|'+(item.plan.at??'')+'|'+item.plan.cancelled:'')

export function NewsLabel({item,ui}:{item:Story,ui:Display}){
 return <span className="news-label" data-kind={item.kind}>{ui.t(item.plan&&item.plan.history.length>1?'correction':item.kind)}</span>
}

export function Schedule({item,ui,recovered=false}:{item:Story,ui:Display,recovered?:boolean}){
 const [now,tick]=useState(Date.now)
 const plan=item.plan,at=plan?.at
 useEffect(()=>{
  tick(Date.now())
  if(recovered||!at||at<=Date.now())return
  const id=setInterval(()=>{tick(Date.now());if(Date.now()>=at)clearInterval(id)},1000)
  return ()=>clearInterval(id)
 },[at,recovered])
 if(!plan)return null
 const {t}=ui
 if(plan.cancelled)return <small>{t(plan.reportedComplete?'resetReported':'resetStopped')}</small>
 if(!at)return <small>{t('resetUnknown')}</small>
 return <span className="news-schedule" data-recovered={recovered}>
  <b>{t(plan.by?'resetDeadline':'announcedReset')}</b>
  <time title={ui.fullTime(at)}>{ui.eventTime(at)}</time>
  {recovered?<b>{t('forecastRecovered')}</b>:at>now?<strong>{countdown(at,now)}</strong>:<small>{t('resetElapsed')}</small>}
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

export function useNews(api:Lens,accounts:string,meters:any[],ui:Display){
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
  for(const feed of feeds??[]){
   if(feed.paused||!feed.author||disabled.list.includes(feed.id)||disabled.list.includes('*'))continue
   for(const item of feed.items){
    const old=unique.get(item.url)
    if(!old||old.feed.failed&&!feed.failed||!!old.feed.failed===!!feed.failed&&item.date>old.date){
     const next={...item,feed}
     unique.set(item.url,next)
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
 const events=failed?[]:meters.flatMap(m=>{
  const account=monitors.find(a=>a.id===m.id)
  return account?.metric==='subscription'?quotaForecasts(m,account.name,items,now,ui.calendar):[]
 }).sort((a,b)=>a.at-b.at)
 const recovered=recoveredStories(events)
 const alerts=items.flatMap(item=>{
  const {feed}=item
  if(recovered.has(item)||failed||feed.failed||feed.paused||feed.at>now||now-feed.at>=3600000)return []
  const phase=reminder(item,now)
  if(phase==='off'||(item.kind==='featureNews'&&!following.list.includes(source(feed))))return []
  // The final reminder can be unread even when the original post has been read.
  return [{item,unread:phase==='due'?!seen.has('due:'+key(item)):unread(item)}]
 })
 function mark(items:Item[]){
  read.add(items.flatMap(i=>reminder(i,Date.now())==='due'?[key(i),'due:'+key(i)]:[key(i)]))
 }
 function open(item:Item){select(item.plan?.history[0].url??item.url);mark([item])}
 const reports=failed?[]:feeds?.filter(f=>!f.author&&!f.failed&&!disabled.list.includes('*')&&!disabled.list.includes(f.id))
 return {meters,events,recovered,feeds:feeds?.filter(f=>f.author),reports,items,disabled,following,mark,alerts,open,focus,unread,failed}
}
export type News=ReturnType<typeof useNews>

function SourceStatus({news,ui}:{news:News,ui:Display}){
 const {t}=ui
 const {feeds,disabled}=news
 if(disabled.list.includes('*'))return t('newsOff')
 if(news.failed||!feeds?.length)return null
 const enabled=feeds.filter(f=>!f.paused&&!disabled.list.includes(f.id))
 if(!enabled.length)return t('newsOff')
 const failed=enabled.filter(f=>f.failed).length
 if(!failed)return null
 if(failed===enabled.length)return <em>{t(news.items.length?'catalogCached':'newsStale')} ({compactCount(failed)}/{compactCount(enabled.length)})</em>
 const succeeded=enabled.length-failed
 return ui.lang==='zh'
  ?<>{t('readingSource')} · {ui.value('succeeded')} {compactCount(succeeded)} · <em>{ui.value('failed')} {compactCount(failed)}</em></>
  :<>Sources · {compactCount(succeeded)} succeeded · <em>{compactCount(failed)} failed</em></>
}

function AccountReading({monitor,meter,ui}:{monitor:Monitor,meter:any,ui:Display}){
 const {t,eventTime,fullTime}=ui
 const now=Date.now()
 const fresh=Number.isSafeInteger(meter?.at)&&meter.at<=now&&now-meter.at<60000
 return <div className="intel-account">
  <div className="panel-heading">
   <b>{monitor.name}</b><small title={fullTime(meter?.at)}>{t('lastCheck')} {eventTime(meter?.at)}</small>
  </div>
  {meter?.error?<em>{t('checkFailed')}</em>:monitor.metric==='connectionOnly'?<small>{t('connectionOnly')}</small>:
   !fresh||!meter.rows?.length?'—':meter.rows.map((row:any,index:number)=>{
    if(monitor.metric!=='subscription')return <div className="panel-heading" key={index}>
     <span>{t(monitor.metric)}{monitor.metric==='keyLimit'&&' · '+t('remaining')}</span>
     <b>{row.value===null?t('noKeyLimit'):<Money currency={row.currency} value={row.value}/>}</b>
    </div>
    const period=row.hours?durationValue(row.hours)+' '+t(row.hours===1?'hour':'hours'):t(row.period==='weekly'||row.period==='monthly'||['mcpQuota','premium_interactions','chat','completions'].includes(row.period)?row.period:'subscription')
    return <div className="intel-window" key={index}>
     <span>{period}</span>
     {row.value===null?<span>{t('unlimitedWindow')}</span>:!Number.isFinite(row.value)?<span>—</span>:<span className={'quota-value '+(quotaLevel(row.value)||'')}>
      <span className="progress-track"><span style={{width:row.value+'%'}}/></span>
      <b>{ui.lang==='zh'&&t('remaining')+' '}<Percent value={row.value}/>{ui.lang==='en'&&' '+t('remaining')}</b>
     </span>}
     <small>{row.reset?<time title={fullTime(resetTimestamp(row.reset))}>{t('reset')} {eventTime(resetTimestamp(row.reset))}</time>:null}</small>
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
 const {stamp,eventTime:brief,fullTime}=ui
 return <section className="intel">
  <div className="page-title">
   <div><h2>{t(manage?'newsSources':'intelligence')}</h2><small>{t('newsInfo')} <SourceStatus news={n} ui={ui}/></small></div>
   <button className="primary" onClick={()=>show(!manage)}>{t(manage?'intelligence':'newsSources')}</button>
  </div>
  {(error||n.failed)&&<div className="dashboard-error">{t('failed')}</div>}
  {manage&&<label><input type="checkbox" checked={paused} onChange={()=>n.disabled.toggle('*')}/> {t('newsPause')}</label>}
  {!n.feeds?.length?<article className="empty">{n.feeds?t('newsConnect'):n.failed?t('newsStale'):t('busy')}</article>:
   manage?<article>{n.feeds.map(f=>{
    const off=paused||n.disabled.list.includes(f.id)
    const state=off?'newsOff':f.failed?'newsStale':'connected'
    return <label className="intel-source" key={f.id}>
     <b>{names(f)}</b><span>{source(f)}<small>{channel(f,ui)}</small></span>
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
       <option value="">{t('newsAll')} ({compactCount(matches.length)})</option>
       {(['resetNews','releaseNews','featureNews'] as const).map(k=><option key={k} value={k}>{t(k)} ({compactCount(matches.filter(i=>i.kind===k).length)})</option>)}
      </select>
      <input type="search" placeholder={t('newsFilter')} value={query} onChange={e=>search(e.target.value)}/>
      <label><input type="checkbox" checked={only} onChange={()=>limit(!only)}/> {t('newsUnread')} ({compactCount(list.filter(n.unread).length)})</label>
      <button disabled={!list.length} onClick={()=>n.mark(list)}>{t('newsRead')}</button>
     </div>
     <div className="intel-list">{list.map(i=><button key={key(i)} ref={i===current?selected:null} aria-pressed={i===current} onClick={()=>open(i)}>
      <small className="news-meta">
       <NewsLabel item={i} ui={ui}/>{i.reply&&t('newsReply')}
       <span title={fullTime(i.date)}>{brief(i.date)} {n.unread(i)&&<span className="news-unread" role="img" aria-label={t('unreadItem')} title={t('unreadItem')}>●</span>}</span>
      </small>
      <b>{i.text}</b><small>{source(i.feed)} · {names(i.feed)}</small>
     </button>)}</div>
    </article>
    <article className="intel-detail" key={current?.url}>{!current||!feed?<div className="empty">{paused?t('newsOff'):t('newsEmpty')}</div>:<>
     <div className="page-title"><h2><NewsLabel item={current} ui={ui}/> {current.reply&&' · '+t('newsReply')}</h2>
      <button className="primary" onClick={async()=>{n.open(current);fail(await api.openBulletin(current.url).catch(()=>false)!==true)}}>{t('newsOriginal')} ↗</button></div>
     <div className="intel-byline">
      <b>{source(feed)}</b>
      <small title={t('lastCheck')+' · '+fullTime(feed.at)}>{channel(feed,ui)}</small>
      {feed.failed&&<em>{t('newsStale')} {feed.at?brief(feed.at):'—'}</em>}
      <small>{t('newsTime')} <time title={fullTime(current.date)}>{brief(current.date)}</time></small>
     </div>
     <p>{current.text}</p>
     {current.kind==='featureNews'&&<div className="page-title intel-follow"><small>{t('newsNotify')}</small><button className="primary" onClick={()=>n.following.toggle(source(feed))}>{t(n.following.list.includes(source(feed))?'newsFollowing':'newsFollow')}</button></div>}
     <Schedule item={current} ui={ui} recovered={n.recovered.has(current)}/>
     {current.plan?.at&&current.plan.at>Date.now()&&!feed.failed&&!n.recovered.has(current)&&<small>{t('resetLead')}</small>}
     {current.plan&&current.plan.history.length>1&&<div className="news-history">
      <h3>{t('resetHistory')}</h3>
      {current.plan.history.slice(0,-1).map(h=><button key={h.url} onClick={async()=>fail(await api.openBulletin(h.url).catch(()=>false)!==true)}>
       <small title={fullTime(h.date)}>{stamp(h.date)} ↗</small>{h.text}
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
        <NewsLabel item={item} ui={ui}/>{source(item.feed)}<span title={fullTime(item.date)}>{brief(item.date)}</span>
       </small>
       <span>{item.text}</span>
      </button>)}
     </div>}
    </>}</article>
   </div>}
 </section>
}
