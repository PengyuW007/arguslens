import {DatabaseSync} from 'node:sqlite'
import {summarizeCalls} from '../shared/task.ts'

function usageFields(d:any){
 const m=d.model||{},t=d.tokens||{}
 return {model:m.id,provider:m.providerID,variant:m.variant,tokens:[t.input,t.output,t.reasoning,t.cache?.read,t.cache?.write].map(x=>Number(x)||0)}
}

export function snapshot(file:string,includeAll=false){
 const db=new DatabaseSync(file,{readOnly:true})
 try{
 db.exec("BEGIN")
 const sessions=db.prepare("SELECT id,parent_id,title,directory,time_busy,time_idle,idle_outcome FROM session_v2 ORDER BY time_updated DESC LIMIT 200").all()
 const ids=sessions.map(()=>'?').join(',')
 const rows:any[]=[]
 const turns=new Map(),links=new Map()
 for(const r of db.prepare("SELECT id,session_id,type,time_created,data FROM session_message WHERE session_id IN ("+ids+") AND type IN ('user','assistant','model-switched','agent-switched','idle') ORDER BY session_id,seq").iterate(...sessions.map(s=>s.id))){
 const d=JSON.parse(String(r.data||'{}'))||{}
 if(r.type==='user')turns.set(r.session_id,r.id)
 const turn=turns.get(r.session_id)
 links.set(r.id,turn)
 const status=r.type==='idle'?d.outcome:r.type==='assistant'?d.finish||(d.time?.completed?'completed':'running'):''
 rows.push({session:r.session_id,turn,at:r.time_created,kind:r.type,text:r.type==='user'?String(d.text||'').slice(0,220):'',agent:d.agent,...usageFields(d),status,cost:d.cost})
 }
 for(const r of db.prepare("SELECT session_id,message_id,time_created,data FROM session_part WHERE type='tool' AND session_id IN ("+ids+")").iterate(...sessions.map(s=>s.id))){
 const d=JSON.parse(String(r.data||'{}')),s=d?.state||{},i=s.input||{}
 if(['task','subagent'].includes(d?.name))rows.push({session:r.session_id,turn:links.get(r.message_id),kind:'delegate',at:r.time_created,agent:i.agent||i.subagent_type,status:s.status,child:s.metadata?.sessionID||s.metadata?.sessionId||i.sessionID,text:String(i.description||'').slice(0,180)})
 }
 if(!includeAll)return {sessions,rows}
 const count=Number(db.prepare('SELECT COUNT(*) AS n FROM session_v2').get()!.n)
 // Reuse recent rows and stream only assistant records outside the detail window.
 function* history(){
   yield* rows
   if(count<=sessions.length)return
   const older=db.prepare("SELECT m.data FROM session_v2 s JOIN session_message m ON m.session_id=s.id WHERE s.id NOT IN ("+ids+") AND m.type='assistant'")
   for(const row of older.iterate(...sessions.map(s=>s.id))){
     yield {kind:'assistant',...usageFields(JSON.parse(String(row.data||'{}'))||{})}
   }
 }
 return {sessions,rows,overview:{count,...summarizeCalls(history())}}
 }finally{db.close()}
}
export function meter(name:string,data:any){
 const left=(x:number)=>{if(!Number.isFinite(x)||x<0||x>100)throw Error();return 100-x}
 let rows:any[]
 if(name==='go')rows=['rolling','weekly','monthly'].map((k,i)=>{
 const v=data.usage[k];return {period:['hours','weekly','monthly'][i],hours:i===0?5:undefined,value:v.status==='ok'?left(v.percent):0,reset:v.resetsAt,state:v.status}})
 else if(name==='codex'){
 const c=data.rateLimitsByLimitId?.codex||data.rateLimits
 if(c.limitId&&c.limitId!=='codex')throw Error()
 rows=[c.primary,c.secondary].filter(Boolean).map(v=>({period:v.windowDurationMins?'hours':'subscription',hours:v.windowDurationMins?v.windowDurationMins/60:undefined,value:c.rateLimitReachedType?0:left(v.usedPercent),reset:v.resetsAt,state:c.rateLimitReachedType}))
 }else rows=data.balance_infos.map((v:any)=>({currency:v.currency,value:v.total_balance,paid:v.topped_up_balance,bonus:v.granted_balance}))
 if(!rows.length)throw Error()
 return {rows,left:name==='deepseek'?rows.some(v=>Number(v.value)>0):Math.min(...rows.map(v=>v.value))}
}
// Normalize pre-bilingual snapshots until the next quota refresh replaces them.
export function cachedMeter(name:string,info:any){
 if(!info||typeof info!=='object')return {}
 if(info.error){
   const legacy=new Map([['Check your Codex CLI login','codexLogin'],['Check your connection or API key','checkKey'],['No API key set','noKey'],['检查 Codex CLI 登录','codexLogin'],['请检查网络或密钥','checkKey'],['未设置密钥','noKey']])
   const error=legacy.get(info.error)??info.error
   return {...info,error:['codexLogin','checkKey','noKey'].includes(error)?error:'failed'}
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
