// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {announcementTime,countdown,stories,reminder} from '../src/renderer/announcements.ts'
import {parseFeed,sources} from '../src/main/intelligence.ts'

const published=Date.parse('2026-12-19T05:41:43Z')
const reset='Reset landing tomorrow by 4pm PST.'
const at=Date.parse('2026-12-20T00:00:00Z')
function article(url,text,minutes=0,reference){
 return {url,text,reference,date:published+minutes*60000,kind:'posts',feed:{author:'owner',ids:['codex']}}
}

test('resolve local calendar days in the source zone, even across UTC midnight',()=>{
 assert.equal(announcementTime(reset,published),at)
 assert.equal(announcementTime('2026-12-20T00:00:00Z',published),at)
 assert.equal(announcementTime('tomorrow 08:00 UTC+08:00',published),at)
 assert.equal(announcementTime('Dec 20, 2026 at 5:30am UTC+05:30',published),at)
 assert.equal(announcementTime('Reset in 2 hours 30 minutes',published),published+9000000)
 // Chinese relative day, Beijing time and morning notation.
 assert.equal(announcementTime('\u660e\u5929\u5317\u4eac\u65f6\u95f4\u4e0a\u53488\u70b9',published),at)
 assert.equal(announcementTime('tomorrow 4pm PT',Date.parse('2026-07-10T03:00Z')),Date.parse('2026-07-10T23:00Z'))
 assert.equal(countdown(at,at-3600100),'01:00:01')
 assert.equal(countdown(at,at+1),'00:00:00')
})
test('do not infer ambiguous times, invalid dates or DST transitions',()=>{
 for(const input of ['tomorrow','tomorrow 4pm','4pm CST','25:00 UTC','2027-02-29 10:00 UTC','tomorrow 4pm or 6pm PST',
  '2027-03-14 02:30 PT','2027-11-07 01:30 PT','next Monday 4pm UTC']){
  assert.equal(announcementTime(input,published),undefined,input)
 }
})
test('link corrections and withdrawals through an explicit chain in publication order',()=>{
 const first=article('1',reset)
 const second=article('2','Correction: 5pm PST',10,'1')
 const third=article('3','Cancelled',20,'2')
 const [original]=stories([first])
 assert.equal(original.plan.by,true)
 const [revised]=stories([second,first])
 assert.equal(revised.plan.at,at+3600000)
 assert.equal(stories([first,article('4','Reset moved from 4pm PST to 5pm PST',10)])[0].plan.at,at+3600000)
 assert.equal(revised.plan.history.length,2)
 assert.equal(reminder(original,at-1800000),'due')
 assert.equal(reminder(revised,at-1800000),'news')
 assert.equal(reminder(revised,at+1800000),'due')
 assert.equal(reminder(revised,at+3600000),'off')
 const ending=stories([third,first,second])
 assert.equal(ending.length,1)
 assert.equal(ending[0].plan.at,undefined)
 assert.equal(ending[0].plan.cancelled,true)
 assert.equal(reminder(ending[0],at-1000),'off')
 assert.equal(ending[0].plan.history.length,3)
 assert.equal(stories([first,article('4','Reset postponed',10)])[0].plan.at,undefined)
 const [done]=stories([first,article('5','Back to 100%. What next?',20)])
 assert.equal(done.plan.reportedComplete,true)
 assert.equal(reminder(done,at-10000),'off')
})
test('require compatible authors, accounts and unambiguous unlinked follow-ups',()=>{
 const first=article('1',reset)
 const stop=article('2','Reset cancelled',10)
 assert.equal(stories([first,stop]).length,1)
 assert.equal(stories([first,article('3',reset,5),stop]).length,3)
 assert.equal(stories([first,{...stop,reference:'unknown'}]).length,2)
 for(const feed of [{author:'other',ids:['codex']},{author:'owner',ids:['other']}]){
  assert.equal(stories([first,{...stop,reference:'1',feed}]).length,2)
 }
})

test('prefer a live mirror to a failed RSS copy without breaking references to either post',()=>{
 const rss=article('rss',reset)
 const mirror={...rss,url:'mirror',feed:{...rss.feed,mirror:true}}
 const cached={...rss,feed:{...rss.feed,failed:true}}
 for(const reference of ['rss','mirror']){
  const correction=article('2','Correction: 5pm PST',10,reference)
  const result=stories([cached,mirror,correction])
  assert.equal(result.length,1)
  assert.equal(result[0].plan.at,at+3600000)
  assert.equal(result[0].plan.history[0].url,'mirror')
 }
 assert.equal(stories([mirror,rss])[0].url,'rss')
})
test('extract a quoted original link without classifying the quoted text',()=>{
 const link='https://teapawt.net/thsottiaux/status/'
 const xml='<rss><channel><item><dc:creator>@thsottiaux</dc:creator><pubDate>'+new Date(published).toUTCString()+
  '</pubDate><link>'+link+'1234567890123456789</link><description><![CDATA[Correction: 6pm PST<blockquote>'+
  reset+' '+link+'1234567890123456788</blockquote>]]></description></item></channel></rss>'
 const [item]=parseFeed(sources.codex[0],xml,published)
 assert.equal(item.reference,'https://x.com/thsottiaux/status/1234567890123456788')
 assert.equal(item.text,'Correction: 6pm PST')
})
