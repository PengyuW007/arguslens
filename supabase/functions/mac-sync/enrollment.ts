// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Buffer} from 'node:buffer'
import {createHash} from 'node:crypto'
import type {Binding} from './verify.ts'

export type Platform='Mac'|'Windows'
function signature(value:unknown){
  if(typeof value!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(value))throw 403
  return new Uint8Array(Buffer.from(value,'base64'))
}

// The database separately checks the key commitment made during sign-in.
export async function verifyEnrollment(b:Binding & {platform:Platform,intent:string},
  input:Record<string,unknown>){
  const {project,owner,session,platform,device,key,intent,nonce}=b
  const {publicKey}=input
  if(typeof publicKey!=='string'||!/^[A-Za-z0-9+/]{122}==$/.test(publicKey))throw 403
  const spki=Buffer.from(publicKey,'base64')
  if(createHash('sha256').update(spki).digest('base64')!==key)throw 403
  const binding=['arguslens.enroll.v1',project,owner,session,platform,device,key,intent,nonce]
  const pin=await crypto.subtle.importKey('spki',new Uint8Array(spki),
    {name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  const digest=createHash('sha256').update(JSON.stringify(binding)).digest()
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pin,
    signature(input.signature),new Uint8Array(digest)))throw 403
  return {publicKey}
}
