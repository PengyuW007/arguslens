// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {callRows,exportFile} from '../src/renderer/usage-export.ts'

test('call exports preserve raw values and omit prompt and routing events',async()=>{
 const call={kind:'assistant',at:500,session:'s',model:'Model, "quoted"',variant:'high',
   tokens:[4567800,120,12,800,0],cost:0,status:'completed',provider:'service'}
 const rows=callRows([{...call,kind:'user',text:'private prompt'},call,
   {...call,kind:'route'},{...call,at:600,missingWrite:true,cost:undefined}],new Map([['s',{title:'=SUM(1,2)'}]]))
 assert.equal(rows.length,2)
 assert.equal(rows[0].timestamp,'1970-01-01T00:00:00.600Z')
 assert.equal(rows[0].cacheWrite,null)
 assert.equal(rows[0].estimatedUsd,null)
 assert.equal(rows[1].cacheWrite,0)
 assert.equal(rows[1].estimatedUsd,0)
 assert.equal(rows[1].totalTokens,4568732)
 const headers=Object.keys(rows[0])
 assert.deepEqual(JSON.parse(await exportFile(rows,headers,'json',false).text()),rows)
 const csv=await exportFile(rows,headers,'csv',true).text()
 assert.ok(csv.includes('"Model, ""quoted"""'))
 assert.match(csv,/,"'=SUM\(1,2\)",/)
 assert.doesNotMatch(csv,/private prompt|route/)
 assert.match(csv,/,4567800,120,12,800,0,4568732,0,/)
})

test('CSV and JSON retain fractional cents when the display rounds an estimate',async()=>{
 const rows=callRows([{kind:'assistant',at:500,session:'s',cost:117.7122044}],new Map())
 const headers=Object.keys(rows[0])
 const csv=await exportFile(rows,headers,'csv',false).text()
 assert.equal(csv.split('\r\n')[1].split(',')[headers.indexOf('estimatedUsd')],'117.7122044')
 assert.equal(JSON.parse(await exportFile(rows,headers,'json',false).text())[0].estimatedUsd,117.7122044)
})
