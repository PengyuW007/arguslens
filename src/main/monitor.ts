import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {summarizeCalls} from '../shared/task.ts'
import {sources} from '../shared/usage.ts'
import type {ProviderModels} from '../shared/connections.ts'
import type {Feed} from '../shared/ipc.ts'
import {createHash} from 'node:crypto'
import {appendCall,archiveSlot,slotMillis,maxCallBytes,type Bucket,type TaskSnapshot} from '../shared/task-sync.ts'
import {nativeCallId,type LocalSession} from './local-history.ts'
import {usageFields} from './data.ts'
import {originalLink} from '../shared/news.ts'
import {planChange} from './intelligence.ts'
import {stories} from '../renderer/announcements.ts'
import {earlyResets} from '../renderer/early-resets.ts'
import type {Snapshot} from '../shared/desktop.ts'

const day=86400000
const tiers=new Set(['none','minimal','low','medium','high','xhigh','max','auto','default','standard','extended','extra-high'])

// Stream the full assistant history independently of the 200-session detail view.
export function rollups(file:string,local:LocalSession[],catalog:ProviderModels,now:number,owner:string):TaskSnapshot{
 const today=Math.floor(now/day)
 const buckets=new Map<string,number>()
 const tasks:Bucket[]=[]
 // Keep complete UTC days. If the stream fills up, preserve the newest
 // days and leave the older aggregates available to single-device readers.
 const streams=new Map<number,{bytes:number[],slots:number[]}>()
 let size=0
 let from=0
 const seen=new Set<string>()
 const occurrences=new Map<string,number>()
 let complete=!!owner
 function add(row:any,session:string,native?:string){
   if(row.kind!=='assistant'||!Number.isSafeInteger(row.at)||row.at<=0||row.at>now)return
   // Older logs have no response ID. Locate the event within its original
   // session and turn, breaking ties only between simultaneous settlements.
   let identity
   if(!session)complete=false
   if(native)identity=[session,'native',native]
   else{
     const event=JSON.stringify([session,row.turn,row.at,row.status,row.tokens])
     const ordinal=occurrences.get(event)??0
     occurrences.set(event,ordinal+1)
     identity=['event',event,ordinal]
   }
   const fingerprint=createHash('sha256').update(JSON.stringify(['arguslens.task.v1',owner,...identity])).digest().subarray(0,16)
   const key=fingerprint.toString('base64')
   if(seen.has(key))return
   seen.add(key)
   const provider=typeof row.provider==='string'&&/^[\w.-]+$/.test(row.provider)&&
     (sources.has(row.provider)||Object.hasOwn(catalog,row.provider))?row.provider:'Unknown'
   const models=catalog[provider]?.models
   const model=models&&typeof row.model==='string'&&Object.hasOwn(models,row.model)&&/^[\w.-]+(?:\/[\w.-]+)?$/.test(row.model)?row.model:'Unknown'
   const tier=tiers.has(row.variant)?row.variant:'Unknown'
   // Zero marks collapsed history even if a fast desktop crosses midnight first.
   const utcDay=Math.floor(row.at/day)
   // Thirty local dates can straddle 31 UTC days.
   const date=utcDay<today-30?0:utcDay
   const id=JSON.stringify([date,provider,model,tier])
   const index=buckets.get(id)??tasks.length
   if(index===tasks.length){
     buckets.set(id,index)
     tasks.push({day:date,provider,model,tier,calls:0,input:0,output:0,reasoning:0,reads:0,writes:0})
   }
   const group=tasks[index]
   const {calls,totals}=summarizeCalls([row])
   if(totals.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid usage')
   group.calls+=calls
   group.input+=totals[0]
   group.output+=totals[1]
   group.reasoning+=totals[2]
   group.reads+=totals[3]
   group.writes+=totals[4]
   if(complete&&date>=from){
     const stream=streams.get(date)??{bytes:[],slots:[]}
     streams.set(date,stream)
     const before=stream.bytes.length
     appendCall(stream.bytes,fingerprint,index,totals)
     stream.slots.push(date ? Math.floor((row.at % day)/slotMillis) : archiveSlot)
     size+=stream.bytes.length-before
     if(size>maxCallBytes){
       const oldest=Math.min(...streams.keys())
       size-=streams.get(oldest)!.bytes.length
       streams.delete(oldest)
       from=oldest+1
     }
   }
 }
 try{
   if(!existsSync(file)&&!local.length)return {tasks:null}
   for(const session of local)for(const row of session.rows)if(row.kind==='assistant')add(row,row.session,nativeCallId(row))
   if(existsSync(file)){
     const db=new DatabaseSync(file,{readOnly:true})
     try{
       for(const row of db.prepare("select m.id,m.session_id,m.time_created,m.data from session_message m join session_v2 s on s.id=m.session_id where m.type='assistant'").iterate()){
         add({kind:'assistant',at:row.time_created,...usageFields(JSON.parse(String(row.data)))},
           'opencode:'+row.session_id,row.id==null?undefined:String(row.id))
       }
     }finally{db.close()}
   }
   if(Buffer.byteLength(JSON.stringify(tasks))>280000)return {tasks:null}
   if(!complete)return {tasks}
   const encode=(key:'bytes'|'slots')=>Buffer.concat(Array.from(streams.values(),s=>Buffer.from(s[key]))).toString('base64')
   return {tasks,taskCallsV1:encode('bytes'),taskSlotsV1:encode('slots'),taskCallsFrom:from||undefined}
 }catch{return {tasks:null}}
}

function extract(feeds:Feed[]){
 const posts=feeds.flatMap(feed=>feed.items.map(item=>({...item,feed})))
 return stories([...new Map(posts.map(p=>[p.url,p])).values()])
}

const clean=(value:string)=>value.replace(/https?:\/\/\S+/gi,'').trim()
export function bulletins(feeds:Feed[]|undefined,meters:Snapshot['payload']['meters'],now:number){
 const selected=feeds?.filter(f=>f.author)??[]
 const enabled=selected.filter(f=>!f.paused)
 const active=enabled.filter(f=>!f.failed&&f.at<=now&&now-f.at<3600000)
 const cached=enabled.filter(f=>!active.includes(f)&&f.at>0&&f.at<=now&&now-f.at<day)
 const items=extract(active)
 // Stale posts are for reading only. They cannot create or revise a forecast.
 const seen=new Set<string>()
 const updates=[...items,...extract(cached)].flatMap(item=>{
   const source=item.feed.author!
   const plan=item.kind==='resetNews'&&planChange(item.text)
   if(item.plan||(!plan&&!['releaseNews','featureNews'].includes(item.kind))||item.date>now)return []
   const text=clean(item.text)
   const headline=item.headline?clean(item.headline):text.match(/^.{12,115}?[.!?](?=\s)/u)?.[0]
   const title=(headline||text).slice(0,220).toWellFormed()
   const key=JSON.stringify([source,item.date,title])
   if(!title||seen.has(key))return []
   seen.add(key)
   const body=text.slice(title.length).replace(/^ — /,'').trim()
   const description=body?body.slice(0,600).toWellFormed():undefined
   return [{title,description,source,at:item.date,topic:plan?'plan':item.kind==='releaseNews'?'model':'product',
     url:originalLink(source,item.url),checked:item.feed.at,cached:item.feed.failed||now-item.feed.at>=3600000}]
 }).sort((a,b)=>b.at-a.at).slice(0,40)
 const forecasts=meters.flatMap((meter,index)=>{
   const matches=earlyResets(meter.id,meter.rows,items,now)
   return [...matches].map(([row,plan])=>({index,row:meter.rows.indexOf(row as typeof meter.rows[number]),
     estimate:plan.at,by:plan.by,source:plan.story.feed.author,at:plan.story.date}))
 })
 const newsState=!feeds?'waiting':!selected.length?'unconfigured':!enabled.length?'paused':
   !active.length?'unavailable':active.length<enabled.length?'partial':'ready'
 return {updates,forecasts,newsState,partial:newsState==='partial'||newsState==='unavailable'}
}

type Observation={id:string,cursorEnabled?:boolean,notice?:string,error?:string,at?:number,rows?:unknown[]}
export function failedReadings(meters:Observation[],published:{id:string}[]){
 return meters.filter(m=>{
   // Only an attempted Cursor dashboard read can fail a quota check.
   if(m.id==='cursor'&&m.cursorEnabled===false)return false
   if(m.error)return m.error!=='noKey'
   return m.notice||m.at&&m.rows?.length&&!published.some(reading=>reading.id===m.id)
 }).map(m=>m.id)
}
