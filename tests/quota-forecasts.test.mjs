// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {stories} from '../src/shared/announcements.ts'
import {calendarIn} from '../src/shared/calendar.ts'
import {nextForecast,quotaForecasts,recoveredStories} from '../src/renderer/quota-forecasts.ts'
import {assess,defaults} from '../src/renderer/alerts.ts'

const now=Date.parse('2026-12-26T21:03:11-05:00')
const deadline=Date.parse('2026-12-27T19:00:00-05:00')
const regular=Date.parse('2027-01-02T17:56:54-05:00')
const week=Object.freeze({period:'hours',hours:168,reset:regular/1000,value:93})
const short=Object.freeze({period:'hours',hours:5,reset:now+14400000,value:32})
const meter=Object.freeze({id:'codex',rows:Object.freeze([short,week]),left:32,at:now-30000})
const feed={author:'thsottiaux',ids:['codex'],at:now}
const first={feed,text:'Codex weekly reset tomorrow by 4pm PST.',url:'one',date:now-3600000}
const reply=text=>({...first,url:'two',reference:'one',date:now-60000,text})
const project=(posts=[first],m=meter,time=now,zone='America/Toronto')=>
 quotaForecasts(m,'Codex',stories(posts),time,calendarIn(zone))

test('Toronto drops yesterday’s wait but keeps today’s round announced yesterday',()=>{
 const time=Date.parse('2026-12-27T08:44:12-05:00')
 const past={...first,date:now-86400000}
 const next={...first,url:'next',text:'A second Codex weekly reset tomorrow by 4pm PST.'}
 const reading={...meter,at:time-2000,rows:[{...week,value:89}]}
 const show=(posts,zone)=>project(posts.map(p=>({...p,feed:{...feed,at:time}})),reading,time,zone)
 assert.deepEqual(show([past,next]).map(e=>[e.state,e.at,e.original,e.row.value]),[['active',deadline,regular,89]])
 assert.deepEqual(show([past]),[])
 assert.equal(show([past],'UTC')[0].state,'waiting')
 const reported={...reply('Reset completed'),date:time-1000}
 assert.deepEqual(show([past,reported]),[])
 assert.equal(show([past,{...reported,text:'Correction: today by 4pm PST'}])[0].at,deadline)
})

test('Waiting ends at local midnight across year boundaries and short and long Toronto days',()=>{
 for(const [at,end] of [
   ['2026-12-31T23:59:55-05:00','2027-01-01T00:00:00-05:00'],
   ['2026-03-08T00:05:00-05:00','2026-03-09T00:00:00-04:00'],
   ['2026-11-01T00:05:00-04:00','2026-11-02T00:00:00-05:00']
 ]){
   const due=Date.parse(at),midnight=Date.parse(end)
   const check=time=>project([{...first,date:due-3600000,text:'Codex weekly reset in 1 hour.',
     feed:{...feed,at:time}}],{...meter,rows:[{...week,reset:due+5*86400000}],at:time},time)
   assert.equal(check(due)[0].state,'waiting')
   assert.equal(check(midnight-1)[0].state,'waiting')
   assert.deepEqual(check(midnight),[])
 }
})

test('Toronto deadline applies only to the matching weekly window and never changes raw readings or alerts',()=>{
 const before=assess([meter],defaults,{},now)
 const [event]=project()
 assert.equal(event.row,week)
 assert.equal(event.at,deadline)
 assert.equal(event.by,true)
 assert.equal(event.original,regular)
 assert.equal(event.state,'active')
 assert.equal(week.value,93)
 assert.equal(meter.left,32)
 assert.deepEqual(assess([meter],defaults,{},now),before)
 assert.equal(project([first],{...meter,id:'go'}).length,0)
 const go={...first,feed:{...feed,author:'opencode',ids:['go']},text:'OpenCode Go 5-hour reset in 2 hours.'}
 assert.equal(project([go],{...meter,id:'go'})[0].row,short)
 assert.equal(project([go]).length,0)
})

test('independent rounds keep their own deadlines, corrections and withdrawals',()=>{
 const second=reply('A second Codex weekly reset tomorrow by 5pm PST.')
 const both=project([first,second])
 assert.deepEqual(both.map(e=>e.at),[deadline,deadline+3600000])
 assert.equal(nextForecast(both),both[0])
 const elapsed=project([first,second].map(p=>({...p,feed:{...feed,at:deadline}})),{...meter,at:deadline},deadline+1000)
 assert.deepEqual(elapsed.map(e=>e.state),['waiting','active'])
 assert.equal(nextForecast(elapsed),elapsed[1])
 const update=text=>({...reply(text),url:'three',date:now-1000,reference:'two'})
 assert.deepEqual(project([first,second,update('Correction: 6pm PST')]).map(e=>e.at),[deadline,deadline+7200000])
 assert.deepEqual(project([first,second,update('Reset cancelled')]).map(e=>e.at),[deadline])
 const conflict={...first,text:'Codex weekly reset tomorrow by 6pm PST.',url:'unrelated'}
 assert.deepEqual(project([first,conflict]),[])
 const separate={...first,url:'short',text:'Codex 5-hour reset in 2 hours.'}
 assert.deepEqual(project([first,separate]).map(e=>e.row),[short,week])
})

