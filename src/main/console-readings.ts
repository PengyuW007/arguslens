// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {SessionClient} from '../shared/connections.ts'
import {allowedBailianPage,bailianReading,dashboard,type SessionField} from './bailian.ts'
import {AccountError,meter} from './adapters.ts'
import {readAccountResponse} from './account-query.ts'
import {traeReading} from './trae-reading.ts'
import {museHome,museReading,type MuseCache} from './muse-app.ts'

export const pages={
  'muse-app':museHome,
  bailian:dashboard,
  'trae-cn':'https://www.trae.cn/',
  doubao:'https://www.doubao.com/chat/',
  stepfun:'https://platform.stepfun.com/plan-usage',
  workbuddy:'https://www.workbuddy.cn/profile/plans-usage',
  qoder:'https://qoder.com/account/usage',
  'qoder-cn':'https://qoder.com.cn/account/usage'
}

export function allowedPage(id:SessionClient,value:string){
  if(id==='bailian')return allowedBailianPage(value)
  try{
    const url=new URL(value)
    if(url.username||url.password||url.protocol!=='https:')return false
    if(id==='muse-app'&&['https://auth.muse.ai','https://auth.meta.com','https://www.meta.com','https://accountscenter.meta.com'].includes(url.origin))return true
    return url.origin===new URL(pages[id]).origin
  }catch{return false}
}

export function dashboardReady(id:SessionClient,value:string){
  if(!allowedPage(id,value))return false
  const url=new URL(value)
  if(url.origin!==new URL(pages[id]).origin)return false
  return !/^\/(?:users\/)?(?:sign-in|login|signin|passport)(?:\/|$)/i.test(url.pathname)
}

// Check that the private session still has the same grant when the result arrives.
// The Chromium cookie jar handles authentication. Never build a Cookie header.
export async function sessionReading(id:SessionClient,request:typeof fetch,current:()=>boolean,field:SessionField,muse?:MuseCache){
  if(!current())throw new AccountError('invalidKey')
  if(id==='bailian')return bailianReading(request,current,field)
  const name=id==='doubao'?'sessionid':id==='stepfun'?'Oasis-Token':undefined
  const grant=name?await field(pages[id],name):undefined
  if(name&&!grant)throw new AccountError('invalidKey')
  const webID=id==='stepfun'?await field(pages[id],'Oasis-Webid'):undefined
  const reading=await consoleReading(id,request,current,webID,muse)
  if(name&&grant!==await field(pages[id],name)||!current())throw new AccountError('invalidKey')
  return reading
}

export async function consoleReading(id:SessionClient,request:typeof fetch,current:()=>boolean,webID?:string,muse?:MuseCache){
  if(!current())throw new AccountError('invalidKey')
  if(id==='muse-app')return museReading(request,current,muse)
  if(id==='bailian')return bailianReading(request,current)
  if(id==='trae-cn')return traeReading(request,current)
  const url=new URL(pages[id])
  const post=id==='doubao'||id==='stepfun'||id==='workbuddy'
  const path=id==='doubao'?'/alice/commerce/sale/subscription/quota/summary/':
    id==='workbuddy'?'/billing/meter/get-user-resource-summary':
    id==='stepfun'?'/api/step.openapi.devcenter.Dashboard/QueryStepPlanRateLimit':'/api/v2/me/usages/big_model_credits'
  const headers:Record<string,string>={Accept:'application/json',Referer:url.href}
  if(id==='qoder'||id==='qoder-cn')Object.assign(headers,{
    Origin:url.origin,'X-Requested-With':'XMLHttpRequest',Accept:'application/json, text/plain, */*'
  })
  if(post)Object.assign(headers,{'Content-Type':'application/json',Origin:url.origin})
  if(id==='stepfun'){
    if(!webID||!/^[a-zA-Z0-9_-]{1,128}$/.test(webID))throw new AccountError('invalidKey')
    Object.assign(headers,{'oasis-appid':'10300','oasis-platform':'web','oasis-webid':webID})
  }
  const result=await readAccountResponse(await request(url.origin+path,{
    method:post?'POST':'GET',headers,body:id==='doubao'?JSON.stringify({product_line:'membership'}):post?'{}':undefined,credentials:'include',redirect:'error',
    cache:'no-store',signal:AbortSignal.timeout(10000)
  }))
  if(!current())throw new AccountError('invalidKey')
  if((id==='qoder'||id==='qoder-cn')&&result?.success===false||result?.isLogin===false||result?.needLogin===true||
     result?.is_guest===true||result?.data?.is_guest===true)throw new AccountError('invalidKey')
  if((id==='qoder'||id==='qoder-cn')&&![undefined,0,200,'0','200'].includes(result?.code))
    throw new AccountError('invalidReading')
  try{return meter(id,result)}catch{throw new AccountError('invalidReading')}
}
