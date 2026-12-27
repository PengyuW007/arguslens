import {publishedPost,scopeLabel,windowLabel} from './reading-display.ts'
import {monitors} from '../shared/connections.ts'
import {assess,defaults,resetTimestamp} from '../renderer/alerts.ts'
import {originalLink} from '../shared/news.ts'
import type {Item,NewsState} from './intelligence/feed.ts'
import type {Account} from './quota/mock.ts'
import type {Usage} from './usage/data.ts'
import type {Snapshot} from '../shared/desktop.ts'
import {calendarIn,systemZone} from '../shared/calendar.ts'
import {decodeCalls,decodeSlots,slotMillis,type Bucket,type TaskSnapshot} from '../shared/task-sync.ts'
import type {bulletins} from '../main/monitor.ts'

export type Device=Snapshot & {received:number,payload:Snapshot['payload'] & ReturnType<typeof bulletins> & TaskSnapshot & {
 collected:number,failed:string[]
}}
const day=86400000
// Reuse the projection between clock ticks, but never across reporting
// zones or calendar dates. Cache each time slot once across all devices.
const cache = new WeakMap<Device[], {today:number, zone:string, validUntil:number, usage:Usage[], invalid:string[]}>()
function taskUsage(devices:Device[],names:string[],now:number,zone:string) {
 const date=calendarIn(zone)
 const today=Date.parse(date(now))
 const previous=cache.get(devices)
 if(previous?.today===today && previous.zone===zone && now<previous.validUntil)return previous
 let validUntil=Infinity
 const offsets=new Map<number,number>()
 function daysAgo(time:number){
   let offset=offsets.get(time)
   if(offset===undefined){
     offset=(today-Date.parse(date(time)))/day
     offsets.set(time,offset)
   }
   return offset
 }
 const usage:Usage[]=[]
 const invalid:string[]=[]
 devices.forEach(({device,payload},index)=>{
   if(!payload.tasks)return
   let rows:(Bucket & {recordId?:string})[]=payload.tasks.map(row=>({...row,recordId:undefined}))
   let slots=''
   if(payload.taskCallsV1!==undefined){
     try{
       const from=payload.taskCallsFrom??0
       const calls=decodeCalls(rows,payload.taskCallsV1,from)
       rows=from?[...calls,...rows.filter(row=>row.day<from)]:calls
       // Bad timing must not discard independently reconciled IDs and totals.
       if(payload.taskSlotsV1!==undefined)slots=decodeSlots(calls,payload.taskSlotsV1,payload.collected)
     }
     catch{invalid.push(names[index])}
   }
   const collected=Number.isSafeInteger(payload.collected)?payload.collected:now
   const snapshotDay=payload.day??Math.floor(collected/day)
   for(const [position,row] of rows.entries()){
     if(!Number.isSafeInteger(row.day)||row.day<0)continue
     const timed=row.day>0 && position<slots.length
     const start=row.day*day+(timed?slots.charCodeAt(position)*slotMillis:0)
     if(start>now){
       validUntil=Math.min(validUntil,start)
       continue
     }
     // A legacy or uncovered bucket may straddle midnight. Include it
     // only when the requested range contains every possible instant.
     const end=row.day ? start+(timed?slotMillis:day) : (snapshotDay-(slots?30:29))*day
     const last=Math.min(end-1,now,collected)
     if(last<start)continue
     usage.push({...row,device,deviceLabel:names[index],daysAgo:daysAgo(last),
       oldestDaysAgo:row.day?daysAgo(start):Infinity})
   }
 })
 const result={today,zone,validUntil,usage,invalid}
 cache.set(devices,result)
 return result
}

