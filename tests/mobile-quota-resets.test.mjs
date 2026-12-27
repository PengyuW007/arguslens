// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {decodePublicFeed} from '../src/mobile/intelligence/public.ts'
import {calendarIn} from '../src/shared/calendar.ts'
import {readings} from '../src/mobile/readings.ts'
import {subscriptions} from '../src/mobile/quota/aggregate.ts'
import {hour, ordered, status} from '../src/mobile/quota/mock.ts'
import {publicResets, resetSummary, withResets} from '../src/mobile/quota/resets.ts'

const deadline = Date.parse('2026-12-27T00:00Z')
const regular = Date.parse('2027-01-01T14:00Z')
const now = deadline - 1200000
const post = {url:'https://x.com/thsottiaux/status/2136595292728484104', reply:true,
  at:Date.parse('2026-12-25T22:49Z'), text:'A second reset for Codex tomorrow by 4pm PST.'}
const weekly = {...post, text:'Codex weekly reset tomorrow by 4pm PST.'}
const revise = text => ({...post, url:post.url.slice(0,-1)+'5', reference:post.url, at:now-1000, text})
function notices(posts, time=now, failed=false, offline=false) {
  const sources = Object.fromEntries(['OpenAI','Cursor','Gemini'].map(s=>[s,{checked:time,failed:false}]))
  return publicResets(time, decodePublicFeed({now:time, sources, items:[],
    resets:{checked:time, failed, posts}}), offline)
}
const week = {period:'hours', hours:168, value:32, reset:regular/1000}
const short = {period:'hours', hours:5, value:8, reset:now+hour}
const synced = {index:0, row:1, source:'thsottiaux', at:post.at, estimate:deadline, by:true}
function device(rows, forecasts=[], account='a', time=now) {
  return {device:account, platform:'Mac', received:time, payload:{collected:time, tasks:[], forecasts,
    meters:[{id:'codex', account, at:time, rows}]}}
}
function cards(devices, events=[], time=now, offline=false, zone='America/Toronto') {
  const {accounts} = readings(devices,time,offline,false)
  return subscriptions(accounts,time).map(a=>withResets(a,events,time,calendarIn(zone)))
}

test('Public and personal waits follow the selected midnight without reviving earlier revisions',()=>{
  const midnight = Date.parse('2026-12-27T00:00-05:00')
  const show = (time,posts,zone) => cards([device([week],[],'a',time)],notices(posts,time),time,false,zone)[0].windows[0]
  assert.equal(show(midnight-1,[weekly]).detail.state,'elapsed')
  assert.equal(show(midnight,[weekly]).detail,undefined)
  assert.equal(show(midnight,[weekly],'UTC').detail.state,'elapsed')
  const later = {...revise('A second Codex weekly reset tomorrow by 4pm PST.'),at:deadline+1000}
  assert.equal(show(midnight,[weekly,later]).detail.at,deadline+24*hour)
  assert.equal(show(midnight,[weekly,{...revise('Reset completed'),at:midnight}]).detail,undefined)
  const account = device([week],[{...synced,row:0,estimate:midnight-1000}],'a',midnight-2000)
  assert.equal(cards([account],[],midnight-1)[0].windows[0].detail.state,'elapsed')
  assert.equal(cards([account],[],midnight)[0].windows[0].detail,undefined)
})

test('The Toronto deadline leads the card without changing the January cycle, risk or percentage order',()=>{
  const zone = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto', month:'short', day:'numeric',
    hourCycle:'h23', hour:'numeric', minute:'numeric'})
  const [single] = cards([device([week])], notices([post]))
  assert.match(zone.format(single.windows[0].detail.at),/Dec.*26.*19:00/)
  assert.match(zone.format(single.windows[0].reset),/Jan.*1.*09:00/)
  const [codex] = cards([device([short,week],[synced])], notices([weekly]))
  const other = {...codex, poolId:'other', windows:[{...codex.windows[0],reset:now+1800000,remaining:20}]}
  const [first] = ordered([other,codex],now)
  assert.equal(first.poolId,'codex')
  assert.deepEqual(first.windows.map(w=>w.remaining),[32,8])
  const [target,untouched] = first.windows
  assert.equal(target.reset,regular)
  assert.equal(target.detail.at,deadline)
  assert.equal(target.detail.by,true)
  assert.equal(target.detail.notice.story.url,post.url)
  assert.equal(untouched.detail,undefined)
  assert.equal(status(first,untouched,now),'Low')
  assert.equal(ordered([other,codex],now,'Lowest % left')[0].windows[0],untouched)
  assert.equal(ordered([other,codex],deadline)[0].poolId,'other')
})

