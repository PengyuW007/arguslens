import {monitors} from './connections.ts'
import {sources} from './usage.ts'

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

// Rebuild both outgoing and incoming snapshots field by field.
export function project(meters:any[],groups:any[],day:number){
 return {day,meters:meters.flatMap(m=>{
   const monitor=monitors.find(x=>x.id===m?.id)
   if(!monitor||m.error||!count(m.at)||!m.at||!Array.isArray(m.rows))return []
   // Connection checks cannot establish a balance, even in an older snapshot.
   const rows=monitor.metric==='connectionOnly'?[]:readings(m.rows)
   if(!rows.length&&monitor.metric!=='connectionOnly')return []
   return [{id:monitor.id,at:m.at,account:digest(m.account),rows}]
 }),usage:groups.flatMap(g=>sources.has(g?.provider)&&count(g.hour)&&g.hour<24&&count(g.calls)&&count(g.tokens)&&numeric(g.usd)&&g.usd>=0?
   [{hour:g.hour,provider:g.provider,calls:g.calls,tokens:g.tokens,usd:g.usd}]:[])}
}
export type Snapshot={device:string,platform:string,payload:ReturnType<typeof project>}
export type DesktopState={reviewRequired?:boolean,syncMode?:'mac'|'windows'|'read-only',configured:boolean,email?:string,enabled:boolean,device:string,devices:Snapshot[],last?:number,message?:string,confirmationSent?:boolean}
export type Command={action:'status'|'login'|'signup'|'github'|'google'|'cancel'|'start'|'stop'|'refresh'|'logout',email?:string,password?:string}

export function summary(devices:Snapshot[],now:number){
 const meters=new Map<string,Snapshot['payload']['meters'][number]&{source:string}>()
 const usage=new Map<string,{provider:string,calls:number,tokens:number,usd:number}>()
 const seen=new Set<string>()
 for(const {device,platform,payload} of devices){
   for(const m of payload.meters){
     if(m.at>now+60000)continue
     const key=m.id+':'+(m.account??device)
     if((meters.get(key)?.at??0)<m.at)meters.set(key,{...m,source:platform+' · '+device.slice(0,6)})
   }
   if(payload.day!==Math.floor(now/86400000))continue
   for(const g of payload.usage){
     const key=JSON.stringify([g.hour,g.provider,g.calls,g.tokens])
     if(seen.has(key))continue
     seen.add(key)
     const total=usage.get(g.provider)??{provider:g.provider,calls:0,tokens:0,usd:0}
     total.calls+=g.calls
     total.tokens+=g.tokens
     total.usd+=g.usd
     usage.set(g.provider,total)
   }
 }
 return {meters:[...meters.values()],usage:[...usage.values()]}
}
