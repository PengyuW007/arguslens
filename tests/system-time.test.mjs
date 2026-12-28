// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {display} from '../src/renderer/display.ts'
import {historyWindow, hourSlot, localDay, validZone} from '../src/shared/calendar.ts'
import {formatters} from '../src/shared/i18n.ts'
import {syncUsage,usageTrend} from '../src/main/usage.ts'
import {initialFilters, matchesFilters, dateError} from '../src/mobile/intelligence/filters.ts'
import {usageDates} from '../src/mobile/usage/data.ts'

test('Desktop compact times keep cross-day dates, call seconds and distinct offsets in a repeated hour', () => {
  const zone = 'America/New_York'
  const early = Date.parse('2026-11-01T05:30:07Z')
  const late = Date.parse('2026-11-01T06:30:07Z')
  for (const lang of ['en', 'zh']) {
    const ui = display(lang, {zone, day:'2026-11-01'})
    assert.equal(ui.eventTime(early), ui.eventTime(late))
    assert.equal(ui.taskTime(early), '01:30:07')
    assert.doesNotMatch(ui.eventTime(early), /:07/)
    assert.match(ui.fullTime(early), /GMT-4.*America\/New_York/)
    assert.match(ui.fullTime(late), /GMT-5.*America\/New_York/)
    const repeated = ui.periodTime(early, late)
    assert.match(repeated, /GMT-4.*GMT-5/)
    assert.equal(repeated.split(zone).length, 2)
    assert.doesNotMatch(ui.periodTime(early, early+30000), /GMT-4.*GMT-4/)
    assert.equal(ui.eventTime(1e17), '—')
    const prior = Date.parse('2026-11-01T03:59:59Z')
    assert.ok(ui.eventTime(prior).includes(ui.shortDate(prior)))
    assert.equal(ui.taskTime(prior), '10/31 23:59:59')
    assert.equal(ui.taskTime(Date.parse('2026-11-01T04:00Z')), '00:00:00')
    assert.match(ui.taskTime(Date.parse('2025-10-31T10:00Z')), /2025/)
    assert.match(ui.turnTime(early), /2026/)
    assert.equal(ui.taskTime(early), ui.taskTime(late))
    assert.equal(ui.offsetAt(early), 'UTC-4')
    assert.equal(ui.offsetAt(late), 'UTC-5')
    assert.equal(display(lang,{zone:'Asia/Shanghai'}).offsetAt(early), 'UTC+8')
    assert.equal(display(lang,{zone:'Asia/Kolkata'}).offsetAt(early), 'UTC+5:30')
    assert.equal(display(lang,{zone:'UTC'}).offsetAt(early), 'UTC')
    assert.match(ui.eventTime(Date.parse('2025-10-31T10:00Z')), /2025/)
    assert.equal(ui.eventTime(undefined), '—')
    assert.equal(ui.fullTime(NaN), '—')
  }
})

function restoreZone(t) {
  const original = process.env.TZ
  t.after(() => {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  })
}

test('Desktop and mobile follow a running zone change and use the same local task calendar', t => {
  restoreZone(t)
  const now = Date.parse('2026-12-24T18:30Z')
  for (const [zone, date, midnight] of [
    ['UTC', '2026-12-24', '2026-12-24T00:00Z'],
    ['Asia/Shanghai', '2026-12-25', '2026-12-24T16:00Z'],
    ['Asia/Kolkata', '2026-12-25', '2026-12-24T18:30Z'],
    ['America/New_York', '2026-12-24', '2026-12-24T05:00Z']
  ]) {
    process.env.TZ = zone
    assert.equal(localDay(now), date)
    assert.equal(usageDates(now)[0], date)
    const start = Date.parse(midnight)
    assert.equal(usageTrend('', 'daily', {}, now).buckets.at(-1).start, start)
    for (const language of ['en', 'zh']) {
      const stamp = formatters(language).time(start)
      assert.match(stamp, language === 'zh' ? /00:00:00/ : /12:00:00 AM/)
    }
    const filters = initialFilters(now)
    assert.equal(filters.to, date)
    const today = matchesFilters({...filters, range:'Today'}, now)
    assert.deepEqual([start-1, start, now+1].map(at => today({changes:[{at}]})), [false,true,false])
    assert.ok(dateError({...filters, range:'Custom', to:localDay(now, 1)}, now))
  }
})

