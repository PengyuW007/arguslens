// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {calendarIn,calendarStart} from '../shared/calendar.ts'
import type {LocalSession} from './local-history.ts'
import {openHistory,historyError} from './opencode-history.ts'
import {summarizeCalls} from '../shared/task.ts'
import type {ProviderModels} from '../shared/connections.ts'
import {taskPrice} from './usage.ts'

export function usageFields(d:any){
 const m=d.model||{},t=d.tokens||{}
 return {missingWrite:t.cache?.write==null,model:m.id,provider:m.providerID,variant:m.variant,tokens:[t.input,t.output,t.reasoning,t.cache?.read,t.cache?.write].map(x=>Number(x)||0)}
}

export function todayWindow(zone:string,through=Date.now()){
 const calendar=calendarIn(zone)
 const day=calendar(through)
 return {start:calendarStart(new Date(day),calendar),through,day,zone}
}

type Scope=boolean|(ReturnType<typeof todayWindow>&{days?:number})

function bounds(scope:Scope){
 return typeof scope==='object'&&scope.days?[scope.start,scope.through]:undefined
}

function overviewFor(rows:Iterable<{session:string,kind:string,at:number,tokens?:number[]}>,scope:Scope,count:number){
 if(typeof scope==='boolean')return {count,...summarizeCalls(rows)}
 const {start,through}=scope
 const sessions=new Set<string>()
 function* today(){
   for(const row of rows){
     if(row.kind!=='assistant'||!(row.at>=start&&row.at<=through))continue
     sessions.add(row.session)
     yield row
   }
 }
 const {calls,totals}=summarizeCalls(today(),false)
 return {...scope,calls,totals,count:sessions.size}
}

export function snapshot(file:string,includeAll:Scope=false,local:LocalSession[]=[],catalog:ProviderModels={}){
 const range=bounds(includeAll)
 const extra=local.flatMap(item=>item.rows).filter(row=>!range||row.at>=range[0]&&row.at<=range[1])
 const active=range?new Set(extra.map(row=>row.session)):undefined
 let data
 let error
 try{data=openCodeSnapshot(file,includeAll,extra)}catch(cause){error=historyError(cause)}
 if(!data){
   const overview=includeAll&&!range?overviewFor(extra,includeAll,local.length):undefined
   data={sessions:[],rows:[],overview}
 }else if(data.overview&&includeAll===true)data.overview.count+=local.length
 const sessions=[...data.sessions,...local.map(item=>item.session).filter(s=>!active||active.has(s.id))]
   .sort((a,b)=>Number(b.time_updated)-Number(a.time_updated)).slice(0,range?undefined:200)
 const visible=new Set(sessions.map(item=>item.id))
 const rows=[...data.rows,...extra].filter(row=>visible.has(row.session)).map(row=>{
   if(row.kind!=='assistant')return row
   const price=taskPrice(row.provider,row.model,row.cost,row.tokens,catalog)
   return {...row,cost:price.usd??undefined,priceSource:price.source}
 })
 return {sessions,rows,overview:data.overview,error}
}

