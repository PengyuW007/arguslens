// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {snapshot,meter,todayWindow} from '../src/main/data.ts'
import {revealAncestors,savedBranches,sessionList,sessionStatus,sessionTree,taskUsage} from '../src/shared/task.ts'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {directory,monitors,connectionState,keyChange} from '../src/shared/connections.ts'
import {accountState} from '../src/renderer/quota-view.ts'
import {discover} from '../src/main/discovery.ts'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
const path=join(mkdtempSync(join(tmpdir(),'lens-')),'test.db'),db=new DatabaseSync(path)
db.exec(`CREATE TABLE session_v2(id,parent_id,title,directory,time_busy,time_idle,idle_outcome,time_updated);
CREATE TABLE session_message(id,session_id,type,time_created,data,seq);
CREATE TABLE session_part(session_id,message_id,time_created,data,type);`)
assert.deepEqual(snapshot(path,true).overview,{count:0,calls:0,totals:[0,0,0,0,0],distribution:[]})
db.exec(`INSERT INTO session_v2 VALUES('a',null,'test','',2,12,'succeeded',0);
INSERT INTO session_message VALUES('u','a','user',0,'{}',0),('m','a','assistant',1,'{"finish":"tool-calls","tokens":{"input":2,"cache":{"read":5}}}',1),
('idle','a','idle',12,'{"outcome":"succeeded","finish":"stop"}',12);`)
db.exec(`INSERT INTO session_message VALUES('u2','a','user',2,'{}',2);
INSERT INTO session_v2 VALUES('b','a','child','',0,0,null,1);
INSERT INTO session_part VALUES('a','m6',6,'{"name":"task","state":{"metadata":{"sessionID":"b"}}}','tool');`)
const insert=db.prepare('INSERT INTO session_message VALUES(?,?,?,?,?,?)')
const message=(seq,providerID,variant,kind='assistant',session='a')=>{
 const data={model:{providerID,id:'shared-model',variant},tokens:{input:10,output:5,reasoning:3,cache:{read:7,write:1}}}
 insert.run('m'+seq,session,kind,seq,JSON.stringify(data),seq)
}
message(3,'go','low')
message(4,'go','medium')
message(5,'other','low')
message(6,'go','low')
message(7,'go',undefined)
message(8,'go','high','model-switched')
message(9,'go','high','assistant','b')
db.exec(`WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<198)
 INSERT INTO session_v2 SELECT 'old'||x,null,'older','',0,0,null,-x FROM n;`)