test('Local calendar filters and trends include 23 and 25 hour days across US daylight changes', t => {
  restoreZone(t)
  process.env.TZ = 'America/New_York'
  for (const [date, hours] of [['2026-03-08',23], ['2026-11-01',25]]) {
    const start = Date.parse(date + 'T00:00:00')
    const end = start + hours * 3600000
    const buckets = usageTrend('', 'daily', {}, end).buckets
    assert.deepEqual(buckets.slice(-2).map(b => b.start), [start,end])
    assert.equal(usageDates(end)[1], date)
    const matches = matchesFilters({...initialFilters(end), range:'Custom', from:date, to:date}, end)
    assert.deepEqual([start-1,start,end-1,end].map(at => matches({changes:[{at}]})), [false,true,true,false])
    for (const days of [7,30]) {
      const now = new Date(start)
      now.setDate(now.getDate()+days-1)
      const recent = matchesFilters({...initialFilters(+now), range:'Last '+days+' days'}, +now)
      assert.equal(recent({changes:[{at:start}]}), true)
      assert.equal(recent({changes:[{at:start-1}]}), false)
    }
  }
})

test('Manual time zones change the same events and date filters independently of language and host', t => {
  restoreZone(t)
  process.env.TZ = 'UTC'
  const now = Date.parse('2026-12-24T18:30Z')
  const event = {changes:[{at:now-60000}]}
  for (const [zone, day, expectedTime, included] of [
    ['UTC','2026-12-24','18:30:00',true],
    ['Asia/Kolkata','2026-12-25','00:00:00',false],
    ['Asia/Shanghai','2026-12-25','02:30:00',true]
  ]) {
    assert.ok(validZone(zone))
    assert.ok(formatters('zh',zone).time(now).includes(expectedTime))
    assert.equal(initialFilters(now,zone).to,day)
    for (const range of ['Today','Custom']) {
      const filters = {...initialFilters(now,zone),range,from:day,to:day}
      assert.equal(dateError(filters,now,zone),'')
      assert.equal(matchesFilters(filters,now,zone)(event),included)
    }
  }
  for (const invalid of [null, {}, '', '+01:00', 'America/Unknown', 'A'.repeat(100)])
    assert.equal(validZone(invalid),false)
  assert.equal(localDay(now),'2026-12-24')
})

test('Selected day, week and month boundaries regroup calls while sync keeps the same instants', t => {
  restoreZone(t)
  process.env.TZ = 'UTC'
  // Monday, February 1 in Kolkata but still Sunday, January 31 in UTC.
  const midnight = Date.parse('2027-01-31T18:30Z')
  const history = [{rows:[midnight-1,midnight].map(at => ({
    at,kind:'assistant',provider:'openai',model:'sample',tokens:[1,0,0,0,0]
  }))}]
  for (const interval of ['daily','weekly','monthly']) {
    const read = zone => usageTrend('',interval,{},midnight,history,zone).buckets
    assert.equal(read('UTC').at(-1).groups[0].calls,2)
    const selected = read('Asia/Kolkata')
    assert.equal(selected.at(-1).start,midnight)
    assert.deepEqual(selected.slice(-2).map(bucket=>bucket.groups[0].calls),[1,1])
  }
  const snapshot = syncUsage('',{},midnight,history)
  process.env.TZ = 'Asia/Kolkata'
  assert.deepEqual(syncUsage('',{},midnight,history),snapshot)
})

test('Selected zone handles a missing midnight and a repeated hour on a UTC host', t => {
  restoreZone(t)
  process.env.TZ = 'UTC'
  const start = (now,zone) => usageTrend('','daily',{},Date.parse(now),[],zone).buckets.at(-1).start
  assert.equal(start('2018-11-04T12:00Z','America/Sao_Paulo'), Date.parse('2018-11-04T03:00Z'))
  for (const hour of ['05','06']) {
    assert.equal(start('2026-11-01T'+hour+':30Z','America/New_York'),Date.parse('2026-11-01T04:00Z'))
  }
})

test('task and usage windows cover complete calendar days and reject invalid ranges',()=>{
 const zone='America/Toronto'
 const now=Date.parse('2026-12-28T16:00:00Z')
 const window=(a,b=a)=>historyWindow(a,b,zone,now)
 for(const [day,hours] of [['2026-03-08',23],['2026-11-01',25]]){
   const {start,through}=window(day)
   assert.equal(through-start+1,hours*3600000)
 }
 const slot=hourSlot(zone)
 assert.equal(slot(Date.parse('2026-11-01T05:15Z')),145)
 assert.equal(slot(Date.parse('2026-11-01T06:15Z')),145)
 assert.equal(window('2026-12-22','2026-12-28').days,7)
 assert.equal(window('2026-12-28').through,now)
 for(const args of [['2026-02-30'],['2026-12-29'],['2026-05-01','2026-01-01'],['2024-01-01','2026-01-01'],[null]]){
   assert.equal(window(...args),undefined)
 }
})
