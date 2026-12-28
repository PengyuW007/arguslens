// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createReadStream} from 'node:fs'
import {readdir,readFile,stat} from 'node:fs/promises'
import {zstdDecompressSync} from 'node:zlib'
import {join} from 'node:path'
import {openHistory} from './opencode-history.ts'

export type LocalCall={
  kind:'assistant',session:string,turn?:string,at:number,provider:string,
  model:string,variant:string,missingWrite?:boolean,tokens:number[],status:string,agent:string
}
type Marker={kind:'user'|'idle'|'interrupted',session:string,turn?:string,at:number,
  status?:string,provider?:string,model?:string}
export type LocalSession={
  session:{id:string,title:string,directory:string,time_updated:number,parent_id?:string,
    time_busy?:number,time_idle?:number,idle_outcome?:string,source:string}
  rows:(LocalCall|Marker)[]
}

function label(value:unknown){
  return typeof value==='string'?value:''
}

function counts(usage:any){
  if(!usage)return
  const {input_tokens:input,output_tokens:output,cached_input_tokens:read=0,
    cache_write_input_tokens:write=0,reasoning_output_tokens:reasoning=0}=usage
  if(![input,output,read,write,reasoning].every(n=>Number.isSafeInteger(n)&&n>=0))return
  if(input+output===0||read>input||reasoning>output)return
  // Codex reports cache hits within input and reasoning within output.
  const included=usage.total_tokens===input+output?write:0
  if(read+included>input)return
  return [input-read-included,output-reasoning,reasoning,read,write]
}

// Keep response IDs private to the index, including when a thread spans multiple files.
const responseIds=new WeakMap<LocalCall,string>()

// Keep native identifiers out of serializable task rows and renderer IPC.
const harnessIds = new WeakMap<LocalCall, string>()
export function nativeCallId(call: LocalCall) {
  return responseIds.get(call) || harnessIds.get(call)
}

class LogFile {
  offset=0
  size=0
  modified=0
  inode=0
  data?:LocalSession
  provider=''
  model=''
  variant=''
  turn=''
}

// Qwen Code writes one usage ledger per month, covering multiple sessions.
// Ignore transcript files and keep execution identifiers outside renderer rows.
class QwenLedger extends LogFile {
  sessions=new Map<string,LocalSession>()
  seen=new Set<string>()
  invalid=false

  accept(line:Buffer){
    if(!line.length)return
    let record
    try{record=JSON.parse(line.toString())}catch{this.invalid=true;return}
    const {schemaVersion,id,sessionId,model,timestamp,inputTokens:input,outputTokens:output,
      cachedTokens:read,thoughtsTokens:reasoning,totalTokens:total,authType,executionId}=record??{}
    const at=Date.parse(label(timestamp))
    const included=['openai','openai-responses','qwen-oauth','qwen-subscription'].includes(authType)
    if(schemaVersion!==1||!label(id)||!label(sessionId)||!label(model)||!label(authType)||
       !Number.isFinite(at)||at<=0||![input,output,read,reasoning,total].every(n=>Number.isSafeInteger(n)&&n>=0)||
       read>input||included&&reasoning>output){
      this.invalid=true
      return
    }
    if(!input&&!output&&!reasoning){
      // A total alone cannot be assigned to a category without guessing.
      if(total)this.invalid=true
      return
    }
    const key='qwen:'+sessionId
    const native=label(executionId)?'execution:'+executionId:'record:'+id
    const unique=JSON.stringify([key,native])
    if(this.seen.has(unique))return
    this.seen.add(unique)
    let session=this.sessions.get(key)
    if(!session){
      session={session:{id:key,source:'Qwen Code',title:'',directory:'',time_updated:at},rows:[]}
      this.sessions.set(key,session)
    }
    session.session.time_updated=Math.max(session.session.time_updated,at)
    const call:LocalCall={session:key,kind:'assistant',provider:'qwen-code',model,at,variant:'',
      agent:'Qwen Code',status:'completed',missingWrite:true,
      tokens:[input-read,included?output-reasoning:output,reasoning,read,0]}
    responseIds.set(call,native)
    session.rows.push(call)
  }
}

class Rollout extends LogFile {
  responses=new Set<string>()
  lastTotal?:number
  hasResponseRecords=false

