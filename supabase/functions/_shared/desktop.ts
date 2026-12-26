// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Buffer} from 'node:buffer'

export type Config={url:string,anon:string,service:string,released?:{Mac?:boolean,Windows?:boolean}}
export const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export function reply(status:number,body:object={}){
  return Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
}

export async function input(req:Request,limit:number){
  if(!req.body||Number(req.headers.get('content-length'))>limit)throw 413
  let size=0
  const chunks=[]
  for await(const chunk of req.body){
    size+=chunk.length
    if(size>limit)throw 413
    chunks.push(chunk)
  }
  try{
    const data=JSON.parse(Buffer.concat(chunks).toString())
    if(!data||typeof data!=='object'||Array.isArray(data))throw 400
    return data
  }catch{throw 400}
}

// Call only after GoTrue has authenticated this exact token or issued it.
export function identity(access:string,owner:string){
  const {sub,session_id:session}=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString())
  if(!uuid.test(owner)||sub!==owner||typeof session!=='string'||!uuid.test(session))throw 401
  return {owner,session}
}

export function exchangeWith(config:Config,request:typeof fetch){
  const {url,service}=config
  return async (p:object)=>{
    const response=await request(url+'/rest/v1/rpc/mac_exchange',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({p})
    })
    if(!response.ok)throw [403,409].includes(response.status)?403:503
    return response.json()
  }
}
