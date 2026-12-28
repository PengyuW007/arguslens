// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {costWindowStart} from '../shared/desktop.ts'
import {slotMillis} from '../shared/task-sync.ts'
import {calendarIn,calendarStart} from '../shared/calendar.ts'
import type {LocalSession} from './local-history.ts'
import {openHistory,historyError} from './opencode-history.ts'
import type {ProviderModels} from '../shared/connections.ts'
import {sources,combine,totals,type HistoryStatus,type Activity,type Analysis,type Interval,type Trend,type Estimate,type ModelUsage,type Call} from '../shared/usage.ts'

function boundaries(interval:Interval,now:number,zone?:string){
  const dayInZone=calendarIn(zone)
  const today=new Date(dayInZone(now))
  const monday=today.getUTCDate()-(today.getUTCDay()+6)%7
  return Array.from({length:8},(_,i)=>{
    const offset=i-7
    // Do calendar arithmetic on plain dates, then find the first instant
    // of each period, including zones where midnight repeats or is skipped.
    const date=new Date(today)
    if(interval==='monthly')date.setUTCMonth(today.getUTCMonth()+offset,1)
    else date.setUTCDate(interval==='weekly'?monday+7*offset:today.getUTCDate()+offset)
    return calendarStart(date,dayInZone)
  })
}

function estimate(provider:string,model:string,cost:unknown,counts:number[],catalog:ProviderModels):Estimate{
  const source=sources.get(provider)!
  if(source.plan)return {source:'subscription',usd:null}
  const unknown={source:'unpriced',usd:null} as const
  if(cost!=null){
    if(typeof cost!=='number'||!Number.isFinite(cost)||cost<0)return unknown
    return {source:'recorded',usd:cost}
  }
  return catalogEstimate(provider,model,counts,catalog)
}

export function taskPrice(provider:string,model:string,cost:unknown,counts:number[],catalog:ProviderModels):Estimate{
  if(sources.get(provider)?.plan)return {source:'subscription',usd:null}
  if(typeof cost==='number'&&Number.isFinite(cost)&&cost>=0)return {source:'recorded',usd:cost}
  // The timeline can show an API equivalent even when the billing account is unknown.
  return catalogEstimate(provider,model,counts,catalog)
}

function catalogEstimate(provider:string,model:string,counts:number[],catalog:ProviderModels):Estimate{
  const unknown={source:'unpriced',usd:null} as const
  if(!provider||!model||counts.length!==5||!counts.every(validCount))return unknown
  const prices=catalog[provider]?.models?.[model]?.cost
  if(!prices)return unknown
  const rates=[prices.input,prices.output,prices.output,prices.cache_read,prices.cache_write]
  let usd=0
  for(const [i,count] of counts.entries()){
    if(!count)continue
    const rate=rates[i]
    if(rate==null||!Number.isFinite(rate)||rate<0)return unknown
    usd+=count*rate/1e6
  }
  return counts.some(Boolean)&&Number.isFinite(usd)?{source:'catalogPrice',usd}:unknown
}

function validCount(value:number){
  return Number.isSafeInteger(value)&&value>=0
}

// Bound the preview in memory without sorting full message bodies in SQLite.
function preview(recent:Call[],call:Call){
  if(recent.length===20&&call.at<=recent[19].at)return
  let index=recent.length
  while(index>0&&recent[index-1].at<call.at)index--
  recent.splice(index,0,call)
  if(recent.length>20)recent.pop()
}

export function usageTrend(file:string,interval:Interval,catalog:ProviderModels,now=Date.now(),local:LocalSession[]=[],zone?:string):Trend{
  const starts=boundaries(interval,now,zone)
  return aggregate(file,interval,catalog,now,local,starts)
}

// Keep enough quarters for the longest recent civil days in every viewer zone.
// The projection also rebuilds today's UTC hours for earlier desktop releases.
export function syncUsage(file:string,catalog:ProviderModels,now:number,local:LocalSession[]){
  const first=costWindowStart(now)
  const starts=Array.from({length:Math.floor((now-first)/slotMillis)+1},(_,i)=>first+i*slotMillis)
  const {buckets,error}=aggregate(file,'daily',catalog,now,local,starts)
  if(error)return
  const groups=buckets.flatMap(({start,groups})=>groups.filter(g=>sources.has(g.provider))
    .map(({provider,calls,tokens,usd})=>({at:start,provider,calls,tokens,usd})))
  return {through:now,groups}
}

function aggregate(file:string,interval:Interval,catalog:ProviderModels,now:number,local:LocalSession[],starts:number[]):Trend{
  const periods=starts.map(()=>new Map<string,{models:Map<string,ModelUsage>,recent:Call[]}>())
  function add(at:number,provider:string,model:string,counts:number[],cost?:unknown){
    if(!provider||at<starts[0]||at>now)return
    const tokens=counts.filter(validCount).reduce((sum,n)=>sum+n,0)
    const price:Estimate=sources.has(provider)?estimate(provider,model,cost,counts,catalog):
      {source:'unpriced',usd:null}
    const period=periods[starts.findLastIndex(start=>at>=start)]
    if(!period.has(provider))period.set(provider,{models:new Map(),recent:[]})
    const group=period.get(provider)!
    preview(group.recent,{at,model,tokens,...price})
    if(!group.models.has(model))group.models.set(model,{model,...totals()})
    const item=group.models.get(model)!
    item.calls++
    item.tokens+=tokens
    item[price.source]++
    item.usd+=price.usd??0
  }
  const error=scan(file,starts[0],now,local,false,add)
  const buckets=periods.map((period,i)=>({
    start:starts[i],
    groups:Array.from(period,([provider,group])=>{
      const models=[...group.models.values()].sort((a,b)=>b.calls-a.calls)
      return {provider,models,recent:group.recent,...combine(models)}
    }).sort((a,b)=>b.calls-a.calls)
  }))
  return {interval,at:now,buckets,error}
}