  accept(line:Buffer){
    // Skip large tool results and message bodies before decoding the full line.
    if(!/"type"\s*:\s*"(session_meta|turn_context|event_msg|token_usage_record)"/.test(line.toString('utf8',0,256)))return
    let record
    try{record=JSON.parse(line.toString())}catch{return}
    const at=Date.parse(record?.timestamp)
    const p=record?.payload
    if(!p||!Number.isFinite(at))return
    if(record.type==='session_meta'&&!this.data&&label(p.id)){
      this.provider=label(p.model_provider)
      const parent=label(p.source?.subagent?.thread_spawn?.parent_thread_id)
      this.data={session:{id:'codex:'+p.id,title:'',directory:label(p.cwd),time_updated:at,
        source:'Codex',parent_id:parent?'codex:'+parent:undefined},rows:[]}
      return
    }
    if(!this.data)return
    const {session,rows}=this.data
    session.time_updated=Math.max(session.time_updated,at)
    if(record.type==='turn_context'){
      this.model=label(p.model)
      this.variant=label(p.effort)
      this.provider=label(p.model_provider)||this.provider
      this.turn=label(p.turn_id)||this.turn
      return
    }
    const direct=record.type==='token_usage_record'
    if(!direct&&record.type!=='event_msg')return
    if(!direct&&p.type==='task_started'){
      this.turn=label(p.turn_id)||String(at)
      session.time_busy=at
      rows.push({kind:'user',session:session.id,at,turn:this.turn})
      return
    }
    if(!direct&&['task_complete','turn_aborted'].includes(p.type)){
      session.time_idle=at
      session.idle_outcome=p.type==='task_complete'?'succeeded':'interrupted'
      rows.push({kind:'idle',session:session.id,turn:this.turn,at,status:session.idle_outcome})
      return
    }
    if(!direct&&p.type!=='token_count')return
    if(direct&&p.thread_id&&'codex:'+p.thread_id!==session.id)return
    const usage=direct?p.usage:p.info?.last_token_usage
    const tokens=counts(usage)
    if(!tokens)return
    const total=direct?p.thread_token_usage?.total_tokens:p.info?.total_token_usage?.total_tokens
    const turn=label(p.turn_id)||this.turn
    // A new turn can start with a stale usage snapshot from the previous turn.
    // Prefer response records for the entire rollout as soon as one is available.
    if(direct&&!this.hasResponseRecords){
      this.hasResponseRecords=true
      for(let i=rows.length-1;i>=0;i--){
        if(rows[i].kind==='assistant')rows.splice(i,1)
      }
    }else if(!direct&&this.hasResponseRecords)return
    const response=direct?label(p.response_id):''
    if(response&&this.responses.has(response))return
    if(response)this.responses.add(response)
    // Cumulative snapshots may reset at compaction and diverge from thread totals.
    if(!direct&&Number.isSafeInteger(total)&&total===this.lastTotal)return
    this.lastTotal=total
    const call:LocalCall={kind:'assistant',session:session.id,turn,at,
      model:label(p.model)||this.model,provider:this.provider,variant:this.variant,
      agent:'Codex',missingWrite:usage.cache_write_input_tokens==null,tokens,status:'completed'}
    if(response)responseIds.set(call,response)
    rows.push(call)
  }
}

class Harness extends LogFile {
  accept(line:Buffer){
    let record
    try{record=JSON.parse(line.toString())}catch{return}
    if(record?.type==='session'&&label(record.id)&&Number.isFinite(record.createdAt)){
      this.data={session:{id:'dsh:'+record.id,title:'',source:'DeepSeek Harness',
        directory:label(record.cwd),time_updated:record.createdAt},rows:[]}
      return
    }
    if(!this.data||!Number.isFinite(record?.time)||!record.data)return
    const {session,rows}=this.data
    const {type,data,time:at}=record
    session.time_updated=Math.max(session.time_updated,at)
    if(type==='session/title')session.title=label(data.title)
    if(type==='request/context'||type==='model/selection'){
      this.model=label(data.model)
      this.provider=label(data.provider)
    }
    const turn=String(data.turn??this.turn)
    if(type==='turn/start'){
      this.turn=turn
      session.time_busy=at
      rows.push({kind:'user',session:session.id,turn,at})
    }
    if(type==='turn/end'){
      session.time_idle=at
      const reason=data.reason?.kind
      session.idle_outcome=reason==='error'?'failed':reason==='aborted'?'interrupted':
        reason==='completed'||reason==='stop'?'succeeded':undefined
      rows.push({kind:'idle',session:session.id,turn,at,status:session.idle_outcome})
    }
    if(type!=='assistant/message'&&type!=='assistant/attempt')return
    // One settlement may carry both a final usage and several streaming snapshots.
    const stream=Array.isArray(data.stream)?data.stream:[]
    const sample=stream.findLast((item:any)=>item?.chunk?.type==='usage')
    const usage=data.usage??sample?.chunk.usage
    const provider=label(data.provider)||label(data.message?.provider)||this.provider
    const model=label(data.model)||label(data.message?.model)||this.model
    if(!usage||usage.totalTokens===0){
      if(type==='assistant/attempt'){
        rows.push({kind:'interrupted',session:session.id,turn,at,provider,model,status:'interrupted'})
      }
      return
    }
    const {inputTokens:input,outputTokens:output,cacheReadTokens:read=0,
      cacheWriteTokens:write=0,reasoningTokens:reasoning=0}=usage
    if(![input,output,read,write,reasoning].every(n=>Number.isSafeInteger(n)&&n>=0))return
    const included=usage.totalTokens===input+output+read+write?reasoning:0
    if(included>output||input+output+read+write+reasoning===0)return
    const call:LocalCall={kind:'assistant',session:session.id,turn,at,agent:session.source,
      provider,model,variant:'',
      missingWrite:usage.cacheWriteTokens==null,
      tokens:[input,output-included,reasoning,read,write],
      status:type==='assistant/message'?'completed':'interrupted'}
    const id=label(record.id)||(type==='assistant/message'?label(data.message?.id):'')
    if(id)harnessIds.set(call,JSON.stringify([type,id]))
    rows.push(call)
  }
}

