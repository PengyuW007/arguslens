// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {project,summary} from '../src/shared/desktop.ts'
import {usageTrend,syncUsage} from '../src/main/usage.ts'
import {parseCatalog} from '../src/main/catalog.ts'
import {meter} from '../src/main/adapters.ts'
import {combine} from '../src/shared/usage.ts'
import {assess,defaults,preferences} from '../src/renderer/alerts.ts'

const now=new Date(2026,0,5,12).getTime()
const midnight=new Date(2026,0,5).getTime()
const tokens={input:1e6,output:2e6}
const model={id:'m',cost:{input:1,output:2,cache_read:0.1,cache_write:0.3}}
const catalog=parseCatalog(Object.fromEntries(['deepseek','openai','opencode-go'].map(id=>[id,{
  id,models:{m:model,partial:{id:'partial',cost:{input:0,output:0,cache_write:-1}}}
}])))

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'lens-usage-'))
  const file=join(root,'history.db')
  const db=new DatabaseSync(file)
  t.after(()=>{db.close();rmSync(root,{recursive:true})})
  db.exec(`CREATE TABLE session_v2(id TEXT PRIMARY KEY);
    CREATE TABLE session_message(session_id,type,time_created,data);
    WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<201)
    INSERT INTO session_v2 SELECT 's'||x FROM n`)
  const insert=db.prepare('INSERT INTO session_message VALUES(?,?,?,?)')
  function add(at,providerID='deepseek',id='m',extra={},session='s201',type='assistant'){
    insert.run(session,type,at,JSON.stringify({text:'private fixture',model:{providerID,id},tokens,...extra}))
  }
  return {file,add,trend:(interval='daily',end=now)=>usageTrend(file,interval,catalog,end).buckets}
}

test('use local calendar boundaries, include older sessions and omit orphan, planned and future calls',t=>{
  const {add,trend}=fixture(t)
  for(const at of [midnight-1,midnight,now,now+1,null,new Date(2025,11,31,23,59).getTime(),new Date(2026,0,1).getTime()])add(at)
  add(now,'deepseek','m',{},'missing')
  add(now,'deepseek','m',{},'s1','model-switched')
  add(now,'unknown')
  add(now,null)
  const counts=period=>trend(period).map(b=>combine(b.groups).calls)
  assert.deepEqual(counts('daily'),[0,0,1,1,0,0,1,2])
  assert.deepEqual(counts('weekly').slice(-2),[3,2])
  assert.deepEqual(counts('monthly').slice(-2),[1,4])
  assert.equal(trend('weekly').at(-1).start,midnight)
  assert.equal(trend('monthly').at(-1).start,new Date(2026,0,1).getTime())
  assert.doesNotMatch(JSON.stringify(trend()),/private fixture|s201/)
})

test('preserve midnight boundaries through a leap day and daylight saving changes',t=>{
  const {add,trend}=fixture(t)
  const prior=process.env.TZ
  try{
    process.env.TZ='America/New_York'
    for(const [month,day,hours] of [[1,29,24],[2,10,23],[10,3,25]]){
      const start=new Date(2024,month,day).getTime()
      const end=new Date(2024,month,day+1).getTime()
      add(start-1);add(start);add(end-1);add(end)
      const days=trend('daily',end)
      assert.equal(days.at(-2).start,start)
      assert.equal(end-start,hours*3600000)
      assert.deepEqual(days.slice(-3).map(b=>combine(b.groups).calls),[1,2,1])
    }
  }finally{if(prior===undefined)delete process.env.TZ;else process.env.TZ=prior}
})