const atLimit=snapshot(path,true)
assert.equal(atLimit.rows.find(row=>row.at===1).missingWrite,true)
assert.equal(atLimit.rows.find(row=>row.at===3).missingWrite,false)
assert.equal(atLimit.overview.count,200)
assert.equal(atLimit.overview.calls,7)
assert.deepEqual(atLimit.overview.totals,[62,30,18,47,6])
assert.equal(atLimit.overview.distribution.reduce((n,g)=>n+g.count,0),7)
db.exec("INSERT INTO session_v2 VALUES('old199',null,'oldest','',0,0,null,-199)")
message(10,'go','low','assistant','old199')
message(11,'go','high','assistant','missing-session')
db.close()
// A date-scoped query includes older sessions and ignores orphaned records.
const range={start:9,through:11,days:1,zone:'UTC',day:'1970-01-01'}
const scoped=snapshot(path,range,[{session:{id:'native'},rows:[8,9,12].map(at=>({
  session:'native',kind:'assistant',at,provider:'openai',model:'m',tokens:[1,2,3,4,5]
}))}])
assert.deepEqual(scoped.sessions.map(s=>s.id).sort(),['b','native','old199'])
assert.deepEqual(scoped.rows.map(r=>r.at).sort((a,b)=>a-b),[9,9,10])
const config=dirname(path)
writeFileSync(join(config,'opencode.jsonc'),`{// Local declarations
 "provider":{"opencode-go":{"models":{"shared-model":{},"unused":{}},"options":{"apiKey":"synthetic"}},
 "custom":{"models":{}},"other":{"models":{"shared-model":{}}},},
}`)
writeFileSync(join(config,'opencode.json'),'{')
const discovery=discover(path,config,[{provider:'other',model:'shared-model',settings:{token:'synthetic'}}])
assert.deepEqual(discovery.warnings,['opencode.json'])
assert.equal(JSON.stringify(discovery).includes('synthetic'),false)
assert.equal(discovery.history.length,2)
const providers=directory(discovery)
const lookup=id=>providers.find(p=>p.provider===id)
assert.deepEqual([...lookup('opencode-go').models.keys()],['shared-model','unused'])
assert.equal(lookup('custom').monitor,undefined)
assert.equal(lookup('anthropic').sources.size,0)
assert.equal(lookup('other').models.size,1)
assert.equal(lookup('other').sources.size,3)
assert.equal(accountState(monitors.find(m=>m.id==='harness'),false,undefined,false),'providerDirectory')
const clientMonitor=monitors.find(m=>m.id==='claude-code')
assert.equal(accountState(clientMonitor,false,undefined,false),'providerDirectory')
assert.equal(accountState(clientMonitor,false,undefined,true),'pendingCheck')
assert.equal(accountState(clientMonitor,false,{notice:'statusLineWaiting'},false),'pendingCheck')
assert.equal(accountState(clientMonitor,false,{error:'clientSignedOut'},true),'checkFailed')
assert.equal(connectionState(undefined,true,{rows:[{}]}),'detectedOnly')
assert.equal(connectionState(monitors[0],false,{rows:[{}]}),'canConnect')
assert.equal(connectionState(monitors[0],true,{}),'pendingCheck')
assert.equal(connectionState(monitors[0],true,{error:'checkKey'}),'checkFailed')
assert.equal(connectionState(monitors[1],false,{rows:[{}]}),'connected')
assert.deepEqual(keyChange({id:'go',key:' test '}),{id:'go',key:'test'})
assert.deepEqual(keyChange({id:'deepseek',remove:true}),{id:'deepseek',remove:true})
for(const input of [{id:'codex',key:'a'},{id:'other',remove:true},{id:'go',key:' '},{id:'go',key:'x',remove:true},null]){
 assert.equal(keyChange(input),undefined)
}
const window=todayWindow('America/New_York',Date.parse('2026-11-01T23:00Z'))
assert.equal(window.start,Date.parse('2026-11-01T04:00Z'))
assert.equal(window.day,'2026-11-01')
const today=snapshot(path,{...window,start:9,through:10},[{session:{id:'native',time_updated:20},
 rows:[8,9,10,11].map(at=>({session:'native',kind:'assistant',at,tokens:[1,2,3,4,5]}))}])
