// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountError,adapters,credits,meter} from './adapters.ts'
import {hubOrganization,validProviderKey,xaiKey,isDashScope,workspaceId,type Monitor} from '../shared/connections.ts'

type KeyID=Extract<Monitor,{auth:'key'}>['id']
const maxBytes=8*1024*1024

// Check the grant against the immutable user or organization ID. A masked
// username or a membership alone does not authorize a billing request.
function hubIdentity(profile:any,organization?:string){
  const token=profile?.auth?.accessToken
  const fine=token?.fineGrained
  const denied=()=>{throw new AccountError('permissionDenied')}
  if(profile?.error||profile?.type!=='user'||profile.auth?.type!=='access_token'||token?.role!=='fineGrained'||
    !Array.isArray(fine?.scoped)||fine.canReadGatedRepos===true||
    fine.global!=null&&(!Array.isArray(fine.global)||fine.global.length))return denied()
  const type=organization?'org':'user'
  if(organization&&!Array.isArray(profile.orgs))return denied()
  const account=organization?profile.orgs.find((org:any)=>org?.type==='org'&&org.name===organization):profile
  if(!account||typeof account.name!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(account.name)||
    typeof account.id!=='string'||!/^[a-f0-9]{24}$/.test(account.id))return denied()
  // The Hub may include entities with empty permission lists.
  const grants=fine.scoped.filter((s:any)=>!Array.isArray(s?.permissions)||s.permissions.length)
  const grant=grants[0]
  if(grants.length!==1||grant?.entity?.type!==type||grant.entity._id!==account.id||
    !Array.isArray(grant.permissions)||grant.permissions.length!==1||grant.permissions[0]!==type+'.billing.read')return denied()
  if(profile.auth.expiresAt!=null&&!(Date.parse(profile.auth.expiresAt)>Date.now()))throw new AccountError('invalidKey')
  return (organization?'Organization ':'')+account.name.slice(0,2)+'...'
}

export async function readAccountResponse(response:Response){
  if(!response.ok||!response.body){
    await response.body?.cancel()
    throw new AccountError(response.status===401?'invalidKey':response.status===403?'permissionDenied':
      response.status===429?'tooManyChecks':response.status>=500?'serviceUnavailable':'checkKey')
  }
  const chunks:Uint8Array[]=[]
  let size=0
  for await(const chunk of response.body){
    size+=chunk.byteLength
    if(size>maxBytes)throw new AccountError('invalidReading')
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''))}
  catch{throw new AccountError('invalidReading')}
}

export async function queryAccount(id:KeyID,key:string,request:typeof fetch,checkCredits=true,workspace?:string){
  if(!Object.hasOwn(adapters,id)||!adapters[id].url||!key)throw new AccountError('checkKey')
  if(!validProviderKey(id,key))throw new AccountError('invalidKey')
  const adapter=adapters[id]
  const header='header' in adapter?adapter.header:'bearer'
  const headers:Record<string,string>=header==='google'?{'x-goog-api-key':key}:
    header==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:
    {Authorization:header==='raw'?key:(header==='fal'?'Key ':'Bearer ')+key}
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
  let identity
  let data
  if(id==='huggingface-org'||id==='huggingface'){
    if(id==='huggingface-org'&&!hubOrganization(workspace))throw new AccountError('checkKey')
    const profile=await get('https://huggingface.co/api/whoami-v2')
    identity=hubIdentity(profile,id==='huggingface-org'?workspace:undefined)
    data=await get(adapter.url.replace('{organization}',workspace??''))
  }else if(id==='xai'){
    if(!xaiKey(key))throw new AccountError('invalidKey')
    const grant=await get(adapter.url)
    // scopeId is authoritative. The deprecated teamId must agree if present.
    const team=grant?.scopeId
    if(grant?.error||grant?.scope!=='SCOPE_TEAM'||typeof team!=='string'||
       !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(team)||(grant.teamId!=null&&grant.teamId!==team)||
       !Array.isArray(grant.acls)||grant.acls.length!==1||grant.acls[0]!=='team-token:endpoint:ListPrepaidBalanceChanges')
      throw new AccountError('permissionDenied')
    identity='Team ...'+team.slice(-6)
    data=await get('https://management-api.x.ai/v1/billing/teams/'+team+'/prepaid/balance')
    if(data?.changes!=null&&(!Array.isArray(data.changes)||data.changes.some((c:any)=>c?.teamId!=null&&c.teamId!==team)))
      throw new AccountError('invalidReading')
  }else data=isDashScope(id)?await limits():await get(adapter.url)
  let result
  try{
    result=meter(id,data)
    // Reject reflected credentials even in a nominally successful model list.
    if(JSON.stringify(result).includes(JSON.stringify(key).slice(1,-1)))throw new AccountError('invalidReading')
  }catch(error){
    throw error instanceof AccountError?error:new AccountError('invalidReading')
  }
  if(identity)return {...result,identity}
  if(id!=='openrouter')return result
  // A normal key can read its own spend even if account credits are restricted.
  if(!checkCredits)return {...result,creditError:'permissionDenied'}
  try{
    return {...result,account:credits(await get('https://openrouter.ai/api/v1/credits'))}
  }catch(error){
    return {...result,creditError:error instanceof AccountError?error.code:'checkKey'}
  }
}
