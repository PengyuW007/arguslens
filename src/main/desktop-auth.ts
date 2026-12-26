// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash,randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {translate} from '../shared/i18n.ts'

const host='127.0.0.1:48929'
const path='/auth/callback'
export function pkce(){
 const verifier=randomBytes(32).toString('base64url')
 return {verifier,challenge:{
   code_challenge:createHash('sha256').update(verifier).digest('base64url'),
   code_challenge_method:'s256'
 }}
}

export async function browserGrant(url:string,provider:'google'|'github',open:(url:string)=>Promise<void>,signal:AbortSignal,
 t:(key:'browserInvalid'|'browserReturn')=>string=key=>translate('en',key)){
 signal.throwIfAborted()
 const {verifier,challenge}=pkce()
 const params=new URLSearchParams({provider,redirect_to:'http://'+host+path,...challenge})
 const server=createServer()
 try{
   const code=await new Promise<string>((resolve,reject)=>{
     let done=false
     signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
     server.once('error',reject)
     server.on('request',(req,res)=>{
       res.setHeader('Cache-Control','no-store')
       res.setHeader('Referrer-Policy','no-referrer')
       res.setHeader('Content-Type','text/plain; charset=utf-8')
       if(done||signal.aborted||req.method!=='GET'||req.headers.host!==host||!req.url?.startsWith(path+'?')){
         res.writeHead(404).end()
         return
       }
       const query=new URLSearchParams(req.url.slice(path.length+1))
       const value=query.get('code')
       if(!query.has('error')&&(!value||value.length>1024||query.getAll('code').length!==1)){
         res.writeHead(400).end(t('browserInvalid'))
         return
       }
       done=true
       res.end(t('browserReturn'))
       if(query.has('error')||!value)reject(Error())
       else resolve(value)
     })
     server.listen({host:'127.0.0.1',port:48929,exclusive:true},()=>{
       if(!signal.aborted)open(url+'/auth/v1/authorize?'+params).catch(reject)
     })
   })
   return {auth_code:code,code_verifier:verifier}
 }finally{
   server.close()
   server.closeAllConnections()
 }
}
