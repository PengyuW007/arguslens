// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {lstat,readFile} from 'node:fs/promises'
import {isAbsolute,join} from 'node:path'
import {parse} from 'yaml'
import {readAccountResponse} from './account-query.ts'
import {AccountError,adapters,meter} from './adapters.ts'

const origin='https://platform.deepseek.com'
const signedOut={left:null,error:'harnessSignedOut'}
const unavailable={left:null,error:'harnessUnavailable'}

async function login(root:string){
  if(!isAbsolute(root))throw Error()
  const file=join(root,'.credentials.yaml')
  try{
    const info=await lstat(file)
    if(!info.isFile()||info.size>1024*1024)throw Error()
    const store=parse(await readFile(file,'utf8'),{maxAliasCount:0,logLevel:'error'})
    if(!store)return
    if(store.version!==1)throw Error()
    const grant=store.records?.['deepseek-account-platform/default']
    if(!grant)return
    const {issuer,version,token}=grant.payload??{}
    if(grant.kind!=='grant'||issuer!==origin||version!==1||
      typeof token!=='string'||!/^[!-~]{1,8192}$/.test(token))throw Error()
    return token
  }catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error
  }
}

function maskedContact(profile:any){
  const mobile=profile?.mobile||profile?.mobile_number
  if(typeof mobile==='string'&&/^\+?[\d -]{7,24}$/.test(mobile))return '•••• '+mobile.slice(-4)
  const email=profile?.email
  if(typeof email==='string'&&/^[\w.+-]+@[\w.-]{1,64}$/.test(email))return email[0]+'•••'+email.slice(email.indexOf('@'))
}

export async function harnessBalance(root:string,request:typeof fetch){
  try{
    const token=await login(root)
    if(!token)return signedOut
    const signal=AbortSignal.timeout(10000)
    async function get(field:'profile'|'wallet'){
      const data=await readAccountResponse(await request(adapters.harness[field],{
        method:'GET',redirect:'error',credentials:'omit',signal,
        headers:{'x-dsh-auth-token':token}
      }))
      if(data?.code===40003)throw new AccountError('invalidKey')
      if(data?.code!==0||data.data?.biz_code!==0)throw new AccountError('invalidReading')
      return data.data.biz_data
    }
    // A profile outage must not hide a valid wallet. An expired login invalidates both.
    const [wallet,profile]=await Promise.allSettled([
      get('wallet'),get('profile')
    ])
    if(await login(root)!==token)return signedOut
    for(const result of [wallet,profile]){
      if(result.status==='rejected'&&result.reason instanceof AccountError&&result.reason.code==='invalidKey')return signedOut
    }
    if(wallet.status==='rejected')throw wallet.reason
    const identity=profile.status==='fulfilled'?maskedContact(profile.value):undefined
    const reading={...meter('harness',wallet.value),identity}
    if(JSON.stringify(reading).includes(token))return unavailable
    return reading
  }catch(error){
    if(error instanceof AccountError&&error.code!=='checkKey')return {left:null,error:error.code}
    return unavailable
  }
}