test('price once, keep subscription traffic and shared provider history separate across models',t=>{
  const {add,trend}=fixture(t)
  add(now,'deepseek','m',{cost:7})
  add(now,'deepseek','m',{tokens:{...tokens,reasoning:1e6,cache:{read:1e6,write:1e6}}})
  add(now,'deepseek','partial')
  add(now,'deepseek','partial',{tokens:{...tokens,cache:{write:10}}})
  add(now,'deepseek','other',{cost:0})
  add(now,'openai','m',{cost:0})
  add(now,'openai','m')
  add(now,'openai','other',{cost:4})
  add(now,'opencode-go','m',{cost:9})
  add(now,'opencode-go','another')
  add(now,'openrouter','deepseek/m')
  const groups=trend().at(-1).groups
  const find=id=>groups.find(g=>g.provider===id)
  assert.equal(groups.length,4)
  assert.deepEqual(combine(groups),{calls:11,tokens:36e6+10,recorded:4,catalogPrice:3,usd:23.4,subscription:2,unpriced:2})
  assert.equal(find('deepseek').models.length,3)
  assert.ok(Math.abs(find('deepseek').usd-14.4)<1e-12)
  assert.equal(find('openai').calls,3)
  assert.equal(find('openai').usd,9)
  assert.equal(find('openai').catalogPrice,1)
  assert.equal(find('openai').recorded,2)
  assert.equal(find('opencode-go').subscription,2)
  assert.equal(find('openrouter').unpriced,1)
})

test('reject incomplete or invalid costs and counts without dropping calls or truncating totals',t=>{
  const {add,trend}=fixture(t)
  for(const extra of [{cost:-1},{cost:'1'},{tokens:null},{tokens:{input:2}},{tokens:{...tokens,output:-1}}])add(now,'deepseek','m',extra)
  add(now,'deepseek',null)
  for(let i=25;i>0;i--)add(now-i)
  const [group]=trend().at(-1).groups
  assert.equal(group.calls,31)
  assert.equal(group.unpriced,6)
  assert.equal(group.usd,125)
  assert.equal(group.recent.length,20)
  assert.equal(group.recent.at(-1).at,now-14)
})

const balance={id:'deepseek',at:now,rows:[{currency:'USD',value:'5'},{currency:'CNY',value:20}]}
const plan={id:'codex',at:now,rows:[{period:'hours',hours:5,value:20,reset:now/1000+3600}]}
const check=(meters,muted={},options=defaults)=>assess(meters,options,muted,now)
test('check real balances per currency, ignore key caps, stale data and incomplete readings',()=>{
  const router={id:'openrouter',at:now,...meter('openrouter',{data:{limit:5,limit_remaining:0,limit_reset:null,usage:5}})}
  const team={id:'vercel',at:now,...meter('vercel',{balance:'0.5',total_used:'200'})}
  assert.equal(check([team]).alerts[0].value,0.5)
  assert.deepEqual(check([balance,router]).alerts.map(a=>a.currency),['USD','CNY'])
  assert.equal(check([{...router,account:{balance:-1}}]).alerts.length,1)
  assert.equal(check([{...router,creditError:'permissionDenied',account:{balance:0}}]).alerts.length,0)
  for(const extra of [{at:now+1},{at:now-60000},{at:null},{error:'checkKey'},{id:'unknown'}]){
    assert.deepEqual(check([{...balance,...extra},{...plan,...extra}]).alerts,[])
  }
  for(const value of [null,'',false,' ','0 USD','oops',Infinity]){
    assert.deepEqual(check([{...balance,rows:[{currency:'USD',value}]}]).alerts,[])
  }
  assert.equal(check([balance],{},preferences('{"USD":4,"CNY":10}')).alerts.length,0)
  assert.equal(check([balance,plan],{},preferences('{"balance":false,"reset":false}')).alerts.length,0)
  assert.deepEqual(preferences('{"USD":-1,"CNY":null,"balance":"false"}'),defaults)
})

test('deduplicate active alerts, preserve dismissals across errors and rearm on recovery or a new window',()=>{
  const {alerts}=check([balance,plan,plan])
  assert.equal(alerts.length,3)
  const muted=Object.fromEntries(alerts.map(a=>[a.key,a.reset??Number.MAX_SAFE_INTEGER]))
  assert.equal(check([balance,plan],muted).alerts.length,0)
  assert.deepEqual(check([{...balance,error:'checkKey'},plan],muted).muted,muted)
  const recovered=check([{...balance,rows:[{currency:'USD',value:6}]},plan],muted)
  assert.deepEqual(check([balance,plan],recovered.muted).alerts.map(a=>a.currency),['USD'])
  assert.deepEqual(check([],muted).muted,{})
  const reset=now+2000
  for(const value of [reset,new Date(reset).toISOString(),reset/1000]){
    const next={...plan,rows:[{...plan.rows[0],reset:value}]}
    assert.equal(check([balance,next],muted).alerts[0].reset,reset)
  }
  for(const extra of [{reset:now},{reset:now-1},{reset:null},{reset:now+86400001},{value:null},{value:100}]){
    assert.equal(check([{...plan,rows:[{...plan.rows[0],...extra}]}]).alerts.length,0)
  }
})

