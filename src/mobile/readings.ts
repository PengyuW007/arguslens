import {monitors} from '../shared/connections.ts'
import {assess,defaults,resetTimestamp} from '../renderer/alerts.ts'
import type {Item} from './intelligence/feed.ts'
import type {Account} from './quota/mock.ts'
import type {Usage} from './usage/data.ts'
import type {Snapshot} from '../shared/desktop.ts'
import type {bulletins,rollups} from '../main/monitor.ts'

export type Device=Snapshot & {received:number,payload:Snapshot['payload'] & ReturnType<typeof bulletins> & {
 collected:number,failed:string[],tasks:ReturnType<typeof rollups>
}}
const day=86400000
export function readings(devices:Device[],now:number,offline:boolean){
 const accounts:Account[]=[]
 const usage:Usage[]=[]
 const items=new Map<string,Item>()
 const warnings=new Set<string>()
 const names:string[]=[]
 const latest=new Map<string,{device:string,payload:Device['payload'],index:number,stale:boolean}>()
 for(const {platform,device:id,payload,received} of devices){
   const prefix=id.slice(0,8)
   const unique=devices.filter(d=>d.device.startsWith(prefix)).length===1
   const device=platform+' · '+(unique?prefix:id)
   names.push(device)
   const stale=offline||now-received>180000||now-payload.collected>180000
   if(stale)warnings.add(device+' · Stale snapshot')
   if(!payload.tasks)warnings.add(device+' · Task history unavailable')
   if(payload.partial||!payload.updates)warnings.add(device+' · Some news sources unavailable')
   for(const failed of payload.failed??[]){
     warnings.add(device+' · '+(monitors.find(m=>m.id===failed)?.name??'Account')+' reading failed')
   }
   for(const row of payload.tasks??[]){
     usage.push({...row,device,daysAgo:Math.floor(now/day)-row.day})
   }
   for(const update of payload.updates??[]){
     const key=JSON.stringify([update.source,update.at,update.title])
     if(!items.has(key))items.set(key,{id:key,title:update.title,provider:update.source,source:update.source!,
       topic:update.topic==='model'?'model':'product',description:'From '+update.source,
       changes:[{at:update.at,note:'Published'}]})
   }
   payload.meters.forEach((meter,index)=>{
     if(!meter.rows.length)return
     if(meter.at>now){
       warnings.add(device+' · Future reading withheld')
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
     const label=row.currency?(row.credit?'Credit balance':monitor.metric==='keyLimit'?'Key limit':'Balance'):
       row.hours?row.hours+' hours':row.period?.replaceAll('_',' ')??'Subscription'
     const reset=resetTimestamp(row.reset)
     const forecast=payload.forecasts?.find(f=>f.index===index&&f.row===i)
     const fresh=!stale&&now-meter.at<60000&&!payload.failed?.includes(meter.id)
     const base={provider,accountId:key,poolId:meter.id,windowId:String(i),device,period:label,remaining:row.value,official:reset,title:provider+' '+name}
     const id=key+':'+i
     if(fresh&&forecast&&forecast.estimate>now&&forecast.estimate<reset){
       items.set(id,{...base,id,topic:'forecast',estimate:forecast.estimate,by:forecast.by,
         source:forecast.source!,changes:[{at:forecast.at,note:'Announced early reset'}]})
     }
     const account=row.credit?{balance:row.value}:undefined
     const alert=fresh&&assess([{...meter,account,rows:[row]}],defaults,{},now).alerts.find(a=>a.kind!=='reset')
     if(alert){
       items.set(id+'-low',{...base,id:id+'-low',topic:'alert',source:device,currency:row.currency,
         changes:[{at:meter.at,note:row.value<=0?'Exhausted':'Below the warning threshold'}]})
     }
     return {label,windowId:String(i),balance:!!row.currency,unknownReset:!Number.isFinite(reset),remaining:row.value,reset,amount:row.currency?
       row.currency+' '+(row.value??row.spent)+(row.value==null?' spent · limit unavailable':' remaining'):undefined}
   })
   accounts.push({provider,accountId:key,poolId:meter.id,name,device,synced:meter.at,stale:stale||payload.failed?.includes(meter.id)||now-meter.at>=60000,
     scope:monitor.metric==='subscription'?
       ['go','codex','claude-code','minimax-coding-plan','minimax-cn-coding-plan'].includes(meter.id)?
         'Shared plan windows · Model list unavailable':'Subscription · Model scope unavailable':'Account funds',windows})
 }
 return {names,accounts,usage,snapshot:{items:[...items.values()],now},warnings:[...warnings]}
}