// RFC 8878 section 3.1.1. Locate one complete frame before passing it to
// Node so a partial append cannot affect decoding of the preceding records.
function frameEnd(bytes:Buffer,start:number){
  if(bytes.length-start<5||bytes.readUInt32LE(start)!==0xfd2fb528)return
  const descriptor=bytes[start+4]
  const singleSegment=Boolean(descriptor&32)
  const dictionarySize=[0,1,2,4][descriptor&3]
  const contentSize=[singleSegment?1:0,2,4,8][descriptor>>6]
  let offset=start+5+(singleSegment?0:1)+dictionarySize+contentSize
  while(offset+3<=bytes.length){
    const header=bytes.readUIntLE(offset,3)
    const type=(header>>1)&3
    if(type===3)return
    // Run-length blocks store one byte regardless of their decoded length.
    offset+=3+(type===1?1:header>>3)
    if(header&1){
      if(descriptor&4)offset+=4
      if(offset<=bytes.length)return offset
      return
    }
  }
}

function frames(state:Harness,bytes:Buffer){
  let start=0
  while(start<bytes.length){
    const end=frameEnd(bytes,start)
    if(end===undefined)break
    let frame
    try{
      frame=zstdDecompressSync(bytes.subarray(start,end),{maxOutputLength:64*1024*1024})
    }catch{return start}
    if(frame.at(-1)!==10)break
    for(const line of frame.toString().split('\n')){
      if(line)state.accept(Buffer.from(line))
    }
    start=end
  }
  return start
}

type HistoryFile=Rollout|Harness|QwenLedger

async function update(file:string,Format:new()=>HistoryFile,previous?:HistoryFile){
  const info=await stat(file)
  let state=previous
  if(!state||state.inode!==info.ino||info.size<state.size||
    (info.size===state.size&&info.mtimeMs!==state.modified))state=new Format()
  if(state.offset===info.size)return state
  state.inode=info.ino
  state.modified=info.mtimeMs
  state.size=info.size
  let tail=Buffer.alloc(0)
  for await(const chunk of createReadStream(file,{start:state.offset,end:info.size-1,highWaterMark:256*1024})){
    const bytes=tail.length?Buffer.concat([tail,chunk]):chunk
    if(state instanceof Harness&&file.endsWith('.zstd')){
      const used=frames(state,bytes)
      state.offset+=used
      tail=bytes.subarray(used)
      continue
    }
    let start=0
    for(let end=bytes.indexOf(10);end!==-1;end=bytes.indexOf(10,start)){
      state.accept(bytes.subarray(start,end))
      start=end+1
    }
    state.offset+=start
    tail=bytes.subarray(start)
  }
  // A running client can be partway through a line. Revisit it on the next poll.
  if(!file.endsWith('.zstd')&&tail.at(-1)===125){
    try{
      JSON.parse(tail.toString())
      state.accept(tail)
      state.offset=info.size
    }catch{}
  }
  return state
}

async function titles(root:string){
  const names=new Map<string,string>()
  try{
    const index=await readFile(join(root,'session_index.jsonl'),'utf8')
    for(const line of index.split('\n')){
      try{
        const item=JSON.parse(line)
        if(label(item.id)&&label(item.thread_name))names.set('codex:'+item.id,item.thread_name)
      }catch{}
    }
  }catch{}
  return names
}