function scan(file:string,start:number,now:number,local:LocalSession[],projects:boolean,
  add:(at:number,provider:string,model:string,counts:number[],cost?:unknown,project?:string,elapsed?:number)=>void){
  let error:HistoryStatus['error']
  try{
    const db=openHistory(file)
    if(db){
      try{
        const calls=db.prepare(`SELECT m.time_created AS at,m.data${projects?",s.directory":""} FROM session_message m
          JOIN session_v2 s ON s.id=m.session_id
          WHERE m.type='assistant' AND m.time_created BETWEEN ? AND ?`)
        for(const row of calls.iterate(start,now)){
          const at=Number(row.at)
          if(!Number.isSafeInteger(at))continue
          let data
          try{data=JSON.parse(String(row.data))}catch{error='invalidHistory';continue}
          const provider=data?.model?.providerID
          if(typeof provider!=='string'||(!projects&&!sources.has(provider)))continue
          const model=typeof data.model.id==='string'?data.model.id:''
          const t=data.tokens??{}
          const counts=[t.input,t.output,t.reasoning??0,t.cache?.read??0,t.cache?.write??0]
          const {created,completed}=data.time??{}
          const elapsed=Number.isSafeInteger(created)&&created>0&&Number.isSafeInteger(completed)&&
            completed>=created&&completed<=now?completed-created:undefined
          add(at,provider,model,counts,data.cost,typeof row.directory==='string'?row.directory:'',elapsed)
        }
      }finally{db.close()}
    }
  }catch(cause){error=historyError(cause)}
  for(const {session,rows} of local){
    for(const row of rows){
      if(row.kind==='assistant')add(row.at,row.provider,row.model,row.tokens,undefined,session?.directory)
    }
  }
  return error
}

// Only the local analysis view needs directories. Collapse the comparison
// period to one total per provider before sending it to the renderer.
export function usageAnalysis(file:string,interval:number,catalog:ProviderModels,at=Date.now(),local:LocalSession[]=[],zone?:string):Analysis{
  const date=calendarIn(zone)
  const days=Array.from({length:interval},(_,i)=>date(at,i-interval+1))
  const start=calendarStart(new Date(date(at,1-interval*2)),date)
  const groups=new Map<string,Activity>()
  const activity=new Map<string,number[]>()
  const hourly=new Map<string,Activity & {hour:number}>()
  const hour=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',hourCycle:'h23'})
  const weekdays=new Map(days.map(day=>[day,(new Date(day).getUTCDay()+6)%7]))
  const error=scan(file,start,at,local,true,(time,provider,model,counts,cost,project='',elapsed)=>{
    if(!provider||!Number.isSafeInteger(time)||time<start||time>at)return
    const label=date(time)
    const day=label<days[0]?'':label
    if(day){
      if(!activity.has(provider))activity.set(provider,Array(168).fill(0))
      const slot=weekdays.get(day)!*24+Number(hour.format(time))
      activity.get(provider)![slot]++
    }
    const key=JSON.stringify([day,provider,day&&project,day&&model])
    let row=groups.get(key)
    if(!row){
      row={day,provider,project:day&&project,model:day&&model,...totals(),elapsed:0,timed:0,inputVolume:0,cacheRead:0}
      groups.set(key,row)
    }
    const price=sources.has(provider)?estimate(provider,model,cost,counts,catalog):taskPrice(provider,model,cost,counts,catalog)
    const targets=[row]
    if(day&&interval===1){
      const h=Number(hour.format(time)),key=JSON.stringify([provider,h])
      let bucket=hourly.get(key)
      if(!bucket){
        bucket={day,provider,project:'',model:'',hour:h,...totals(),elapsed:0,timed:0,inputVolume:0,cacheRead:0}
        hourly.set(key,bucket)
      }
      targets.push(bucket)
    }
    for(const row of targets){
      row.calls++
      const [input,,,read,write]=counts
      row.inputVolume+=[input,read,write].filter(validCount).reduce((sum,n)=>sum+n,0)
      if(validCount(read))row.cacheRead+=read
      row.tokens+=counts.filter(validCount).reduce((sum,n)=>sum+n,0)
      row[price.source]++
      row.usd+=price.usd??0
      if(elapsed!==undefined){
        row.timed++
        row.elapsed+=elapsed
      }
    }
  })
  return {interval,at,days,error,rows:[...groups.values()],hourly:[...hourly.values()],activity:Array.from(activity,([provider,hours])=>({provider,hours}))}
}
