// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {constants,zstdCompressSync} from 'node:zlib'
import {localHistory} from '../src/main/local-history.ts'
import {snapshot} from '../src/main/data.ts'
import {usageTrend} from '../src/main/usage.ts'
import {discover} from '../src/main/discovery.ts'

const now=new Date(2026,11,23,12).getTime()
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'argus-local-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const codex=join(root,'codex'),harness=join(root,'dsh')
  const folder=join(codex,'sessions','2026','12','23')
  const work=join(harness,'sessions','workspace','session1')
  for(const dir of [folder,work,join(codex,'archived_sessions')])mkdirSync(dir,{recursive:true})
  return {root,codex,harness,scan:localHistory(codex,harness),file:join(folder,'rollout-1.jsonl'),
    archive:join(codex,'archived_sessions','rollout-2.jsonl'),
    log:join(work,'session.v4.jsonl.zstd'),db:join(root,'opencode.db')}
}
const line=obj=>JSON.stringify(obj)+'\n'
const event=(type,payload)=>line({timestamp:new Date(now).toISOString(),type,payload})
const meta=event('session_meta',{id:'thread',cwd:'/project',model_provider:'openai',base_instructions:'secret body'})
const start=event('event_msg',{type:'task_started',turn_id:'first'})
const context=event('turn_context',{turn_id:'first',model:'example',effort:'high'})
const usage={input_tokens:50,cached_input_tokens:30,output_tokens:15,reasoning_output_tokens:5,total_tokens:65}
const direct=id=>event('token_usage_record',{thread_id:'thread',turn_id:'first',response_id:id,model:'actual',usage})
const legacy=total=>event('event_msg',{type:'token_count',info:{last_token_usage:usage,total_token_usage:{total_tokens:total}}})

test('merge files for the same Codex thread and count each response once across repeated snapshots',async t=>{
  const {scan,file,archive,codex,db}=fixture(t)
  writeFileSync(join(codex,'session_index.jsonl'),line({id:'thread',thread_name:'Test title'}))
  const restarted=event('turn_context',{turn_id:'second',model:'example',effort:'high'})
  writeFileSync(file,meta+legacy(16)+start+context+direct('private-id')+legacy(65)+legacy(250)+
    direct('private-id')+restarted+legacy(260))
  copyFileSync(file,archive)
  appendFileSync(archive,direct('additional')+event('event_msg',{type:'task_complete'}))
  const [local,concurrent]=await Promise.all([scan(),scan()])
  assert.equal(local,concurrent)
  assert.equal(local.sessions.length,1)
  const result=snapshot(db,true,local.sessions)
  assert.equal(result.overview.calls,2)
  const catalog={openai:{models:{actual:{cost:{input:1,output:2,cache_read:0.5}}}}}
  const priced=snapshot(db,false,local.sessions,catalog)
  const call=priced.rows.find(row=>row.kind==='assistant')
  assert.equal(call.missingWrite,true)
  assert.equal(call.priceSource,'catalogPrice')
  assert.ok(Math.abs(call.cost-0.000065)<1e-12)
  assert.deepEqual(result.overview.totals,[40,20,10,60,0])
  assert.equal(result.sessions[0].title,'Codex · Test title')
  assert.equal(result.rows.filter(r=>r.kind==='user').length,1)
  assert.deepEqual(result.overview.distribution,[{provider:'openai',model:'actual',variant:'high',count:2,totalTokens:130}])
  assert.doesNotMatch(JSON.stringify(result),/secret body|private-id/)
  const [group]=usageTrend(db,'daily',{},now,local.sessions).buckets.at(-1).groups
  assert.equal(group.unpriced,2)
  const [estimate]=usageTrend(db,'daily',catalog,now,local.sessions).buckets.at(-1).groups
  assert.equal(estimate.catalogPrice,2)
  assert.equal(estimate.tokens,130)
  assert.equal(estimate.usd,2*call.cost)
  assert.equal(estimate.recorded,0)
  const partial={openai:{models:{actual:{cost:{input:1,output:2}}}}}
  assert.equal(usageTrend(db,'daily',partial,now,local.sessions).buckets.at(-1).groups[0].unpriced,2)
  assert.equal(group.tokens,130)
  assert.equal(group.usd,0)
})

test('resume partial appends, skip malformed rows and drop removed or truncated rollouts',async t=>{
  const {scan,file,db}=fixture(t)
  const second=legacy(130)
  writeFileSync(file,meta+context+legacy(65)+'bad\n'+legacy(65)+second.slice(0,100))
  const calls=async()=>snapshot(db,true,(await scan()).sessions).overview.calls
  assert.equal(await calls(),1)
  appendFileSync(file,second.slice(100))
  assert.equal(await calls(),2)
  assert.equal(await calls(),2)
  writeFileSync(file,meta+context+legacy(65))
  assert.equal(await calls(),1)
  rmSync(file)
  assert.equal(await calls(),0)
})