test('check quota independently and include exactly 24 hours for used windows',()=>{
  const low={...plan,rows:[{period:'weekly',value:10,reset:now+86400000}]}
  const {alerts}=check([low])
  assert.deepEqual(alerts.map(a=>a.kind),['quota','reset'])
  const muted={[alerts[0].key]:alerts[0].reset}
  assert.deepEqual(check([low],muted).alerts.map(a=>a.kind),['reset'])
  assert.deepEqual(check([low],{},preferences('{"quota":false}')).alerts.map(a=>a.kind),['reset'])
  assert.deepEqual(check([low],{},preferences('{"percent":9,"reset":false}')).alerts,[])
  assert.deepEqual(check([{...plan,rows:[{value:0}]}]).alerts.map(a=>a.kind),['quota'])
  assert.deepEqual(check([{...low,rows:[{...low.rows[0],value:100}]}],muted).muted,{})
})

test('Account costs regroup the same synced SQLite history at each viewer midnight',t=>{
  const {file,add}=fixture(t)
  const through=Date.parse('2026-12-25T01:00Z')
  const day=Math.floor(through/86400000)
  const times=['2026-12-24T15:59:59.999Z','2026-12-24T16:00Z','2026-12-24T18:15Z','2026-12-24T18:30Z','2026-12-25T00:00Z']
  times.forEach((time,i)=>add(Date.parse(time),'deepseek','m',{cost:2**i}))
  add(through+1)
  add(through-27*3600000)
  const costs=syncUsage(file,catalog,through,[])
  assert.equal(costs.groups.length,5)
  assert.doesNotMatch(JSON.stringify(costs),/private fixture|s201|model|recent/)
  const payload=project([],[],day,costs)
  assert.deepEqual(payload.usage,[{hour:0,provider:'deepseek',calls:1,tokens:3e6,usd:16}])
  const data=['Mac','Windows'].map(device=>({device,platform:device,payload}))
  for(const [zone,calls,usd] of [
    ['UTC',1,16],['Asia/Shanghai',4,30],['Asia/Kolkata',2,24],['Asia/Kathmandu',3,28],['America/New_York',5,31]
  ]){
    const result=summary(data,through,zone)
    assert.deepEqual(result.gaps,[])
    assert.equal(result.stale,false)
    assert.deepEqual(result.usage,[{provider:'deepseek',calls,tokens:calls*3e6,usd}],zone)
    assert.deepEqual(result.usage,summary(data.slice(1),through,zone).usage)
    const trend=usageTrend(file,'daily',catalog,through,[],zone).buckets.at(-1)
    assert.equal(result.start,trend.start)
    assert.equal(trend.groups[0].usd,usd)
  }
  assert.deepEqual(summary(data,Date.parse('2026-12-25T16:00Z'),'Asia/Shanghai').usage,[])
})

test('Account costs retain both repeated hours and all calls on 23 and 25 hour days',t=>{
  const {file,add}=fixture(t)
  for(const [midnight,hours] of [['2026-03-08T05:00Z',23],['2026-11-01T04:00Z',25]]){
    const start=Date.parse(midnight)
    const through=start+hours*3600000-1
    add(start-1)
    for(let i=0;i<hours;i++)add(start+i*3600000)
    add(through+1)
    const payload=project([],[],Math.floor(through/86400000),syncUsage(file,catalog,through,[]))
    const result=summary([{device:'Mac',platform:'Mac',payload}],through,'America/New_York')
    assert.equal(result.start,start)
    assert.equal(result.usage[0].calls,hours)
    assert.equal(result.usage[0].usd,hours*5)
    assert.deepEqual(result.gaps,[])
  }
})
