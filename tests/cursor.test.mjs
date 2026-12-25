// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {cursorReading,cursorPlan} from '../src/main/cursor-reading.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {userFiles} from '../src/main/storage.ts'

const summary={membershipType:'pro',billingCycleEnd:'2099-01-01T00:00:00Z',
 individualUsage:{plan:{limit:2000,used:640,remaining:1360},onDemand:{used:230}}}
test('keep Cursor overage separate from included usage and respect the reported percentage',()=>{
 const result=cursorPlan(summary)
 assert.equal(result.left,68)
 assert.equal(result.rows[0].reset,Date.parse(summary.billingCycleEnd))
 assert.deepEqual(result.cursorPlan,{tier:'pro',limit:2000,used:640,extra:230})
 const plan=value=>cursorPlan({individualUsage:{plan:value}})
 assert.equal(plan({limit:0,totalPercentUsed:71}).left,29)
 assert.equal(plan({limit:10,used:15}).left,0)
 for(const invalid of [{},{limit:0,used:0},{enabled:false,totalPercentUsed:0},{totalPercentUsed:-1}])assert.throws(()=>plan(invalid))
 assert.throws(()=>cursorPlan({...summary,billingCycleEnd:'2001-01-01'}))
})
test('Cursor drops expired readings and never exposes full account details',async t=>{
 const home=mkdtempSync(join(tmpdir(),'argus-cursor-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 let active=false,expired=false,calls=0
 const cursor=async()=>active?{cursorEnabled:true,...await cursorReading(async path=>{
   calls++
   if(expired)throw 'expired'
   return path==='/api/auth/me'?{email:'example@example.org',private:'secret'}:summary
 })}:undefined
 const q=createQuotas(userFiles(home),{},fetch,{clients:{home,appData:home,env:{}},cursor,codex:async()=>({})})
 const read=()=>q.status().meters.find(x=>x.id==='cursor')
 await q.refresh('cursor')
 assert.equal(read(),undefined)
 active=true
 await q.syncRouting()
 assert.equal(calls,0)
 await q.sync('timer')
 assert.equal(read().left,68)
 assert.equal(read().identity,'e•••@example.org')
 assert.doesNotMatch(JSON.stringify(read()),/example@|secret/)
 expired=true
 await q.refresh('cursor')
 assert.equal(read().error,'cursorExpired')
 assert.equal(read().rows,undefined)
 active=false
 await q.refresh('cursor')
 assert.equal(read(),undefined)
})