export function readings(devices:Device[],now:number,offline:boolean,includeUsage=true,zone=systemZone()){
 const accounts:Account[]=[]
 const states=new Set<NewsState>()
 const items=new Map<string,Item>()
 type Page='usage'|'quota'|'intelligence'
 const warnings:{page:Page,device:string,label:string,provider?:string,at?:number}[]=[]
 function warn(page:Page,device:string,label:string,at?:number,provider?:string){
   warnings.push({page,device,label,at,provider})
 }
 const names:string[]=[]
 const latest=new Map<string,{device:string,payload:Device['payload'],index:number,stale:boolean}>()
 for(const {platform,device:id,payload,received} of devices){
   const prefix=id.slice(0,8)
   const unique=devices.filter(d=>d.device.startsWith(prefix)).length===1
   const device=platform+' · '+(unique?prefix:id)
   names.push(device)
   const aged=now-received>180000||now-payload.collected>180000
   const stale=offline||aged
   if(aged)warn('usage',device,'Stale snapshot. Sync this desktop for newer task history.',received)
   if(!payload.tasks)warn('usage',device,'Task history unavailable')
   const state:NewsState=!Array.isArray(payload.updates)?'waiting':
     payload.newsState==='paused'||payload.newsState==='unconfigured'||payload.newsState==='waiting'||
     payload.newsState==='unavailable'?payload.newsState:payload.partial?'partial':'ready'
   states.add(state)
   if(state==='partial'||state==='unavailable')warn('intelligence',device,'Some news sources unavailable')
   for(const failed of new Set(payload.failed??[])){
     const meter=payload.meters.find(m=>m.id===failed&&m.at<=now&&m.rows.length)
     warn('quota',device,failed==='cursor'?
       'Cursor reading failed. Update ArgusLens on this desktop, refresh Cursor and sign in if prompted.':
       'This desktop could not read {provider}.',meter?.at,monitors.find(m=>m.id===failed)?.name??'Account')
   }
   for(const update of Array.isArray(payload.updates)?payload.updates:[]){
     if(!update||typeof update.source!=='string'||typeof update.title!=='string'||!update.title.trim()||
       !Number.isFinite(update.at)||update.at>now||!['model','product','plan'].includes(update.topic))continue
     const key=JSON.stringify([update.source,update.at,update.title])
     const prior=items.get(key)
     const url=originalLink(update.source,update.url)
     const cachedAt=update.cached&&Number.isFinite(update.checked)?update.checked:undefined
     if(prior&&!('official' in prior)&&(!prior.cachedAt&&(cachedAt||prior.url||!url)||
       prior.cachedAt&&cachedAt&&prior.cachedAt>=cachedAt))continue
     const topic=update.topic==='model'?'model':update.topic==='plan'?'plan':'product'
     const description=typeof update.description==='string'?update.description:undefined
     const post=publishedPost(key,update.title,update.source,update.at,topic)
     items.set(key,{...post,url,cachedAt,description,post:!description})
   }
   payload.meters.forEach((meter,index)=>{
     if(!meter.rows.length||monitors.find(m=>m.id===meter.id)?.metric==='connectionOnly')return
     if(meter.at>now){
       warn('quota',device,'Future reading withheld')
       return
     }
     const key=meter.id+':'+(meter.account??id)
     const prior=latest.get(key)
     if(!prior||prior.payload.meters[prior.index].at<meter.at)latest.set(key,{device,payload,index,stale})
   })
 }
 for(const [key,{payload,index,device,stale}] of latest){
   const meter=payload.meters[index]
   const monitor=monitors.find(m=>m.id===meter.id)
   if(!monitor)continue
   const name=meter.account?'•• '+meter.account.slice(0,6):'Device account'
   const provider=monitor.name
   const windows=meter.rows.map((row,i)=>{
     const label=windowLabel(!!row.currency,row.credit,monitor.metric,row.hours,row.period)
     const reset=resetTimestamp(row.reset)
     const fresh=!stale&&now-meter.at<60000&&!payload.failed?.includes(meter.id)
     // Bind only to the selected device, meter and row, before aggregation or sorting.
     const forecast=fresh&&!row.currency&&Number.isFinite(reset)?payload.forecasts?.find(f=>
       f.index===index&&f.row===i&&typeof f.source==='string'&&f.source.trim()&&
       Number.isSafeInteger(f.at)&&f.at>0&&f.at<=now&&Number.isSafeInteger(f.estimate)&&
       f.estimate>f.at&&f.estimate<reset):undefined
     const base={provider,accountId:key,poolId:meter.id,windowId:String(i),device,period:label,remaining:row.value,official:reset,title:provider+' '+name}
     const id=key+':'+i
     if(forecast&&forecast.estimate>now){
       items.set(id,{...base,id,topic:'forecast',estimate:forecast.estimate,by:forecast.by,
         source:forecast.source!,changes:[{at:forecast.at,note:'Announced early reset'}]})
     }
     const account=row.credit?{balance:row.value}:undefined
     const alert=fresh&&assess([{...meter,account,rows:[row]}],defaults,{},now).alerts.find(a=>a.kind!=='reset')
     if(alert){
       items.set(id+'-low',{...base,id:id+'-low',topic:'alert',source:device,currency:row.currency,
         changes:[{at:meter.at,note:row.value<=0?'Exhausted':'Below the warning threshold'}]})
     }
     return {label,windowId:String(i),period:row.period,hours:row.hours,
       forecast:forecast&&{source:forecast.source!,at:forecast.at,estimate:forecast.estimate,by:forecast.by},
       balance:row.currency?{currency:row.currency,spent:row.spent}:undefined,
       unknownReset:!Number.isFinite(reset),remaining:row.value,reset}
   })
   accounts.push({provider,accountId:key,poolId:meter.id,name,device,synced:meter.at,stale:stale||payload.failed?.includes(meter.id)||now-meter.at>=60000,
     scope:scopeLabel(monitor.metric,meter.id),windows})
 }
 const {usage,invalid}=includeUsage?taskUsage(devices,names,now,zone):{usage:[],invalid:[]}
 for(const name of invalid)warn('usage',name,'Invalid call details')
 const newsState:NewsState=states.has('partial')||states.has('ready')&&states.has('unavailable')?'partial':
   states.has('ready')?'ready':states.has('unavailable')?'unavailable':states.has('paused')?'paused':
   states.has('unconfigured')?'unconfigured':'waiting'
 return {names,accounts,usage,snapshot:{newsState,items:[...items.values()],now},warnings}
}
