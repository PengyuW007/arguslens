// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountError,adapters,credits,meter} from './adapters.ts'
import {isDashScope,workspaceId,type Monitor} from '../shared/connections.ts'

type KeyID=Extract<Monitor,{auth:'key'}>['id']
const maxBytes=8*1024*1024

export async function readAccountResponse(response:Response){
  if(!response.ok||!response.body){
    await response.body?.cancel()
    throw new AccountError(response.status===401?'invalidKey':response.status===403?'permissionDenied':
      response.status===429?'tooManyChecks':'checkKey')
  }
  const chunks:Uint8Array[]=[]
  let size=0
  for await(const chunk of response.body){
    size+=chunk.byteLength
    if(size>maxBytes)throw new AccountError('invalidReading')
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
  catch{throw new AccountError('invalidReading')}
}

export async function queryAccount(id:KeyID,key:string,request:typeof fetch,checkCredits=true,workspace?:string){
  if(!Object.hasOwn(adapters,id)||!adapters[id].url||!key)throw new AccountError('checkKey')
  const adapter=adapters[id]
  const header='header' in adapter?adapter.header:'bearer'
  const headers:Record<string,string>=header==='google'?{'x-goog-api-key':key}:
    header==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:
    {Authorization:header==='raw'?key:'Bearer '+key}
  const signal=AbortSignal.timeout(10000)
  async function get(url:string){
    return readAccountResponse(await request(url,{method:'GET',redirect:'error',credentials:'omit',signal,headers}))
  }
  async function limits(){
    if(!workspaceId(workspace)||key.startsWith('sk-sp-'))throw new AccountError('checkKey')
    const endpoint=adapter.url.replace('{workspace}',workspace)
    const quotas=[]
    let total
    // Never follow response URLs. Bound pages and share one timeout for the check.
    for(let page=1;page<=10;page++){
      const reply=await get(endpoint+'?page_no='+page+'&page_size=100')
      const output=reply?.output
      if(reply?.success!==true||output?.page_no!==page||!Number.isSafeInteger(output.total)||
        (page>1&&total!==output.total)||!Array.isArray(output.quotas)||output.quotas.length>100||
        output.quotas.some((item:any)=>item?.workspace_id!==workspace))throw new AccountError('invalidReading')
      total=output.total
      quotas.push(...output.quotas)
      if(quotas.length>=total)break
      if(!output.quotas.length)throw new AccountError('invalidReading')
    }
    return {success:true,output:{total,quotas}}
  }
  const data=isDashScope(id)?await limits():await get(adapter.url)
  let result
  try{
    result=meter(id,data)
    // Reject reflected credentials even in a nominally successful model list.
    if(JSON.stringify(result).includes(JSON.stringify(key).slice(1,-1)))throw new AccountError('invalidReading')
  }catch(error){
    throw error instanceof AccountError?error:new AccountError('invalidReading')
  }
  if(id!=='openrouter')return result
  // A normal key can read its own spend even if account credits are restricted.
  if(!checkCredits)return {...result,creditError:'permissionDenied'}
  try{
    return {...result,account:credits(await get('https://openrouter.ai/api/v1/credits'))}
  }catch(error){
    return {...result,creditError:error instanceof AccountError?error.code:'checkKey'}
  }
}
