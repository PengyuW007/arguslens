// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Opt-in hardware test. Never access the real ArgusLens device directory.
import assert from 'node:assert/strict'
import {chmodSync,existsSync,mkdtempSync,rmSync,statSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {prepareMac} from '../scripts/bind-mac.mjs'
import {enclave,loadKey,keyFolder,macPublisher} from '../src/main/mac-sync.ts'

export async function temporaryMac(){
 const home=mkdtempSync(join(tmpdir(),'argus-mac-'))
 const url='https://local.supabase.co'
 const helper=join(import.meta.dirname,'../out/mac-key')
 try{
   const prepared=await prepareMac(home,url,helper)
   assert.deepEqual(await prepareMac(home,url,helper),prepared)
   const record=loadKey(home,url)
   const path=join(keyFolder(home,url),'device.json')
   assert.equal(statSync(path).mode&0o777,0o600)
   assert.throws(()=>loadKey(home,'https://other.supabase.co'))
   chmodSync(path,0o644)
   assert.throws(()=>loadKey(home,url))
   chmodSync(path,0o600)
   unlinkSync(path)
   await assert.rejects(prepareMac(home,url,helper))
   assert.ok(!existsSync(path))
   console.log('Temporary Secure Enclave key verified across helper launches')
   return {record,publish:macPublisher(record,enclave(helper).sign)}
 }finally{rmSync(home,{recursive:true,force:true})}
}