function openCodeSnapshot(file:string,includeAll:Scope,extra:LocalSession['rows']){
 const db=openHistory(file)
 if(!db)return
 try{
 const range=bounds(includeAll)
 const restriction=range?' WHERE id IN (SELECT session_id FROM session_message WHERE time_created BETWEEN ? AND ?) ORDER BY time_updated DESC':' ORDER BY time_updated DESC LIMIT 200'
 const sessions=db.prepare("SELECT id,parent_id,title,directory,time_updated,time_busy,time_idle,idle_outcome FROM session_v2"+restriction).all(...(range??[]))
 const ids=range?'':sessions.map(()=>'?').join(',')
 const where=range?'time_created BETWEEN ? AND ? AND session_id IN (SELECT id FROM session_v2)':'session_id IN ('+ids+')'
 const args=range??sessions.map(s=>s.id)
 const rows:any[]=[]
 const turns=new Map(),links=new Map()
 for(const r of db.prepare("SELECT id,session_id,type,time_created,data FROM session_message WHERE "+where+" AND type IN ('user','assistant','model-switched','agent-switched','idle') ORDER BY session_id,seq").iterate(...args)){
 const d=JSON.parse(String(r.data||'{}'))||{}
 if(r.type==='user')turns.set(r.session_id,r.id)
 const turn=turns.get(r.session_id)
 links.set(r.id,turn)
 const status=r.type==='idle'?d.outcome:r.type==='assistant'?d.finish||(d.time?.completed?'completed':'running'):''
 rows.push({session:r.session_id,turn,at:r.time_created,kind:r.type,text:r.type==='user'?String(d.text||'').slice(0,220):'',agent:d.agent,...usageFields(d),status,cost:d.cost})
 }
 for(const r of db.prepare("SELECT session_id,message_id,time_created,data FROM session_part WHERE type='tool' AND "+where).iterate(...args)){
 const d=JSON.parse(String(r.data||'{}')),s=d?.state||{},i=s.input||{}
 if(['task','subagent'].includes(d?.name))rows.push({session:r.session_id,turn:links.get(r.message_id),kind:'delegate',at:r.time_created,agent:i.agent||i.subagent_type,status:s.status,child:s.metadata?.sessionID||s.metadata?.sessionId||i.sessionID,text:String(i.description||'').slice(0,180)})
 }
 if(range||!includeAll)return {sessions,rows}
 const count=Number(db.prepare('SELECT COUNT(*) AS n FROM session_v2').get()!.n)
 // Reuse recent rows and stream only assistant records outside the detail window.
 function* history(){
   yield* extra
   yield* rows
   if(count<=sessions.length)return
   const range=typeof includeAll==='object'?[includeAll.start,includeAll.through]:[]
   const older=db.prepare("SELECT m.session_id,m.time_created,m.data FROM session_v2 s JOIN session_message m ON m.session_id=s.id WHERE s.id NOT IN ("+ids+") AND m.type='assistant'"+(range.length?' AND m.time_created BETWEEN ? AND ?':''))
   for(const row of older.iterate(...sessions.map(s=>s.id),...range)){
     yield {session:String(row.session_id),at:Number(row.time_created),kind:'assistant',...usageFields(JSON.parse(String(row.data||'{}'))||{})}
   }
 }
 return {sessions,rows,overview:overviewFor(history(),includeAll,count)}
 }finally{db.close()}
}
export {meter} from './adapters.ts'

// Normalize pre-bilingual snapshots until the next quota refresh replaces them.
export function cachedMeter(name:string,info:any){
 if(!info||typeof info!=='object')return {}
 if(info.error){
   const legacy=new Map([['Check your Codex CLI login','codexLogin'],['Check your connection or API key','checkKey'],['No API key set','noKey'],['检查 Codex CLI 登录','codexLogin'],['请检查网络或密钥','checkKey'],['未设置密钥','noKey']])
   const error=legacy.get(info.error)??info.error
   if(name==='codex'&&error==='noQuotaSupport')return info
   return {...info,error:['codexLogin','codexMissing','codexSignedOut','codexUnavailable','checkKey','noKey','permissionDenied','invalidKey','tooManyChecks','invalidReading','serviceUnavailable'].includes(error)?error:'failed'}
 }
 if(!Array.isArray(info.rows))return {}
 const rows=info.rows.map(row=>{
   if(!row.title)return row
   if(name==='deepseek'){
     const parts=/^(?:充值|Paid) (.*) · (?:赠送|Granted) (.*)$/.exec(row.state)
     return {currency:row.title,value:row.value,paid:parts?.[1]??'—',bonus:parts?.[2]??'—'}
   }
   const hours=/^([\d.]+) (?:小时|hours?)$/.exec(row.title)
   const period=hours?'hours':['每周','Weekly'].includes(row.title)?'weekly':['每月','Monthly'].includes(row.title)?'monthly':'subscription'
   return {...row,period,hours:hours?Number(hours[1]):undefined}
 })
 return {...info,rows}
}
