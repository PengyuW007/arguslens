import {monitors} from './connections.ts'
import {sources} from './usage.ts'
import {calendarIn,calendarStart} from './calendar.ts'
import {slotMillis} from './task-sync.ts'

const periods=['hours','weekly','monthly','daily','subscription','premium_interactions','chat','completions','mcpQuota']
const numeric=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)
const count=(v:number)=>Number.isSafeInteger(v)&&v>=0
const digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:undefined
function readings(rows:any[]){
 return (Array.isArray(rows)?rows:[]).flatMap(r=>{
   const currency=['USD','CNY'].includes(r?.currency)?r.currency:undefined
   const period=periods.includes(r?.period)?r.period:undefined
   if(!currency&&!period)return []
   const value=currency&&typeof r.value==='string'&&/^-?\d+(\.\d+)?$/.test(r.value)?Number(r.value):r.value
   if(!numeric(value)&&!(currency&&value===null&&numeric(r.spent)))return []
   if(!currency&&(value<0||value>100))return []
   return [{currency,period,value,credit:r.credit===true,hours:numeric(r.hours)?r.hours:undefined,
     reset:count(r.reset)?r.reset:typeof r.reset==='string'&&/^\d{4}-\d\d-\d\dT/.test(r.reset)?Date.parse(r.reset):undefined,spent:numeric(r.spent)?r.spent:undefined}]
 })
}

const hour=3600000,dayMillis=24*hour
type Amount={provider:string,calls:number,tokens:number,usd:number}
type Slot=Amount & {at:number}
type CostWindow={through:number,groups:Slot[]}

export function costWindowStart(through:number){
 return Math.ceil(through/slotMillis)*slotMillis-26*hour
}

function validAmount(g:any){
 return sources.has(g?.provider)&&count(g.calls)&&count(g.tokens)&&numeric(g.usd)&&g.usd>=0
}

function costWindow(value:CostWindow|undefined,day:number):CostWindow|undefined{
 if(!value||!count(value.through)||Math.floor(value.through/dayMillis)!==day||!Array.isArray(value.groups))return
 const start=costWindowStart(value.through)
 const seen=new Set<string>()
 const groups:Slot[]=[]
 for(const g of value.groups){
   if(!validAmount(g)||!count(g.at)||g.at%slotMillis||g.at<start||g.at>value.through)return
   const key=g.at+':'+g.provider
   if(seen.has(key))return
   seen.add(key)
   const {at,provider,calls,tokens,usd}=g
   groups.push({at,provider,calls,tokens,usd})
 }
 return {through:value.through,groups}
}

// Filter before combining quarters. Keep the absolute UTC hour so a repeated
// wall-clock hour and the same hour on adjacent dates remain distinct.
function hours(groups:Slot[],start:number,now:number){
 const result=new Map<string,Slot>()
 for(const g of groups){
   if(g.at<start||g.at>now)continue
   const at=g.at-g.at%hour
   const key=at+':'+g.provider
   const row=result.get(key)??{at,provider:g.provider,calls:0,tokens:0,usd:0}
   row.calls+=g.calls
   row.tokens+=g.tokens
   row.usd+=g.usd
   result.set(key,row)
 }
 return [...result.values()]
}

// Rebuild both outgoing and incoming snapshots field by field.
export function project(meters:any[],groups:any[],day:number,costs?:CostWindow){
 const usageSlotsV1=costWindow(costs,day)
 const usage=usageSlotsV1 ? hours(usageSlotsV1.groups,day*dayMillis,usageSlotsV1.through)
   .map(({at,...g})=>({...g,hour:(at-day*dayMillis)/hour})) :
   groups.flatMap(g=>validAmount(g)&&count(g.hour)&&g.hour<24?
     [{hour:g.hour,provider:g.provider,calls:g.calls,tokens:g.tokens,usd:g.usd}]:[])
 return {day,usage,...(usageSlotsV1&&{usageSlotsV1}),meters:meters.flatMap(m=>{
   const monitor=monitors.find(x=>x.id===m?.id)
   if(!monitor||m.error||!count(m.at)||!m.at||!Array.isArray(m.rows))return []
   // Connection checks cannot establish a balance, even in an older snapshot.
   const rows=monitor.metric==='connectionOnly'?[]:readings(m.rows)
   if(!rows.length&&monitor.metric!=='connectionOnly')return []
   return [{id:monitor.id,at:m.at,account:digest(m.account),rows}]
 })}
}
export type Snapshot={device:string,platform:string,payload:ReturnType<typeof project>&{tasks?:import('./task-sync.ts').TaskSnapshot['tasks']}}
export type DesktopState={reviewRequired?:boolean,syncMode?:'mac'|'windows'|'read-only',configured:boolean,email?:string,initial?:string,enabled:boolean,device:string,devices:Snapshot[],last?:number,message?:string,confirmationSent?:boolean}
export type Command={sync?:boolean,action:'status'|'login'|'signup'|'github'|'google'|'cancel'|'start'|'stop'|'refresh'|'logout',email?:string,password?:string}

export function summary(devices:Snapshot[],now:number,zone?:string){
 const calendar=calendarIn(zone)
 const start=calendarStart(new Date(calendar(now)),calendar)
 const gaps=new Map<string,{from:number,to:number}>()
 function missing(from:number,to:number){
   if(from<to)gaps.set(from+':'+to,{from,to})
 }
 let stale=false
 const meters=new Map<string,Snapshot['payload']['meters'][number]&{source:string}>()
 const usage=new Map<string,{provider:string,calls:number,tokens:number,usd:number}>()
 const seen=new Set<string>()
 for(const {device,platform,payload} of devices){
   for(const m of payload.meters){
     if(m.at>now+60000)continue
     const key=m.id+':'+(m.account??device)
     if((meters.get(key)?.at??0)<m.at)meters.set(key,{...m,source:platform+' · '+device.slice(0,6)})
   }
   const window=payload.usageSlotsV1
   if(payload.tasks===null&&!window&&!payload.usage.length)missing(start,now)
   const from=window?costWindowStart(window.through):payload.day*dayMillis
   missing(start,Math.min(from,now))
   if(window ? window.through<now-180000 : from+dayMillis<=now)stale=true
   const rows=window ? hours(window.groups,start,now) : payload.usage.flatMap(g=>{
     const at=from+g.hour*hour
     if(at<start&&at+hour>start)missing(start,Math.min(now,at+hour))
     return at>=start&&at<=now?[{...g,at}]:[]
   })
   for(const g of rows){
     const key=JSON.stringify([g.at,g.provider,g.calls,g.tokens])
     if(seen.has(key))continue
     seen.add(key)
     const total=usage.get(g.provider)??{provider:g.provider,calls:0,tokens:0,usd:0}
     total.calls+=g.calls
     total.tokens+=g.tokens
     total.usd+=g.usd
     usage.set(g.provider,total)
   }
 }
 return {meters:[...meters.values()],usage:[...usage.values()],start,gaps:[...gaps.values()],stale}
}