function mergeThread(current:LocalSession,incoming:LocalSession){
  const seen=new Set<string>()
  const rows=[...current.rows,...incoming.rows].sort((a,b)=>a.at-b.at).filter(row=>{
    const key=row.kind==='assistant'&&responseIds.get(row)||JSON.stringify(row)
    if(seen.has(key))return false
    seen.add(key)
    return true
  })
  const session=current.session.time_updated>=incoming.session.time_updated?current.session:incoming.session
  return {session,rows}
}

// MiniMax Code stores one row per measured response, including multiple calls in a turn.
function miniMaxHistory(root:string,sessions:Map<string,LocalSession>,errors:Set<string>){
  const source='MiniMax Code'
  const db=openHistory(join(root,'v2','sqlite','runtime-state.sqlite'))
  if(!db)return
  try{
    const rows=db.prepare(`SELECT id,session_id,ts,model,input_tokens,output_tokens,
      reasoning_tokens,cache_read_tokens,cache_write_tokens
      FROM local_runtime_token_usage ORDER BY ts,id`)
    for(const row of rows.iterate()){
      const at=Number(row.ts),sessionId=label(row.session_id)
      const tokens=[row.input_tokens,row.output_tokens,row.reasoning_tokens,
        row.cache_read_tokens,row.cache_write_tokens]
      if(!sessionId.trim()||typeof row.ts!=='number'||!Number.isSafeInteger(at)||at<=0||
        at>8640000000000000||!tokens.every((n):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)){
        errors.add(source)
        continue
      }
      if(!tokens.some(Boolean))continue
      const key='minimax-code:'+sessionId
      let item=sessions.get(key)
      if(!item){
        item={session:{id:key,source,title:source+' · '+sessionId.slice(-8),directory:'',time_updated:at},rows:[]}
        sessions.set(key,item)
      }
      const call:LocalCall={session:key,kind:'assistant',provider:'minimax-code',model:label(row.model)||'unknown',
        at,variant:'',agent:source,status:'completed',tokens}
      responseIds.set(call,'minimax-code:'+row.id)
      item.rows.push(call)
      item.session.time_updated=at
    }
  }finally{db.close()}
}

export function localHistory(root:string,harnessRoot:string,qwenRoot?:string,miniMaxRoot?:string){
  const cache=new Map<string,HistoryFile>()
  async function scan(){
    const found=new Set<string>()
    const sessions=new Map<string,LocalSession>()
    const names=await titles(root)
    const errors=new Set<string>()
    async function visit(folder:string,Format:typeof Rollout|typeof Harness|typeof QwenLedger){
      const source=Format===QwenLedger?'Qwen Code':Format===Harness?'DeepSeek Harness':'Codex'
      const pattern=Format===QwenLedger?/^token-usage-\d{4}-(?:0[1-9]|1[0-2])\.jsonl$/:
        Format===Harness?/^session(?:\.v[34])?\.jsonl(?:\.zstd)?$/:/^rollout-.*\.jsonl$/
      let entries
      try{entries=await readdir(folder,{withFileTypes:true})}
      catch(error){
        if((error as NodeJS.ErrnoException).code!=='ENOENT')errors.add(source)
        return
      }
      for(const entry of entries){
        const path=join(folder,entry.name)
        if(entry.isDirectory()&&Format!==QwenLedger)await visit(path,Format)
        if(!entry.isFile()||!pattern.test(entry.name))continue
        found.add(path)
        try{
          const state=await update(path,Format,cache.get(path))
          cache.set(path,state)
          if(state instanceof QwenLedger&&state.invalid)errors.add(source)
          const records=state instanceof QwenLedger?state.sessions.values():state.data?[state.data]:[]
          for(const {session,rows} of records){
            const title=source+' · '+(names.get(session.id)||session.title||session.id.slice(-8))
            const incoming={session:{...session,title},rows}
            const current=sessions.get(session.id)
            sessions.set(session.id,current?mergeThread(current,incoming):incoming)
          }
        }catch{
          cache.delete(path)
          errors.add(source)
        }
      }
    }
    await visit(join(root,'sessions'),Rollout)
    await visit(join(root,'archived_sessions'),Rollout)
    await visit(join(harnessRoot,'sessions'),Harness)
    if(qwenRoot)await visit(join(qwenRoot,'usage'),QwenLedger)
    if(miniMaxRoot){
      try{miniMaxHistory(miniMaxRoot,sessions,errors)}
      catch{errors.add('MiniMax Code')}
    }
    for(const file of cache.keys())if(!found.has(file))cache.delete(file)
    return {sessions:[...sessions.values()],errors:[...errors]}
  }
  let pending:ReturnType<typeof scan>|undefined
  return ()=>pending??=scan().finally(()=>{pending=undefined})
}
