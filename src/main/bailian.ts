// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {randomUUID} from 'node:crypto'
import {readAccountResponse} from './account-query.ts'
import {AccountError,meter} from './adapters.ts'
import {masked} from './client-usage.ts'

const origin='https://bailian.console.aliyun.com'
const referer=origin+'/cn-beijing/?tab=model'
export const dashboard=referer+'#/efm/coding_plan'
const api='zeldaEasy.broadscope-bailian.codingPlan.queryCodingPlanInstanceInfoV2'
export const endpoint='https://bailian-cs.console.aliyun.com/data/api.json?action=BroadScopeAspnGateway&product=sfm_bailian&api='+api+'&_v=undefined'

export function allowedBailianPage(value:string){
  try{
    const url=new URL(value)
    return !url.username&&!url.password&&[origin,'https://account.aliyun.com','https://signin.aliyun.com',
      'https://ram.console.aliyun.com','https://passport.aliyun.com','https://aliyun.com'].includes(url.origin)&&url.protocol==='https:'
  }catch{return false}
}

export type SessionField=(url:string,name:string)=>Promise<string|undefined>

// Only the private console session supplies request verification fields.
export async function bailianReading(request:typeof fetch,current:()=>boolean,field?:SessionField){
  if(!current())throw new AccountError('invalidKey')
  const options={credentials:'include',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)} as const
  const info=await readAccountResponse(await request(origin+'/tool/user/info.json',{...options,method:'GET',
    headers:{Accept:'application/json, text/plain, */*',Referer:origin+'/'}}))
  let user=info,token
  for(let i=0;i<5;i++){
    if(typeof user==='string')user=JSON.parse(user)
    if(!user||typeof user!=='object'||user.error||user.success===false||user.isLogin===false||user.needLogin===true)
      throw new AccountError('invalidKey')
    token=user.secToken??user.sec_token
    if(token!=null||user.data==null&&user.Data==null)break
    user=user.data??user.Data
  }
  token??=await field?.(endpoint,'sec_token')
  if(typeof token!=='string'||!token.trim()||token.length>4096||!current())throw new AccountError('invalidKey')
  const headers:Record<string,string>={'Content-Type':'application/x-www-form-urlencoded',
    'X-Requested-With':'XMLHttpRequest',Origin:origin,Referer:referer}
  const csrf=await field?.(endpoint,'login_aliyunid_csrf')??await field?.(endpoint,'csrf')
  if(csrf&&/^[!-~]{1,4096}$/.test(csrf))headers['x-xsrf-token']=headers['x-csrf-token']=csrf
  const params={Api:api,V:'1.0',Data:{
    queryCodingPlanInstanceInfoRequest:{commodityCode:'sfm_codingplan_public_cn',onlyLatestOne:true},
    cornerstoneParam:{protocol:'V2',feTraceId:randomUUID(),feURL:dashboard,domain:'bailian.console.aliyun.com',
      console:'ONE_CONSOLE',productCode:'p_efm',consoleSite:'BAILIAN_ALIYUN',xsp_lang:'en-US'}
  }}
  if(!current())throw new AccountError('invalidKey')
  const data=await readAccountResponse(await request(endpoint,{...options,method:'POST',headers,
    body:new URLSearchParams({region:'cn-beijing',sec_token:token,params:JSON.stringify(params)}).toString()}))
  if(!current())throw new AccountError('invalidKey')
  const result={...meter('bailian',data),identity:masked(user.email)??masked(user.userId)}
  const output=JSON.stringify(result)
  if(output.includes(token)||csrf&&output.includes(csrf))throw new AccountError('invalidReading')
  return result
}