test('Personal matches stay on the newest device, account, pool and original row',()=>{
  const forecast = {...synced, source:'OpenAIDevs', by:false}
  const input = device([short,week],[forecast])
  input.payload.meters.push({...input.payload.meters[0],id:'go'})
  const [a,go,b] = cards([input, device([short,week],[],'b')])
  assert.equal(a.windows[1].detail.by,false)
  assert.equal(a.windows[1].detail.source,forecast.source)
  assert.equal(a.windows[0].detail,undefined)
  assert.ok([go,b].every(card=>card.windows.every(w=>!w.detail)))
  assert.equal(withResets(go,notices([weekly]),now,calendarIn('America/Toronto')).windows[1].detail,undefined)
  for (const list of [
    cards([input,device([week,short],[],'a',now+1)],[],now+1),
    cards([input],[],now,true), cards([input],[],now+60000),
    cards([device([short,week],[{...forecast,estimate:regular}])]),
  ]) assert.ok(list.every(card=>card.windows.every(w=>!w.detail)))
  const [late] = cards([device([short,week],[{...forecast,estimate:now+5000}])],[],now+5000)
  assert.equal(late.windows[1].detail.state,'elapsed')
})

test('Unscoped resets stop at the next window, and restrictions, unknown times and conflicts stay out',()=>{
  const matches = (posts, rows=[short,week]) =>
    cards([device(rows)],notices(posts))[0].windows.map(w=>w.detail?.state)
  assert.deepEqual(matches([post]),['active',undefined])
  assert.deepEqual(matches([post],[{...short,reset:deadline-1},week]),[undefined,undefined])
  assert.deepEqual(matches([weekly],[{...short,reset:undefined},week]),[undefined,'active'])
  const [aged] = cards([device([{...short,reset:now+1000},week])],notices([post]),now+2000)
  assert.ok(aged.windows.every(w=>!w.detail))
  for(const text of ['Codex Pro users get a reset tomorrow by 4pm PST.', 'Some Codex accounts reset tomorrow by 4pm PST.', 'Codex API reset tomorrow by 4pm PST.',
    'Codex reset tomorrow at 4pm.', 'Codex monthly reset tomorrow by 4pm PST.'])
    assert.deepEqual(matches([{...post,text}]),[undefined,undefined])
  const all = {...post,text:'All Codex limits reset tomorrow by 4pm PST.'}
  assert.deepEqual(matches([all]),['active','active'])
  assert.deepEqual(matches([weekly,{...revise('Another Codex weekly reset at 4:10pm PST.'),reference:undefined}]),
    [undefined,undefined])
})

test('Revisions replace the synced copy, stop stale clocks and distinguish reports from readings',()=>{
  const source = device([short,week],[synced])
  for (const [text,state] of [['Correction: 4:10pm PST','active'],['Cancelled','cancelled'],
    ['Reset postponed','unknown'],['Reset completed','reported']]) {
    const [card] = cards([source],notices([weekly,revise(text)]))
    const [,row] = card.windows
    assert.equal(row.detail.state,state)
    assert.equal(row.remaining,32)
    assert.equal(row.reset,regular)
    assert.equal(row.detail.by,false)
    assert.equal(row.detail.at,state==='active'?deadline+600000:undefined)
  }
  for(const offline of [false,true]) {
    const [card] = cards([source],notices([weekly],now,!offline,offline),now,offline)
    assert.equal(card.windows[1].detail.state,'cached')
    assert.equal(ordered([card],now)[0].windows[0].hours,5)
  }
  const [historical] = cards([device([week],[],'a',now-240000)],notices([weekly]))
  assert.equal(historical.windows[0].detail.at,deadline)
  assert.equal(status(historical,historical.windows[0],now),'Stale')
  const at = deadline+5000
  const after = row => cards([device([row],[],'a',at)],notices([weekly],at),at)[0].windows[0]
  assert.equal(after(week).detail.state,'elapsed')
  assert.equal(after({...week,value:100}).detail,undefined)
  assert.equal(after({...week,reset:deadline+168*hour}).detail,undefined)
  assert.equal(after({...week,reset:deadline}).detail,undefined)
})

