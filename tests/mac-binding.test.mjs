// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {syntheticMac} from './mac-fixture.mjs'
import {verifyUpload} from '../supabase/functions/mac-sync/verify.ts'
import {pinSql} from '../scripts/bind-mac.mjs'

test('Mac uploads require the registered key and a signature over this exact request',async()=>{
 const {record,publish}=syntheticMac()
 const owner=randomUUID(),session=randomUUID(),nonce=randomUUID()
 const access='test.'+Buffer.from(JSON.stringify({session_id:session})).toString('base64url')+'.test'
 const {device,publicKey,url:project}=record
 let proof
 await publish({device,owner,access},async()=>({collected:42}),async req=>{
   if(req.action==='begin')return {nonce}
   proof=req
 })
 const binding={owner,device,key:proof.key,project,session,nonce}
 assert.deepEqual((await verifyUpload(binding,publicKey,proof)).payload,{collected:42})
 await publish({device,owner,access},async()=>({title:'x\uD83D\uDE00\uD83D'}),async req=>{
   if(req.action==='begin')return {nonce}
   assert.equal((await verifyUpload(binding,publicKey,req)).payload.title,'x\uD83D\uDE00\uFFFD')
 })
 for(const field of Object.keys(binding)){
   await assert.rejects(verifyUpload({...binding,[field]:randomUUID()},publicKey,proof))
 }
 for(const signature of [undefined,'',Buffer.alloc(64).toString('base64')]){
   await assert.rejects(verifyUpload(binding,publicKey,{...proof,signature}))
 }
 await assert.rejects(verifyUpload(binding,publicKey,{...proof,payload:'{}'}))
 await assert.rejects(verifyUpload(binding,null,{...proof,publicKey}))
 await assert.rejects(verifyUpload(binding,syntheticMac().record.publicKey,{...proof,publicKey}))
 await assert.rejects(publish({owner,access,device:randomUUID()},()=>assert.fail(),()=>assert.fail()))
 assert.ok(!JSON.stringify(proof).includes(record.handle))
 assert.ok(!JSON.stringify(proof).includes(publicKey))
})

test('Only canonical public device values enter the pin script',()=>{
 const {record}=syntheticMac()
 const sql=pinSql(record)
 assert.ok(sql.includes(record.publicKey))
 assert.ok(!sql.includes(record.handle))
 for(const field of ['url','device','publicKey']){
   assert.throws(()=>pinSql({...record,[field]:record[field]+"'"}))
 }
})
