// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {stories} from '../src/renderer/announcements.ts'
import {earlyResets} from '../src/renderer/early-resets.ts'
import {assess,defaults} from '../src/renderer/alerts.ts'

const hour=3600000
const now=Date.parse('2026-12-19T08:00Z')
const eleven=now+3*hour,noon=now+4*hour
const short=Object.freeze({period:'hours',hours:5,value:20,reset:noon/1000})
const week=Object.freeze({period:'hours',hours:168,value:45,reset:new Date(noon+24*hour).toISOString()})
const rows=[short,week]
const feed={ids:['codex','openai-api'],author:'OpenAIDevs'}
const post={text:'Codex reset moved from 12:00 to 11:00 UTC',date:now-600000,url:'a',feed}
const change=text=>({text,date:now-60000,reference:'a',url:'b',feed})
const plans=(items,windows=rows,time=now)=>earlyResets('codex',windows,stories(items),time)

test('move only the stated noon reset to 11 without moving the provider alert',()=>{
 const map=plans([post])
 assert.equal(map.size,1)
 assert.equal(map.get(short).at,eleven)
 assert.equal(map.get(short).by,false)
 assert.equal(plans([{...post,text:'Codex reset moved from 12:00 UTC to 19:00 UTC+08:00'}]).get(short).at,eleven)
 assert.equal(plans([{...post,text:'Codex reset 1 hour earlier at 11:00 UTC'}]).get(short).at,eleven)
 assert.equal(plans([post],[{...short,reset:noon+hour}]).size,0)
 const other={...week,reset:eleven+60000}
 assert.deepEqual([...plans([post],[other,short]).keys()],[short])
 const {alerts}=assess([{id:'codex',at:now,rows}],defaults,{},now)
 assert.deepEqual(alerts.map(a=>a.reset),[noon])
})

test('follow corrections, then drop ambiguous, withdrawn, completed and expired times',()=>{
 const revised=plans([change('Correction: 11:30 UTC'),post]).get(short)
 assert.equal(revised.at,eleven+hour/2)
 assert.equal(revised.story.url,'b')
 for(const text of ['Reset postponed','Reset cancelled','Reset completed','Correction: 11:30','Correction: 12:00 UTC','Correction: 13:00 UTC']){
  assert.equal(plans([post,change(text)]).size,0,text)
 }
 assert.equal(plans([post],rows,eleven).size,0)
 assert.equal(plans([post],[{...short,reset:eleven}]).size,0)
})

test('respect period scope and deadlines across short replies and Codex duration units',()=>{
 const root={...post,text:'Codex weekly quota reset by 11am UTC'}
 assert.equal(plans([root]).get(week).by,true)
 assert.deepEqual([...plans([root,change('Correction: in 2 hours')]).keys()],[week])
 assert.deepEqual([...plans([{...post,text:'Resetting Codex limits at 11:00 UTC'}]).keys()],[short])
 assert.equal(plans([{...post,text:'Codex will reset all limits at 11:00 UTC'}]).size,2)
 const personal={...post,feed:{...feed,author:'thsottiaux'},text:'Reset landing by 11am UTC'}
 assert.equal(plans([personal]).get(short).at,eleven)
 // Chinese wording for a reset moved from noon to 11 a.m. in Beijing.
 const local={...post,date:now-8*hour,text:'Codex \u91cd\u7f6e\u5317\u4eac\u65f6\u95f4\u4ece\u4e2d\u534812\u70b9\u63d0\u524d\u5230\u4e0a\u534811\u70b9'}
 const window={...short,reset:noon-8*hour}
 assert.equal(plans([local],[window],now-8*hour).get(window).at,eleven-8*hour)
})

test('skip failed, unrelated and conflicting sources, unknown and unlimited windows',()=>{
 for(const item of [
  {...post,feed:{...feed,failed:true}},{...post,feed:{...feed,ids:['go']}},
  {...post,text:'ChatGPT reset at 11am UTC'},{...post,text:'Codex API limits reset at 11am UTC'},
  {...post,text:'Codex daily reset at 11am UTC'},{...post,text:'Codex reset at 11am'}
 ])assert.equal(plans([item]).size,0,item.text)
 assert.equal(plans([post,{...post,url:'other',text:'Codex reset at 10am UTC'}]).size,0)
 assert.equal(plans([post],[{...short,value:null},{...short,reset:undefined}]).size,0)
})

test('keep shared feed announcements within their named product and region',()=>{
 const ids=['go','zen','minimax-cn-coding-plan','minimax-coding-plan','zai-coding-plan','zhipuai-coding-plan']
 for(const [name,expected] of [['OpenCode Go','go'],['OpenCode Zen',undefined],['MiniMax Global','minimax-coding-plan'],
  ['MiniMax China','minimax-cn-coding-plan'],['Z.AI','zai-coding-plan'],['ZhipuAI','zhipuai-coding-plan']]){
  const items=stories([{...post,feed:{...feed,ids},text:name+' quota reset at 11:00 UTC'}])
  assert.deepEqual(ids.filter(id=>earlyResets(id,rows,items,now).size),expected?[expected]:[])
 }
})
