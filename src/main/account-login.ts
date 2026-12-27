// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash,randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {readAccountResponse} from './account-query.ts'
import {launcher,type ClientPaths} from './client-usage.ts'
import {startCodex} from './quotas.ts'

type OpenBrowser=(url:string)=>Promise<void>
const nonce=()=>randomBytes(32).toString('base64url')

export async function authorizeRouter(open:OpenBrowser,signal:AbortSignal,request=fetch){
  signal.throwIfAborted()
  const verifier=nonce(),state=nonce()
  const server=createServer()
  try{
    const code=await new Promise<string>((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(Error()),{once:true})
      server.once('error',reject)
      server.listen(0,'127.0.0.1',()=>{
        const address=server.address()
        if(!address||typeof address==='string')return reject(Error())
        const host='localhost:'+address.port
        const callback='http://'+host+'/callback'
        let used=false
        server.on('request',(req,res)=>{
          res.setHeader('Cache-Control','no-store')
          res.setHeader('Referrer-Policy','no-referrer')
          res.setHeader('Content-Type','text/plain; charset=utf-8')
          if(used||req.method!=='GET'||req.headers.host!==host||!req.url?.startsWith('/callback?')){
            res.writeHead(404).end()
            return
          }
          const params=new URLSearchParams(req.url.slice('/callback?'.length))
          if(params.get('state')!==state){
            res.writeHead(400).end('Invalid sign-in. Return to ArgusLens to retry or cancel.')
            return
          }
          used=true
          res.end('Return to ArgusLens to check your connection.')
          const value=params.get('code')
          if(!value||params.has('error'))reject(Error())
          else resolve(value)
        })
        const params=new URLSearchParams({callback_url:callback,state,key_label:'ArgusLens',
          code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'})
        open('https://openrouter.ai/auth?'+params).catch(reject)
      })
    })
    const response=await request('https://openrouter.ai/api/v1/auth/keys',{
      method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code,code_verifier:verifier,code_challenge_method:'S256'})
    })
    const {key}=await readAccountResponse(response)
    if(typeof key!=='string'||!key.startsWith('sk-or-'))throw Error()
    return key
  }finally{
    server.close()
    server.closeAllConnections()
  }
}

export async function loginClient(id:'codex'|'claude-code',paths:ClientPaths,signal:AbortSignal){
  function start(exe:string,environment:NodeJS.ProcessEnv){
    const env={...environment}
    for(const key of ['OPENAI_API_KEY','CODEX_API_KEY','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN'])delete env[key]
    return spawn(exe,id==='codex'?['login']:['auth','login'],{
      cwd:paths.home,env,stdio:'ignore',windowsHide:true,signal
    })
  }
  signal.throwIfAborted()
  const command=id==='claude-code'?launcher('claude',paths):undefined
  if(id==='claude-code'&&!command)throw Error()
  const child=command?start(command.file,command.env):
    (await startCodex(paths.home,paths.env,()=>!signal.aborted,({exe,env})=>start(exe,env))).proc
  await new Promise<void>((resolve,reject)=>{
    child.once('error',reject)
    child.once('exit',code=>code===0?resolve():reject(Error()))
  })
}
