// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {summarizeCalls,timelineRows} from '../src/shared/task.ts'

function call(at,fields={}){
  return {kind:'assistant',session:'a',turn:'one',provider:'openai',model:'alpha',variant:'low',
    at,status:'completed',tokens:[1,2,3,4,5],...fields}
}

test('The overview follows each session independently and keeps the original calls',()=>{
  const rows=[call(100000,{turn:'two',cost:0.2,status:'running',tokens:[9,8,7,6,5]}),
    call(2,{session:'b'}),call(1,{cost:0.1}),{kind:'user',session:'a',at:3,turn:'two'}]
  const original=structuredClone(rows)
  const [group,other]=timelineRows(rows,true)
  assert.deepEqual(group.calls,[rows[0],rows[2]])
  assert.equal(group.at,100000)
  assert.equal(group.status,'running')
  assert.deepEqual(group.tokens,[10,10,10,10,10])
  assert.equal(group.cost,0.3)
  assert.deepEqual(other,rows[1])
  assert.deepEqual(rows,original)
  assert.deepEqual(timelineRows(rows,true),[group,other])
  assert.equal(summarizeCalls(rows).calls,3)
})

test('Changing a model, tier or provider starts a group even when a previous choice returns',()=>{
  const rows=[call(1),call(2),call(3,{variant:'high'}),call(4),call(5,{model:'beta'}),
    call(6,{model:'beta',provider:'other'}),call(7,{variant:undefined}),call(8,{variant:''})]
  for(const overview of [true,false]){
    const shown=timelineRows(rows,overview)
    assert.deepEqual(shown.map(row=>row.at),[8,6,5,4,3,2])
    assert.deepEqual(shown.flatMap(row=>row.calls??[row]),rows.toReversed())
    assert.equal(shown[0].cost,undefined)
  }
})

test('Session detail preserves events and turn boundaries and never reports a partial cost',()=>{
  const rows=[call(1,{cost:0}),call(2,{cost:0}),
    {kind:'route',at:3,session:'a',tokens:[500]},call(4),
    call(5,{turn:'two',status:'failed',cost:1}),call(6,{turn:'two',tokens:[]})]
  const shown=timelineRows(rows,false)
  assert.deepEqual(shown.map(row=>row.at),[6,4,3,2])
  assert.equal(shown[0].cost,undefined)
  assert.equal(shown[0].calls[1].status,'failed')
  assert.deepEqual(shown[0].tokens,[1,2,3,4,5])
  assert.equal(shown[2].kind,'route')
  assert.equal(shown[3].cost,0)
  assert.deepEqual(timelineRows(rows,true)[0].tokens,[4,8,12,16,20])
})

test('The overview limits groups after combining all calls, including the oldest visible group',()=>{
  const old=Array.from({length:201},(_,at)=>call(at,{model:String(at)}))
  const recent=Array.from({length:250},(_,i)=>call(201+i))
  const shown=timelineRows([...old,call(2,{model:'2'}),...recent],true)
  assert.equal(shown.length,200)
  assert.equal(shown[0].calls.length,250)
  assert.deepEqual(shown[0].tokens,[250,500,750,1000,1250])
  assert.equal(shown.at(-1).at,2)
  assert.equal(shown.at(-1).calls.length,2)
  assert.deepEqual(timelineRows([],true),[])
})

test('Task pricing distinguishes plans, recorded zeros and incomplete catalog rates',async()=>{
  const {taskPrice}=await import('../src/main/usage.ts')
  const price=(provider,cost)=>taskPrice(provider,'alpha',cost,[1,2,3,4,5],{
    openai:{models:{alpha:{cost:{input:1,output:2,cache_read:1}}}}
  })
  assert.equal(price('opencode-go',0).source,'subscription')
  assert.deepEqual(price('openai',0),{source:'recorded',usd:0})
  assert.equal(price('openai').source,'unpriced')
  const [group]=timelineRows([call(1,{missingWrite:true,priceSource:'catalogPrice',cost:0.1}),
    call(2,{priceSource:'recorded',cost:0.2})],true)
  assert.equal(group.missingWrite,true)
  assert.equal(group.priceSource,'catalogPrice')
  assert.equal(group.cost,0.3)
})