test('Count distinct providers, order by forecast and dismiss all current phases together',()=>{
  const events = notices([weekly])
  const source = device([short,week],[synced])
  source.payload.meters.push({id:'go', at:now, rows:[short,week]})
  source.payload.forecasts.push(
    {...synced,index:1,row:0,source:'opencode',estimate:now+600000},
    {...synced,index:1,row:1,source:'opencode',estimate:now+hour})
  const accounts = cards([source,device([week],[],'other')],events)
  const summary = resetSummary(accounts,events,now,[])
  assert.deepEqual(summary.providers.map(({provider,at,by})=>[provider,at,by]),[
    ['OpenCode Go',now+600000,true],['Codex',deadline,true]
  ])
  assert.equal(summary.keys.length,3)
  assert.equal(summary.phase,'due')
  assert.equal(resetSummary(accounts.toReversed(),events,now,summary.keys),undefined)
  assert.equal(resetSummary(cards([source]),[],now,summary.keys),undefined)
  assert.equal(resetSummary([],events,now,summary.keys),undefined)
  assert.equal(resetSummary([],events,now,[]).providers[0].at,deadline)
  const changed = notices([weekly,revise('Correction: 4:10pm PST')])
  const revised = resetSummary(cards([source],changed),changed,now,summary.keys)
  assert.deepEqual(revised.providers.map(({provider,at,by})=>[provider,at,by]),[['Codex',deadline+600000,false]])
  const cancelled = notices([weekly,revise('Cancelled')])
  const update = resetSummary(cards([device([week])],cancelled),cancelled,now,[])
  assert.equal(update.changed,true)
  assert.equal('at' in update.providers[0],false)
  assert.equal(resetSummary([],[],now,[]),undefined)
})

test('A dismissed forecast returns for the final half hour without reviving expired events',()=>{
  const early = deadline - hour
  const events = notices([weekly],early)
  const initial = resetSummary([],events,early,[])
  assert.equal(initial.phase,'news')
  assert.equal(resetSummary([],events,early+1,initial.keys),undefined)
  assert.equal(resetSummary([],events,deadline-1800000,initial.keys).phase,'due')
  assert.equal(resetSummary([],events,deadline,initial.keys),undefined)
})

test('Provider jumps follow the earliest pending match across accounts and sort orders',()=>{
  const earlier = {...synced, source:'opencode', row:0, estimate:now+600000}
  const later = {...earlier, estimate:now+900000}
  const go = (id,forecast,value) => {
    const input = device([{...short,value}],[forecast],id)
    input.payload.meters[0].id = 'go'
    return input
  }
  const events = notices([weekly])
  const accounts = cards([go('a',later,3),go('b',earlier,60),device([short]),device([week],[],'weekly')],events)
  for (const sort of ['Soonest reset','Lowest % left']) {
    const list = ordered(accounts,now,sort)
    const [goRow,codex] = resetSummary(list,events,now,[]).providers
    assert.equal(goRow.account.accountId,'go:b')
    assert.equal(goRow.at,earlier.estimate)
    assert.equal(codex.account.accountId,'codex:weekly')
    assert.equal(codex.at,deadline)
    const seen = resetSummary([goRow.account],[],now,[]).keys
    const [remaining] = resetSummary(list,events,now,seen).providers
    assert.equal(remaining.account.accountId,'go:a')
    assert.equal(remaining.at,later.estimate)
  }
  assert.equal(resetSummary([],events,now,[]).providers[0].account,undefined)
})
