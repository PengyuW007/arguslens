// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {lstat,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {isAbsolute,join} from 'node:path'
import {parse} from 'yaml'
import {readAccountResponse} from './account-query.ts'
import {AccountError,adapters,meter} from './adapters.ts'

const origin='https://platform.deepseek.com'
const signedOut={left:null,error:'harnessSignedOut'}
const unavailable={left:null,error:'harnessUnavailable'}
const retryDelay=15*60*1000
const contactLifetime=60*60*1000

export type HarnessClient={version:string,language:'en'|'zh'}
type ProfileBlock='blocked'|'challenge'
export type HarnessCache={current?:{
  fingerprint:string
  contact?:{value:string,at:number}
  block?:{kind:ProfileBlock,at:number}
}}

// Use the Platform client metadata contract with the calling app's actual version and locale.
function clientHeaders(client?:HarnessClient){
  const headers:Record<string,string>={Accept:'application/json'}
  if(!client)return headers
  const platform=process.platform==='win32'?'desktop-win':process.platform==='darwin'?'desktop-mac':'desktop-linux'
  return {...headers,'User-Agent':'ArgusLens/'+client.version,'x-client-platform':platform,
    'x-client-version':client.version,'x-client-locale':client.language==='zh'?'zh_CN':'en_US',
    'x-client-bundle-id':'','x-client-timezone-offset':String(-new Date().getTimezoneOffset()*60)}
}

function profileBlock(response:Response):ProfileBlock|undefined{
  const {status,headers}=response
  if(status===202&&headers.get('x-amz-waf-action')==='challenge')return 'challenge'
  const edge=headers.get('x-cache')?.toLowerCase()==='error from cloudfront'
  if(edge&&status===403&&/^text\/html\b/i.test(headers.get('content-type')??''))return 'blocked'
}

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

export async function harnessBalance(root:string,request:typeof fetch,
  {cache={},timer=false,client}:{cache?:HarnessCache,timer?:boolean,client?:HarnessClient}={}){
  function forget(){
    cache.current=undefined
    return signedOut
  }
  let verified=false
  try{
    const token=await login(root)
    if(!token)return forget()
    // Only a masked contact, a retry time and the grant fingerprint survive a read.
    const fingerprint=createHash('sha256').update(token).digest('hex')
    if(cache.current?.fingerprint!==fingerprint)cache.current={fingerprint}
    const session=cache.current
    const now=Date.now()
    const defer=timer&&session.block&&now>=session.block.at&&now-session.block.at<retryDelay
    const headers={...clientHeaders(client),'x-dsh-auth-token':token}
    const signal=AbortSignal.timeout(10000)
    let block=defer?session.block:undefined
    async function get(field:'profile'|'wallet'){
      const response=await request(adapters.harness[field],{
        method:'GET',redirect:'error',credentials:'omit',cache:'no-store',signal,headers
      })
      if(field==='profile'){
        const kind=profileBlock(response)
        if(kind){
          block={kind,at:Date.now()}
          await response.body?.cancel()
          throw new AccountError('permissionDenied')
        }
      }
      const data=await readAccountResponse(response)
      if(data?.code===40003)throw new AccountError('invalidKey')
      if(data?.code!==0||data.data?.biz_code!==0)throw new AccountError('invalidReading')
      return data.data.biz_data
    }
    // A profile outage must not hide a valid wallet. An expired login invalidates both.
    const [wallet,profile]=await Promise.allSettled([
      get('wallet'),defer?undefined:get('profile')
    ])
    if(await login(root)!==token)return forget()
    for(const result of [wallet,profile]){
      if(result.status==='rejected'&&result.reason instanceof AccountError&&result.reason.code==='invalidKey')return forget()
    }
    verified=true
    session.block=block
    const identity=profile.status==='fulfilled'?maskedContact(profile.value):undefined
    if(identity?.includes(token)){
      cache.current=undefined
      return unavailable
    }
    const checked=Date.now()
    if(!defer&&profile.status==='fulfilled')session.contact=identity?{value:identity,at:checked}:undefined
    else if(session.contact&&(session.contact.at>checked||checked-session.contact.at>=contactLifetime))session.contact=undefined
    if(wallet.status==='rejected')throw wallet.reason
    const reading={...meter('harness',wallet.value),identity,profileUnavailable:!identity,
      profileBlock:block?.kind,previousContact:identity?undefined:session.contact}
    if(JSON.stringify(reading).includes(token))return unavailable
    return reading
  }catch(error){
    if(!verified)cache.current=undefined
    if(error instanceof AccountError&&error.code!=='checkKey')return {left:null,error:error.code}
    return unavailable
  }
}