test('read Harness frames and distinguish interrupted attempts from metered model responses',async t=>{
  const {scan,log,root,db,codex,harness}=fixture(t)
  const frame=record=>zstdCompressSync(line(record))
  const record=(type,data)=>frame({type,data,time:now})
  const usage={inputTokens:5,cacheReadTokens:10,cacheWriteTokens:1,outputTokens:6,totalTokens:22}
  const sample={type:'chunk',chunk:{type:'usage',usage}}
  writeFileSync(log,Buffer.concat([
    frame({type:'session',id:'thread',createdAt:now,cwd:'/local'}),
    record('session/title',{title:'Example'}),
    record('turn/start',{turn:1}),
    record('request/context',{provider:'deepseek-account',model:'deepseek-v4-pro'}),
    record('assistant/attempt',{stream:[{chunk:{type:'usage',usage:{totalTokens:0}}}]}),
    record('assistant/message',{usage,stream:[sample],message:{content:'private'}}),
    record('request/context',{provider:'deepseek',model:'deepseek-chat'})
  ]))
  const chunk=record('assistant/attempt',{stream:[sample,sample]})
  // Stop in the magic number, header and payload before completing the frame.
  for(const [start,end] of [[0,2],[2,5],[5,10],[10,chunk.length-1]]){
    appendFileSync(log,chunk.subarray(start,end))
    const partial=await scan()
    if(end===10){
      const cold=await localHistory(codex,harness)()
      assert.equal(snapshot(db,true,cold.sessions).overview.calls,1)
    }
    assert.equal(snapshot(db,true,partial.sessions).overview.calls,1)
  }
  appendFileSync(log,chunk.subarray(-1))
  appendFileSync(log,record('turn/end',{turn:1,reason:{kind:'aborted'}}))
  const local=await scan()
  const result=snapshot(db,true,local.sessions)
  assert.equal(result.sessions[0].idle_outcome,'interrupted')
  assert.equal(result.rows.filter(row=>row.kind==='interrupted').length,1)
  assert.deepEqual(result.overview.totals,[10,12,0,20,2])
  assert.doesNotMatch(JSON.stringify(result),/private/)
  const trend=usageTrend(db,'daily',{},now,local.sessions)
  assert.deepEqual(trend.buckets.at(-1).groups.map(g=>[g.provider,g.tokens]),[['deepseek-account',22],['deepseek',22]])
  assert.equal(discover(db,root,[],local).history.length,2)
})

test('wait for a complete Harness checksum across multiple Zstandard blocks',async t=>{
  const {scan,log}=fixture(t)
  const session=line({type:'session',id:'large',createdAt:now,cwd:'/local'})
  const title=line({type:'session/title',time:now,data:{title:'Complete'},padding:'x'.repeat(300000)})
  const frame=zstdCompressSync(session+title,{params:{[constants.ZSTD_c_checksumFlag]:1}})
  writeFileSync(log,frame.subarray(0,-1))
  assert.equal((await scan()).sessions.length,0)
  appendFileSync(log,frame.subarray(-1))
  assert.match((await scan()).sessions[0].session.title,/Complete$/)
})

test('preserve the full overview across local sources and a shared 200-session detail window',async t=>{
  const {scan,file,db}=fixture(t)
  writeFileSync(file,meta+context+legacy(65))
  const local=await scan()
  const database=new DatabaseSync(db)
  database.exec(`CREATE TABLE session_v2(id,parent_id,title,directory,time_busy,time_idle,idle_outcome,time_updated);
    CREATE TABLE session_message(id,session_id,type,time_created,data,seq);
    CREATE TABLE session_part(session_id,message_id,time_created,data,type);
    WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<200)
    INSERT INTO session_v2 SELECT 's'||x,null,'Test','',null,null,null,x FROM n;
    INSERT INTO session_message VALUES('m','s1','assistant',1,'{"tokens":{"input":10}}',1)`)
  database.close()
  const result=snapshot(db,true,local.sessions)
  assert.equal(result.overview.count,201)
  assert.equal(result.overview.calls,2)
  assert.equal(result.sessions.length,200)
  assert.equal(result.sessions[0].source,'Codex')
  assert.equal(result.rows.some(row=>row.session==='s1'),false)
  assert.equal(snapshot(db,false,local.sessions).overview,undefined)
  writeFileSync(db,'invalid database')
  const partial=snapshot(db,true,local.sessions)
  assert.equal(partial.error,'dbError')
  assert.equal(partial.overview.calls,1)
})

test('Copied Codex and Harness histories retain private call identity when another response arrives',async t=>{
  const {rollups}=await import('../src/main/monitor.ts')
  const {decodeCalls}=await import('../src/shared/task-sync.ts')
  const {scan,file,log,db}=fixture(t)
  writeFileSync(file,meta+context+direct('private-response'))
  const frame=record=>zstdCompressSync(line(record))
  writeFileSync(log,Buffer.concat([
    frame({type:'session',id:'thread',createdAt:now}),
    frame({type:'assistant/message',time:now,data:{message:{id:'private-message'},
      usage:{inputTokens:10,outputTokens:5,totalTokens:15}}})
  ]))
  async function projectCalls(){
    const {sessions}=await scan()
    const wire=rollups(db,sessions,{},now+1000,'owner')
    assert.doesNotMatch(JSON.stringify([wire,sessions]),/private-response|private-message/)
    return decodeCalls(wire.tasks,wire.taskCallsV1).map(row=>row.recordId)
  }
  const original=await projectCalls()
  assert.equal(new Set(original).size,2)
  appendFileSync(file,direct('independent'))
  const extended=await projectCalls()
  assert.equal(new Set([...original,...extended]).size,3)
  assert.equal(extended.length,3)
})
