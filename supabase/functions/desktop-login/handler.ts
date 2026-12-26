// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {type Config,exchangeWith,identity,input,reply,uuid} from '../_shared/desktop.ts'

// A desktop sign-in is a fresh account authorization. No existing session,
// refresh grant or user metadata can be presented to upgrade a reader.
export function desktopLogin(config:Config,request=fetch){
  const {url,anon,service}=config
  const exchange=exchangeWith(config,request)
  return async (req:Request)=>{
    if(req.method!=='POST')return reply(405)
    if(!url||!anon||!service)return reply(503)
    if(req.headers.has('origin')||!req.headers.get('content-type')?.startsWith('application/json'))return reply(400)
    try{
      const {device,platform,key,intent,method,email,password,auth_code,code_verifier}=await input(req,16384)
      if(typeof device!=='string'||!uuid.test(device)||typeof intent!=='string'||!uuid.test(intent)||
        typeof key!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(key)||
        platform!=='Mac'&&platform!=='Windows')return reply(400)
      let grant
      if(method==='password'&&typeof email==='string'&&email.length<=254&&
        typeof password==='string'&&password.length>0&&password.length<=1024){
        grant={email,password}
      }else if(method==='pkce'&&typeof auth_code==='string'&&auth_code.length>0&&auth_code.length<=1024&&
        typeof code_verifier==='string'&&/^[A-Za-z0-9_-]{43}$/.test(code_verifier)){
        grant={auth_code,code_verifier}
      }else return reply(400)

      // Fixed same-project Auth endpoint and public key. Never forward caller
      // headers, service credentials, provider tokens or arbitrary grant types.
      const response=await request(url+'/auth/v1/token?grant_type='+method,{
        method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
        headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify(grant)
      })
      if(!response.ok)return reply(response.status===429?429:response.status>=500?503:400)
      const {access_token,refresh_token,expires_in,user}=await response.json()
      if(!user?.email||!access_token||!refresh_token||!Number.isFinite(expires_in))return reply(503)
      const account=identity(access_token,user.id)
      await exchange({action:'login',project:url,...account,device,platform,key,intent})
      return reply(200,{user:{id:user.id,email:user.email},access_token,refresh_token,expires_in})
    }catch(error){
      return reply(error===413||error===400?error:503)
    }
  }
}
