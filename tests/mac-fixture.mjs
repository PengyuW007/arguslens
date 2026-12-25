// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {generateKeyPairSync,randomUUID,sign} from 'node:crypto'
import {macPublisher} from '../src/main/mac-sync.ts'

export function syntheticMac(){
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const record={url:'https://local.supabase.co',device:randomUUID(),handle:randomUUID(),
   publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64')}
 const signer=async (handle,digest)=>{
   if(handle!==record.handle)throw Error('Unknown key')
   return sign('sha256',digest,{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')
 }
 return {record,publish:macPublisher(record,signer),signer}
}
