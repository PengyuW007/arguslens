// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {additionalReset,type Story} from '../shared/announcements.ts'
import {resetTimestamp} from './alerts.ts'
import {matchesProduct,resetExpired,resetSchedule,resetTargets} from './early-resets.ts'

type Window={period?:string,hours?:number,value:number|null,reset?:unknown}
type Meter={id:string,at:number,error?:unknown,rows?:Window[]}
export type Forecast={
 id:string,name:string,row:Window,story:Story,at:number,original:number,by:boolean,target:string,
 state:'active'|'waiting'|'reported'|'recovered',key:string
}

const hour=3600000

export function quotaForecasts(meter:Meter,name:string,items:Story[],now:number,day:(at:number)=>string){
 const {id,at:observed}=meter
 const result:Forecast[]=[]
 const earlyCycles=new Set<Forecast>()
 if(meter.error||!Number.isSafeInteger(observed)||observed>now||now-observed>=60000)return result
 const windows=(meter.rows||[]).filter(row=>Number.isFinite(row.value)&&resetTimestamp(row.reset)>observed)
 for(const story of items){
  const {plan,feed}=story
  if(!plan||!feed.author||story.date>now||!feed.ids.includes(id))continue
  if(plan.history.some(({feed:f})=>f.failed||f.paused||!f.ids.includes(id)||
     !Number.isFinite(f.at)||f.at>now||now-f.at>=hour))continue
  const text=plan.history.map(post=>post.text).join(' ')
  if(!matchesProduct(id,feed.author,text)||/\b(?:code reviews?|(?:pro|plus|enterprise|business|free|team) (?:plans?|tiers?|users?|accounts?|only)|(?:for|only) (?:pro|plus|enterprise|business|free|team))\b/i.test(text))continue
  const {timed,due}=resetSchedule(story)
  if(!timed?.at||timed.cancelled||resetExpired(due,now,day))continue
  const {at,by}=timed
  for(const row of resetTargets(timed,windows)){
   const original=resetTimestamp(row.reset)
   if(original<=now||at>=original)continue
   const length=row.hours??(row.period==='weekly'?168:0)
   const start=original-length*hour
   // A deadline allows delivery after publication but before the stated time.
   const observedCycle=length>0&&start<=observed
   const early=observedCycle&&by&&start>story.date&&start<due&&day(start)===day(due)
   const newCycle=observedCycle&&start>=due
   const full=row.value===100&&observed>=story.date
   if(full&&observed<due&&!early)continue
   const state=newCycle||(full&&!early)?'recovered':plan.reportedComplete?'reported':now>=at?'waiting':'active'
   // Limit recovery labels to the actual transition. Never roll an old
   // announcement forward indefinitely onto subsequent windows.
   if((early||state==='recovered')&&now-due>=hour)continue
   const key=[story.url,story.date,at,by,at-now<=1800000?'due':'early'].join('|')
   const target=JSON.stringify([id,story.url,story.date,at,row.period,row.hours,original])
   const event:Forecast={id,name,row,story,at,original,by,state,key,target}
   if(early)earlyCycles.add(event)
   result.push(event)
  }
 }
 const events=result.sort((a,b)=>a.at-b.at).filter((event,index,all)=>{
  const same=all.filter(other=>other.row===event.row&&other.state==='active')
  if(event.state==='active'&&same.length>1){
   // Two unlinked estimates for one window are ambiguous. An explicitly
   // additional round is independent, including after a linked correction.
   const ordinary=same.filter(e=>!additionalReset(e.story.plan!.history[0].text))
   if(new Set(ordinary.map(e=>[e.at,e.by].join('/'))).size>1)return false
  }
  return !all.slice(0,index).some(e=>e.row===event.row&&e.at===event.at&&e.by===event.by&&e.state===event.state)
 })
 // Resolve conflicting estimates first. One cycle cannot confirm two rounds.
 const confirmed=new Set<Window>()
 for(const event of events){
  if(earlyCycles.has(event)&&!confirmed.has(event.row))event.state='recovered'
  if(event.state==='recovered')confirmed.add(event.row)
 }
 return events
}

// Keep the public countdown while any matching window is still pending.
export function recoveredStories(events:Forecast[]){
 const recovered=new Set(events.filter(e=>e.state==='recovered').map(e=>e.story))
 for(const event of events)if(event.state!=='recovered')recovered.delete(event.story)
 return recovered
}

export function nextForecast(events:Forecast[]){
 return events.find(e=>e.state==='active')??events.at(-1)
}

// A display-only scenario for the limiting window. Very early samples are
// too sensitive to rounding to extrapolate over the whole period.
export function quotaPace(row:Window,observed:number){
 const end=resetTimestamp(row.reset)
 const hours=row.period==='weekly'?168:row.period==='hours'?row.hours:undefined
 const left=row.value
 if(!hours||!Number.isFinite(hours)||hours<=0||!Number.isFinite(end)||end<=observed||
    left===null||!Number.isFinite(left)||left<=0||left>=100)return
 const duration=hours*3600000
 const elapsed=observed-(end-duration)
 if(elapsed<duration/10)return
 const rate=(100-left)/elapsed
 const remaining=left-rate*(end-observed)
 return remaining<0?{exhausted:observed+left/rate}:{remaining}
}
