import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {bulletins,rollups} from '../src/main/monitor.ts'
import {readings} from '../src/mobile/readings.ts'
import {summarize} from '../src/mobile/usage/data.ts'
import {project} from '../src/shared/desktop.ts'

const now=Date.parse('2026-12-19T08:00Z'),hour=3600000
test('Project child calls once, hide arbitrary identifiers and isolate devices',t=>{
 const root=mkdtempSync(join(tmpdir(),'argus-test-'))
 t.after(()=>rmSync(root,{recursive:true}))
 const file=join(root,'tasks.db')
 const db=new DatabaseSync(file)
 db.exec("create table session_v2(id text);insert into session_v2 values ('child');create table session_message(session_id text,time_created integer,type text,data text)")
 const add=db.prepare('insert into session_message values (?,?,?,?)')
 const call={model:{providerID:'openai',id:'known',variant:'high'},tokens:{input:1,output:2,reasoning:3,cache:{read:4,write:5}},text:'private'}
 add.run('child',now,'assistant',JSON.stringify(call))
 add.run('child',now,'user',JSON.stringify(call))
 add.run('orphan',now,'assistant',JSON.stringify(call))
 db.close()
 const local=[{rows:[{kind:'assistant',at:now-31*86400000,model:'/private',provider:'private',variant:'private',tokens:[2]}]}]
 const tasks=rollups(file,local,{openai:{models:{known:{}}}},now)
 assert.doesNotMatch(JSON.stringify(tasks),/private/)
 const payload={meters:[],tasks,collected:now}
 const devices=['a','b'].map(device=>({device,received:now,platform:'Mac',payload}))
 const {names,usage}=readings(devices,now,false)
 for(const name of names){
   const result=summarize(usage,name,1)
   assert.equal(result.calls,1)
   assert.equal(result.tokens,15)
   assert.equal(result.rate,40)
   assert.equal(result.rows[0].tier,'high')
   assert.equal(summarize(usage,name,30).calls,1)
   assert.equal(summarize(usage,name,Infinity).calls,2)
 }
})
test('Match resets, low balances and releases without stale alerts or duplicate windows',()=>{
 const payload=project([{id:'codex',account:'a'.repeat(64),at:now,rows:[{period:'hours',hours:5,value:4,reset:(now+4*hour)/1000}]},
   {id:'deepseek',account:'b'.repeat(64),at:now,rows:[{currency:'USD',value:2}]}],[],1)
 const feed={ids:['codex'],author:'OpenAIDevs',at:now,items:[
   {kind:'resetNews',url:'a',date:now-100,text:'Codex reset moved from 12:00 to 11:00 UTC'},
   {kind:'releaseNews',url:'b',date:now-80,text:'New model https://private.example/?secret'},
   {kind:'featureNews',url:'c',date:now-60,text:'New feature'}]}
 const news=bulletins([feed],payload.meters,now)
 assert.doesNotMatch(JSON.stringify(news),/private|secret/)
 const devices=['a','b'].map(device=>({device,platform:'Mac',received:now,payload:{...payload,...news,collected:now}}))
 const view=readings(devices,now,false)
 assert.equal(view.accounts.length,2)
 assert.deepEqual(view.snapshot.items.map(i=>i.topic).sort(),['alert','alert','forecast','model','product'])
 assert.equal(view.snapshot.items.find(i=>i.topic==='forecast').estimate,now+3*hour)
 for(const stale of [readings(devices,now,true),readings(devices,now+60000,false)]){
   assert.ok(stale.accounts.every(a=>a.stale))
   assert.equal(stale.snapshot.items.length,2)
 }
})