assert.equal(today.overview.count,3)
assert.equal(today.overview.calls,4)
assert.deepEqual(today.overview.totals,[22,14,12,22,12])
assert.ok(!today.rows.some(row=>row.session==='old199'))
assert.ok(today.rows.some(row=>row.at===1))
const globalView=snapshot(path,true)
assert.equal(globalView.sessions.length,200)
assert.ok(!globalView.rows.some(row=>row.session==='old199'))
assert.equal(globalView.overview.count,201)
assert.equal(globalView.overview.calls,8)
assert.deepEqual(globalView.overview.totals,[72,35,21,54,7])
assert.equal(globalView.overview.distribution[0].count,3)
assert.equal(globalView.overview.distribution.reduce((n,g)=>n+g.count,0),8)
const {sessions,rows}=snapshot(path)
const row=rows[1]
assert.equal(row.turn,'u')
assert.equal(row.status,'tool-calls')
assert.equal(rows.find(r=>r.kind==='idle').status,'succeeded')
assert.equal(sessionStatus(sessions.find(s=>s.id==='a')),'succeeded')
assert.equal(sessionStatus({time_busy:3,time_idle:2,idle_outcome:'failed'}),'running')
assert.equal(sessionStatus({time_busy:3,time_idle:null}),'running')
assert.equal(sessionStatus({time_busy:null,time_idle:null}),'idle')
for(const outcome of ['failed','interrupted','succeeded']){
 assert.equal(sessionStatus({time_busy:2,time_idle:2,idle_outcome:outcome}),outcome)
}
for(const outcome of ['running','stop','constructor','future-result']){
 assert.equal(sessionStatus({time_busy:1,time_idle:2,idle_outcome:outcome}),'unknown')
}
assert.deepEqual(row.tokens,[2,0,0,5,0])
assert.deepEqual(sessionTree(sessions).slice(0,2).map(({session,depth})=>[session.id,depth]),[['a',0],['b',1]])
assert.equal(sessionTree([sessions[0]])[0].depth,0)
const nested=[{id:'c',parent_id:'b'},{id:'b',parent_id:'a'},{id:'a'},{id:'d'}]
const folded=new Set(['a','b','d'])
const visible=(items,closed)=>sessionTree(items,closed).map(({session})=>session.id)
assert.deepEqual(visible(nested,folded),['a','d'])
assert.deepEqual(visible([...nested].reverse(),folded),['d','a'])
assert.deepEqual(visible(nested.slice(0,2)),['b','c'])
assert.deepEqual(sessionTree(nested).map(x=>x.hasChildren),[true,true,false,false])
assert.deepEqual(visible(nested,revealAncestors(nested,'b',folded)),['a','b','d'])
assert.deepEqual(revealAncestors(nested,'c',folded),new Set(['d']))
assert.deepEqual(folded,new Set(['a','b','d']))
for(const raw of [null,'{','null','{}','"a"'])assert.equal(savedBranches(raw).size,0)
const partial=savedBranches('["b","b",null,42,""]')
assert.deepEqual(partial,new Set(['b']))
assert.equal(sessionList([],partial).hasBranches,false)
assert.equal(sessionList([nested[0]],partial).hasBranches,false)
assert.equal(sessionList(nested,partial).anyOpen,true)
const closed=sessionList(nested,partial).toggleAll()
assert.deepEqual(closed,new Set(['a','b']))
const restored=sessionList(nested,savedBranches(JSON.stringify([...closed])))
assert.equal(restored.hasBranches,true)
assert.equal(restored.anyOpen,false)
assert.deepEqual(restored.rows.map(row=>row.session.id),['a','d'])
assert.deepEqual(restored.toggleAll(),new Set())
assert.equal(sessionList(nested,new Set(['a'])).anyOpen,false)
assert.deepEqual(sessionList(nested.slice(0,2),new Set()).toggleAll(),new Set(['b']))
const cycle=[{id:'a',parent_id:'b'},{id:'b',parent_id:'a'}]
assert.deepEqual(visible(cycle,folded),['a'])
assert.deepEqual(visible(cycle,revealAncestors(cycle,'b',folded)),['a','b'])
assert.equal(rows.find(r=>r.kind==='delegate').child,'b')
// Planned routes must never inflate the totals, even if mixed into timeline rows.
rows.push({session:'a',turn:'u2',kind:'route',model:'planned',tokens:[100]})
const all=taskUsage(rows,'a','')
assert.equal(all.calls,6)
assert.equal(all.distribution.reduce((sum,g)=>sum+g.totalTokens,0),137)
assert.deepEqual(all.totals,[52,25,15,40,5])
assert.equal(all.distribution.reduce((sum,group)=>sum+group.count,0),all.calls)
assert.ok(all.distribution.some(group=>!group.model && !group.variant && group.count===1))
const second=taskUsage(rows,'a','u2')
assert.equal(second.calls,5)
assert.equal(second.sessionCalls,6)
assert.deepEqual(second.totals,[50,25,15,35,5])
assert.deepEqual(second.distribution,[
 {provider:'go',model:'shared-model',variant:'low',count:2,totalTokens:52},
 {provider:'go',model:'shared-model',variant:'medium',count:1,totalTokens:26},
 {provider:'other',model:'shared-model',variant:'low',count:1,totalTokens:26},
 {provider:'go',model:'shared-model',variant:'',count:1,totalTokens:26}
])
assert.equal(taskUsage(rows,'b','').calls,1)
assert.deepEqual(taskUsage(rows,undefined,'').totals,[0,0,0,0,0])
assert.deepEqual(taskUsage(rows,'a','missing').distribution,[])
const models=taskUsage([row,{...row,model:'another-model'}],'a','')
assert.equal(models.distribution.length,2)
const v={percent:12,status:'ok'}
const go=meter('go',{usage:{rolling:v,weekly:v,monthly:{...v,percent:99}}})
assert.equal(go.left,1)
assert.deepEqual(go.rows.map(row=>row.period),['hours','weekly','monthly'])
for(const [windowDurationMins,title] of [[60,'1 hour'],[300,'5 hours'],[undefined,'subscription']]){
 const codex=meter('codex',{rateLimits:{primary:{usedPercent:10,windowDurationMins}}})
 assert.equal(codex.rows[0].period,windowDurationMins?'hours':'subscription')
 assert.equal(codex.rows[0].hours,windowDurationMins?windowDurationMins/60:undefined)
}
const balance=meter('deepseek',{balance_infos:[{currency:'USD',total_balance:'3',topped_up_balance:'1',granted_balance:'2'}]})
assert.equal(balance.rows[0].paid,'1')
assert.equal(balance.rows[0].bonus,'2')
assert.throws(()=>meter('go',{}))
assert.equal(meter('codex',{rateLimits:{primary:{usedPercent:100}}}).left,0)
assert.equal(meter('deepseek',{balance_infos:[{total_balance:'0'}]}).left,false)
console.log('Database and quota fixtures passed')
