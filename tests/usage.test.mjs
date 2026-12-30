// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {project,summary} from '../src/shared/desktop.ts'
import {historyError} from '../src/main/opencode-history.ts'
import {snapshot} from '../src/main/data.ts'
import {openCodeHistory} from '../src/main/discovery.ts'
import {usageTrend,syncUsage,usageAnalysis} from '../src/main/usage.ts'
import {parseCatalog} from '../src/main/catalog.ts'
import {meter} from '../src/main/adapters.ts'
import {combine,measure} from '../src/shared/usage.ts'
import {quotaPace} from '../src/renderer/quota-forecasts.ts'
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
  return {file,db,add,trend:(interval='daily',end=now)=>usageTrend(file,interval,catalog,end).buckets}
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

test('keep low quota alerts without a timestamp separate from timed resets',()=>{
  const rows=[{period:'weekly',value:5},{period:'daily',value:2,reset:'invalid'},...plan.rows]
  const {alerts}=check([{...plan,rows}])
  assert.deepEqual(alerts.map(({kind,period,reset})=>[kind,period,reset]),[
    ['quota','weekly',undefined],['quota','daily',undefined],['reset','hours',now+3600000]
  ])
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

test('include a reset at exactly 30 minutes but not a millisecond earlier',()=>{
  const options=preferences('{"resetAmount":30,"resetUnit":"minutes"}')
  const reset=now+30*60000
  const meter={...plan,rows:[{value:30,reset}]}
  const [alert]=check([meter],{},options).alerts
  assert.equal(alert.kind,'reset')
  assert.equal(alert.reset,reset)
  assert.deepEqual(check([{...meter,rows:[{value:30,reset:reset+1}]}],{},options).alerts,[])
  assert.deepEqual(check([meter],{},preferences('{"resetAmount":29,"resetUnit":"minutes"}')).alerts,[])
  assert.equal(check([meter],{},preferences('{"resetAmount":1,"resetUnit":"hours"}')).alerts.length,1)
  assert.deepEqual(check([meter],{[alert.key]:reset},defaults).alerts,[])
  assert.deepEqual(preferences(JSON.stringify(options)),options)
  for(const invalid of [{resetUnit:'seconds',resetAmount:30},{resetUnit:'minutes',resetAmount:0},{resetAmount:6},{resetUnit:'minutes',resetHours:12}]){
    assert.deepEqual(preferences(JSON.stringify(invalid)),defaults)
  }
})

test('use the saved reset lead time without overriding dismissals or low quota alerts',()=>{
  for(const resetHours of [undefined,0,-1,1.5,'6',null,Number.MAX_SAFE_INTEGER+1]){
    assert.deepEqual(preferences(JSON.stringify({resetHours})),defaults)
  }
  const six=preferences('{"resetHours":6}')
  assert.deepEqual(six,{...defaults,resetAmount:6,resetUnit:'hours'})
  const window={...plan,rows:[{value:8,reset:now+6*3600000}]}
  const alerts=check([window],{},six).alerts
  assert.deepEqual(alerts.map(a=>a.kind),['quota','reset'])
  const extended=preferences('{"resetHours":48}')
  assert.deepEqual(check([window],{[alerts[1].key]:alerts[1].reset},extended).alerts,[alerts[0]])
  window.rows[0].reset++
  assert.deepEqual(check([window],{},six).alerts.map(a=>a.kind),['quota'])
  window.rows[0].reset=now+48*3600000
  assert.deepEqual(check([window],{},extended).alerts.map(a=>a.kind),['quota','reset'])
  assert.deepEqual(check([window],{},{...extended,reset:false}).alerts.map(a=>a.kind),['quota'])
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

test('analytics groups local projects and compares equal calendar ranges across DST',t=>{
  const {file,db,add}=fixture(t)
  db.exec("ALTER TABLE session_v2 ADD COLUMN directory TEXT DEFAULT '/today'")
  const at=Date.parse('2026-03-10T12:00Z')
  const start=Date.parse('2026-03-04T05:00Z')
  const time={created:at-1200,completed:at}
  add(start)
  add(start-1)
  add(Date.parse('2026-02-25T04:59Z'))
  add(at,'deepseek','m',{time})
  add(at,'deepseek','m',{time:{created:at,completed:at-1}})
  add(at,'opencode-go')
  add(at+1)
  add(at,'openai','m',{},'s1','user')
  const local=[{session:{directory:'/other'},rows:[
    {kind:'assistant',at,provider:'openai',model:'m',tokens:[1,2,3,4,5]},
    {kind:'user',at}
  ]}]
  const {days,rows}=usageAnalysis(file,7,catalog,at,local,'America/New_York')
  assert.equal(days.length,7)
  assert.equal(days[0],'2026-03-04')
  assert.equal(days.at(-1),'2026-03-10')
  const prior=rows.filter(r=>!r.day)
  assert.equal(prior.length,1)
  assert.equal(prior[0].calls,1)
  assert.equal(prior[0].project,'')
  const total=measure(rows.filter(r=>r.day))
  assert.equal(total.calls,5)
  assert.equal(total.tokens,12000015)
  assert.equal(total.timed,1)
  assert.equal(total.elapsed,1200)
  assert.equal(total.subscription,1)
  assert.equal(total.catalogPrice,4)
  assert.equal(rows.find(r=>r.project==='/other').tokens,15)
  assert.equal(rows.find(r=>r.day===days.at(-1)&&r.provider==='deepseek').calls,2)
  assert.doesNotMatch(JSON.stringify(rows),/private fixture|s201/)
  assert.doesNotMatch(JSON.stringify(usageTrend(file,'daily',catalog,at,local)),/today|other/)
})

test('attribute repeated hours to the same local slot and weight cache reads by input volume',t=>{
  const {file,db,add}=fixture(t)
  db.exec("ALTER TABLE session_v2 ADD COLUMN directory TEXT")
  const call=(at,input,read)=>add(Date.parse(at),'openai','m',{tokens:{input,output:50,cache:{read,write:5}}})
  call('2026-10-25T05:00Z',10,100)
  call('2026-11-01T05:30Z',5,90)
  call('2026-11-01T06:30Z',15,0)
  add(Date.parse('2026-11-01T04:30Z'))
  const {rows,activity}=usageAnalysis(file,7,catalog,Date.parse('2026-11-01T08:00Z'),[],'America/New_York')
  const current=measure(rows.filter(r=>r.day&&r.provider==='openai'))
  assert.equal(current.inputVolume,120)
  assert.equal(current.cacheRead,90)
  const {day,hours}=activity.find(a=>a.provider==='openai')
  assert.equal(day,'2026-11-01')
  assert.equal(hours.length,24)
  assert.equal(hours[1],2)
  assert.equal(hours.reduce((sum,n)=>sum+n,0),2)
  assert.equal(activity.find(a=>a.provider==='deepseek').hours[0],1)
  assert.equal(activity.length,2)
})

test('keep local dates and providers separate for the same weekday and hour',t=>{
  const {file,db,add}=fixture(t)
  db.exec("ALTER TABLE session_v2 ADD COLUMN directory TEXT")
  const at=Date.parse('2026-12-29T23:00Z')
  for(const date of ['2026-11-24','2026-12-01','2026-12-08','2026-12-22','2026-12-29']){
    add(Date.parse(date+'T02:30Z'),'openai')
  }
  add(Date.parse('2026-12-08T02:10Z'),'openai','other')
  add(Date.parse('2026-12-08T02:50Z'),'deepseek')
  const local=[{session:{directory:'work'},rows:[at+1,Date.parse('2026-12-29T02:15Z')].map(time=>({
    kind:'assistant',provider:'openai',model:'m',at:time,tokens:[1,2,0,0,0]
  }))}]
  const {days,activity,rows}=usageAnalysis(file,30,catalog,at,local,'America/Toronto')
  const mondays=days.filter(day=>new Date(day).getUTCDay()===1)
  assert.deepEqual(mondays,['2026-11-30','2026-12-07','2026-12-14','2026-12-21','2026-12-28'])
  const counts=provider=>mondays.map(day=>activity.find(a=>a.day===day&&a.provider===provider)?.hours[21]??0)
  assert.deepEqual(counts('openai'),[1,2,0,1,2])
  assert.deepEqual(counts('deepseek'),[0,1,0,0,0])
  assert.equal(activity.flatMap(a=>a.hours).reduce((sum,n)=>sum+n,0),measure(rows.filter(r=>r.day)).calls)
  assert.ok(activity.every(a=>days.includes(a.day)))
  assert.doesNotMatch(JSON.stringify(activity),/private fixture|work|other/)
  const utc=usageAnalysis(file,30,catalog,at,local,'UTC')
  assert.ok(utc.activity.every(a=>new Date(a.day).getUTCDay()===2&&a.hours[2]>0))
})

test('leave the skipped spring hour empty and keep adjacent calls on the same date',t=>{
  const {file,db,add}=fixture(t)
  db.exec("ALTER TABLE session_v2 ADD COLUMN directory TEXT")
  for(const time of ['06:59','07:00'])add(Date.parse('2026-03-08T'+time+'Z'))
  const {activity}=usageAnalysis(file,90,catalog,Date.parse('2026-03-09T08:00Z'),[],'America/Toronto')
  assert.equal(activity.length,1)
  assert.equal(activity[0].day,'2026-03-08')
  assert.deepEqual(activity[0].hours.slice(1,4),[1,0,1])
})

test('aggregate single-day hours from calls without inventing prices',t=>{
  const {file,db,add}=fixture(t)
  db.exec("ALTER TABLE session_v2 ADD COLUMN directory TEXT")
  const at=Date.parse('2026-11-01T08:00Z')
  add(Date.parse('2026-11-01T05:30Z'),'openai','m',{cost:0})
  add(Date.parse('2026-11-01T06:30Z'),'openai','m',{cost:2})
  add(Date.parse('2026-11-01T07:30Z'),'opencode-go','m')
  const {rows,hourly}=usageAnalysis(file,1,catalog,at,[],'America/New_York')
  assert.deepEqual(hourly.map(r=>[r.provider,r.hour,r.calls,r.usd,r.recorded,r.subscription]),[
    ['openai',1,2,2,2,0],['opencode-go',2,1,0,0,1]])
  assert.deepEqual(measure(hourly),measure(rows.filter(r=>r.day)))
  assert.equal(usageAnalysis(file,7,catalog,at,[],'America/New_York').hourly.length,0)
})

test('quota pace needs a known, active window and enough elapsed time',()=>{
  const hour=3600000
  const row={period:'hours',hours:4,reset:now+2*hour,value:75}
  assert.deepEqual(quotaPace(row,now),{remaining:50})
  assert.deepEqual(quotaPace({...row,value:25},now),{exhausted:now+2*hour/3})
  for(const change of [{value:null},{value:0},{value:100},{period:'monthly'},{reset:now},{reset:now+4*hour}]){
    assert.equal(quotaPace({...row,...change},now),undefined)
  }
})

test('optional OpenCode stores distinguish absence, initialization and unreadable or incompatible data',t=>{
  const root=mkdtempSync(join(tmpdir(),'lens-optional-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const file=join(root,'opencode.db')
  const local=[{session:{id:'native',directory:'work',time_updated:now},
    rows:[{kind:'assistant',session:'native',provider:'openai',model:'qwen',at:now,tokens:[12,0,0,0,0]}]}]
  function check(error){
    for(const sessions of [[],local]){
      const tasks=snapshot(file,true,sessions)
      const analysis=usageAnalysis(file,7,{},now,sessions)
      const trend=usageTrend(file,'daily',{},now,sessions)
      for(const result of [tasks,analysis,trend])assert.equal(result.error,error)
      assert.equal(tasks.overview.calls,sessions.length)
      assert.equal(analysis.rows.length,sessions.length)
      assert.equal(trend.buckets.at(-1).groups.length,sessions.length)
      assert.equal(!!syncUsage(file,{},now,sessions),!error)
    }
  }
  check()
  assert.equal(existsSync(file),false)
  writeFileSync(file,'')
  check()
  assert.deepEqual(openCodeHistory(file),[])
  const db=new DatabaseSync(file)
  assert.equal(historyError(new Error('unrelated')),'historyFailed')
  db.exec('CREATE TABLE session(id); BEGIN EXCLUSIVE')
  check('dbError')
  db.exec('ROLLBACK')
  db.close()
  check('historySchema')
  writeFileSync(file,'unreadable')
  check('dbError')
})

test('flag malformed assistant data while retaining readable usage',t=>{
  const {file,db,add}=fixture(t)
  db.exec('ALTER TABLE session_v2 ADD COLUMN directory')
  add(now,'dashscope','qwen')
  add(now,'minimax-cn','MiniMax')
  db.prepare("INSERT INTO session_message VALUES('s1','assistant',?,?)").run(now,'{')
  const result=usageAnalysis(file,7,{},now)
  assert.equal(result.error,'invalidHistory')
  assert.deepEqual(result.rows.map(r=>r.provider).sort(),['dashscope','minimax-cn'])
  assert.equal(usageTrend(file,'daily',{},now).error,'invalidHistory')
  assert.equal(syncUsage(file,{},now,[]),undefined)
})
