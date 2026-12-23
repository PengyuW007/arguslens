import {snapshot,meter} from './data.ts'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const path=join(mkdtempSync(join(tmpdir(),'lens-')),'test.db'),db=new DatabaseSync(path)
db.exec(`CREATE TABLE session_v2(id,parent_id,title,directory,time_busy,time_idle,idle_outcome,time_updated);
CREATE TABLE session_message(id,session_id,type,time_created,data,seq);
CREATE TABLE session_part(session_id,message_id,time_created,data,type);
INSERT INTO session_v2 VALUES('a',null,'test','',0,0,null,0);
INSERT INTO session_message VALUES('u','a','user',0,'{}',0),('m','a','assistant',1,'{"tokens":{"input":2,"cache":{"read":5}}}',1);`)
db.close()
const row=snapshot(path).rows[1]
assert.equal(row.turn,'u')
assert.deepEqual(row.tokens,[2,0,0,5,0])
const v={percent:12,status:'ok'}
const go=meter('go',{usage:{rolling:v,weekly:v,monthly:{...v,percent:99}}})
assert.equal(go.left,1)
assert.deepEqual(go.rows.map(row=>row.period),['hours','weekly','monthly'])
for(const [windowDurationMins,title] of [[60,'1 hour'],[300,'5 hours'],[undefined,'Subscription']]){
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