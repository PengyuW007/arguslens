// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {readAccountResponse} from './account-query.ts'
import {AccountError,meter} from './adapters.ts'

// Use only the temporary China dashboard session. The short-lived grant never leaves this check.
export async function traeReading(request:typeof fetch,current:()=>boolean){
  const signal=AbortSignal.timeout(10000)
  async function post(path:string,body:object,token?:string){
    if(!current())throw new AccountError('invalidKey')
    const response=await request('https://api.trae.cn'+path,{
      method:'POST',credentials:'include',redirect:'error',cache:'no-store',signal,
      headers:{Accept:'application/json','Content-Type':'application/json',Origin:'https://www.trae.cn',
        Referer:'https://www.trae.cn/',...(token?{Authorization:'Cloud-IDE-JWT '+token}:{})},
      body:JSON.stringify(body)
    })
    const value=await readAccountResponse(response)
    if(!current()||value?.code===1001||value?.ResponseMetadata?.Error?.Code==='Unauthorized'||
      value?.is_guest===true||value?.Result?.is_guest===true||value?.success===false)throw new AccountError('invalidKey')
    if(value?.ResponseMetadata?.Error||value?.error||value?.code!=null&&value.code!==0)throw new AccountError('invalidReading')
    return value
  }
  const token=(await post('/cloudide/api/v3/common/GetUserToken',{}))?.Result?.Token
  if(typeof token!=='string'||!/^[!-~]{1,16384}$/.test(token))throw new AccountError('invalidKey')
  const data=await post('/trae/api/v2/pay/user_current_entitlement_list',{require_usage:true,full_data:true},token)
  return meter('trae-cn',data)
}
