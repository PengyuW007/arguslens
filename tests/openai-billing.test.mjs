// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isBillingPage} from '../src/shared/openai-billing.ts'
import {project} from '../src/shared/desktop.ts'
import {readings} from '../src/mobile/readings.ts'
import {parseGrants} from '../src/main/openai-grants.ts'
import {meter} from '../src/main/adapters.ts'

test('only exact OpenAI billing destinations are accepted',()=>{
  const root='https://platform.openai.com/settings/organization/billing/'
  for(const page of ['overview','credit-grants']){
    assert.ok(isBillingPage(root+page))
    for(const suffix of ['?organization=private','#secret','/../other','/']){
      assert.equal(isBillingPage(root+page+suffix),false)
    }
  }
  assert.equal(isBillingPage(root.replace('.com','.com.example')+'overview'),false)
})

test('model visibility and stale snapshot fields never become OpenAI credit readings',()=>{
  const id='openai-api',at=1700000000000
  const result=meter(id,{data:[{id:'example'}],total_balance:4,granted_balance:3})
  assert.deepEqual(result.rows[0].models,['example'])
  const legacy={id,at,rows:[...result.rows,{currency:'USD',value:0,reset:at+1000}]}
  const payload=project([legacy],[],0)
  assert.deepEqual(payload.meters[0].rows,[])
  for(const now of [at,at+3600000]){
    const view=readings([{device:'test',platform:'Mac',received:at,
      payload:{...payload,meters:[legacy],collected:at,tasks:[],updates:[]}}],now,false)
    assert.deepEqual(view.accounts,[])
  }
})

const header=['Received','State','Balance','Expires']
const first=['Nov 17, 2026','Available','$10.12 / $25.00','Dec 17, 2026']
const second=['Nov 20, 2026','Available','$1,000.00 / $1,200.00','Nov 20, 2027']
const at=Date.UTC(2026,10,24)
test('read the remaining amount and calendar expiry without inferring a grant type',()=>{
  const rows=[header,second,first,['Nov 18, 2026','Available','$0.00 / $5.00','Nov 28, 2026'],
    ['Apr 20, 2026','Expired','$20.00 / $25.00','May 20, 2026']]
  assert.deepEqual(parseGrants(rows,at),{at,grants:[
    {received:'2026-11-17',expires:'2026-12-17',kind:'Unclassified',remaining:1012,granted:2500},
    {received:'2026-11-20',expires:'2027-11-20',kind:'Unclassified',remaining:100000,granted:120000}
  ]})
})
test('use only explicit type labels, dropping arbitrary identifiers and rejecting ambiguous grants',()=>{
  assert.equal(parseGrants([header,first],Date.UTC(2027,0,1)),undefined)
  assert.equal(parseGrants([header,first],Date.UTC(2026,0,1)),undefined)
  const table=[[...header,'Type'],[...first,'ChatGPT subscription credits'],[...second,'Prepaid']]
  assert.deepEqual(parseGrants(table,at).grants.map(g=>g.kind),['Promotional','Purchased'])
  const unknown=parseGrants([table[0],[...first,'private-example-identifier']],at)
  assert.equal(unknown.grants[0].kind,'Unclassified')
  assert.ok(!JSON.stringify(unknown).includes('private'))
  for(const invalid of [[header,first,first],[header],null,[header,['partial']],['not a table'],
    [header,[...first.slice(0,3),'Feb 30, 2027']],[header,[first[0],'Pending',...first.slice(2)]]]){
    assert.equal(parseGrants(invalid,at),undefined)
  }
  for(const bad of ['$20.00','USD 4 / USD 5','$8 / $2','€1 / €2','$1 / $2.012','— / $5.00']){
    assert.equal(parseGrants([header,[first[0],first[1],bad,first[3]]],at),undefined)
  }
})
