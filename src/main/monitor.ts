import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {summarizeCalls} from '../shared/task.ts'
import {sources} from '../shared/usage.ts'
import type {ProviderModels} from '../shared/connections.ts'
import type {Feed} from '../shared/ipc.ts'
import type {LocalSession} from './local-history.ts'
import {usageFields} from './data.ts'
import {stories} from '../renderer/announcements.ts'
import {earlyResets} from '../renderer/early-resets.ts'
import type {Snapshot} from '../shared/desktop.ts'

const day=86400000
const tiers=new Set(['none','minimal','low','medium','high','xhigh','max','auto','default','standard','extended','extra-high'])

// Stream the full assistant history independently of the 200-session detail view.
export function rollups(file:string,local:LocalSession[],catalog:ProviderModels,now:number){
 const today=Math.floor(now/day)
 const buckets=new Map<string,{day:number,provider:string,model:string,tier:string,calls:number,
   input:number,output:number,reasoning:number,reads:number,writes:number}>()
 function add(row:any){
   if(row.kind!=='assistant'||!Number.isSafeInteger(row.at)||row.at<=0||row.at>now)return
   const provider=typeof row.provider==='string'&&/^[\w.-]+$/.test(row.provider)&&
     (sources.has(row.provider)||Object.hasOwn(catalog,row.provider))?row.provider:'Unknown'
   const models=catalog[provider]?.models
   const model=models&&typeof row.model==='string'&&Object.hasOwn(models,row.model)&&/^[\w.-]+(?:\/[\w.-]+)?$/.test(row.model)?row.model:'Unknown'
   const tier=tiers.has(row.variant)?row.variant:'Unknown'
   const date=Math.max(today-30,Math.floor(row.at/day))
   const id=JSON.stringify([date,provider,model,tier])
   const group=buckets.get(id)??{day:date,provider,model,tier,calls:0,input:0,output:0,reasoning:0,reads:0,writes:0}
   const {calls,totals}=summarizeCalls([row])
   if(totals.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid usage')
   group.calls+=calls
   group.input+=totals[0]
   group.output+=totals[1]
   group.reasoning+=totals[2]
   group.reads+=totals[3]
   group.writes+=totals[4]
   buckets.set(id,group)
 }
 try{
   if(!existsSync(file)&&!local.length)return null
   for(const session of local)for(const row of session.rows)add(row)
   if(existsSync(file)){
     const db=new DatabaseSync(file,{readOnly:true})
     try{
       for(const row of db.prepare("select m.time_created,m.data from session_message m join session_v2 s on s.id=m.session_id where m.type='assistant'").iterate()){
         add({kind:'assistant',at:row.time_created,...usageFields(JSON.parse(String(row.data)))})
       }
     }finally{db.close()}
   }
   const result=[...buckets.values()]
   return Buffer.byteLength(JSON.stringify(result))<=280000?result:null
 }catch{return null}
}

export function bulletins(feeds:Feed[],meters:Snapshot['payload']['meters'],now:number){
 const active=feeds.filter(f=>f.author&&!f.failed&&f.at<=now&&now-f.at<3600000)
 const posts=active.flatMap(feed=>feed.items.map(item=>({...item,feed})))
 const items=stories([...new Map(posts.map(p=>[p.url,p])).values()])
 const updates=items.flatMap(item=>{
   if(item.plan||!['releaseNews','featureNews'].includes(item.kind)||item.date>now)return []
   const title=item.text.replace(/https?:\/\/\S+/gi,'').trim().slice(0,220).toWellFormed()
   return title?[{title,source:item.feed.author,at:item.date,topic:item.kind==='releaseNews'?'model':'product'}]:[]
 }).sort((a,b)=>b.at-a.at).slice(0,40)
 const forecasts=meters.flatMap((meter,index)=>{
   const matches=earlyResets(meter.id,meter.rows,items,now)
   return [...matches].map(([row,plan])=>({index,row:meter.rows.indexOf(row as typeof meter.rows[number]),
     estimate:plan.at,by:plan.by,source:plan.story.feed.author,at:plan.story.date}))
 })
 return {updates,forecasts,partial:!active.length||feeds.some(f=>f.failed)}
}