test('reject stale, ambiguous, restricted and non-advancing forecasts',()=>{
 for(const overrides of [{at:now-60000},{at:now+1},{error:'failed'},{rows:[short]},{rows:[{...week,reset:deadline}]}]){
   assert.deepEqual(project([first],{...meter,...overrides}),[])
 }
 for(const patch of [{failed:true},{paused:true},{at:now-3600000},{at:now+1}]){
   assert.deepEqual(project([{...first,feed:{...feed,...patch}}]),[])
 }
 for(const text of ['Reset cancelled','Reset postponed','Correction: 7pm']){
   assert.deepEqual(project([first,reply(text)]),[])
 }
 assert.deepEqual(project([{...first,text:'Codex weekly reset for Pro tomorrow by 4pm PST.'}]),[])
})

test('neither expiry nor a completion post is a recovery reading',()=>{
 const check=(row,posts=[first],observed=deadline+1000)=>project(
   posts.map(p=>({...p,feed:{...feed,at:deadline}})),{...meter,rows:[row],at:observed},deadline+2000)
 assert.equal(check(week)[0].state,'waiting')
 assert.equal(check(week,[first,{...reply('Reset completed'),date:deadline}])[0].state,'reported')
 assert.equal(check({...week,value:100})[0].state,'recovered')
 assert.equal(check({...week,value:98,reset:deadline+168*3600000})[0].state,'recovered')
 assert.equal(check({...week,value:97})[0].state,'waiting')
 assert.deepEqual(check({...week,value:100},[first],deadline-1),[])
})

test('Toronto distinguishes the Dec 28 deadline from the next Codex cycle',()=>{
 const time=Date.parse('2026-12-28T18:56:29-05:00')
 const at=Date.parse('2026-12-28T18:55:45-05:00')
 const due=Date.parse('2026-12-28T19:00:00-05:00')
 const start=Date.parse('2026-12-28T18:36:27-05:00')
 const post={...first,date:Date.parse('2026-12-28T18:03:00-05:00'),feed:{...feed,at},
   text:"We thought about shipping some spyware, but instead we're going to stick to the script and ship a reset by 4pm PST. Enjoy."}
 const show=(cycle,article=post,value=99)=>project([article],{...meter,at,
   rows:[{...week,reset:cycle/1000+168*3600,value}]},time)
 assert.equal(stories([post])[0].plan.at,due)
 const [pending]=show(post.date-60000)
 assert.equal(pending?.state,'active')
 assert.equal(pending.by,true)
 assert.equal(pending.at,due)
 assert.equal(pending.original,post.date-60000+168*3600000)
 const [event]=show(start)
 assert.equal(event.state,'recovered')
 assert.equal(event.original,start+168*3600000)
 assert.ok(recoveredStories([event]).has(event.story))
 assert.equal(recoveredStories([pending]).size,0)
 const reading={...meter,at,rows:[event.row]}
 const second={...post,url:'second',date:post.date+1000,text:'Another Codex reset by 5pm PST.'}
 const rounds=project([post,second],reading,time)
 assert.deepEqual(rounds.map(e=>e.state),['recovered','active'])
 assert.equal(nextForecast(rounds).at,due+3600000)
 assert.deepEqual(project([post,{...second,text:'Codex reset by 5pm PST.'}],reading,time),[])
 const all={...post,text:'Reset all Codex limits by 4pm PST.'}
 const mixed=project([all],{...reading,rows:[event.row,{...short,reset:time+3600000}]},time)
 assert.deepEqual(mixed.map(e=>e.state),['recovered','active'])
 assert.equal(recoveredStories(mixed).size,0)
 assert.equal(project([post],reading,time+60000).length,0)
 assert.equal(project([post],{...reading,error:'failed'},time).length,0)
 assert.equal(show(start,post,100)[0]?.state,'recovered')
 assert.equal(show(at+1000)[0]?.state,'active')
 assert.equal(show(start,{...post,text:'Codex reset at 4pm PST.'})[0]?.state,'active')
 assert.equal(show(start,{...post,text:'Codex reset tomorrow by 4pm PST.'})[0]?.state,'active')
 for(const group of ['some Codex users','select accounts','eligible plans','certain regions','affected customers']){
   assert.deepEqual(show(start,{...post,text:'Codex reset for '+group+' by 4pm PST.'}),[])
 }
})
