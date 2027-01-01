// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash,randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {execFile,spawn} from 'node:child_process'
import {promisify,stripVTControlCharacters} from 'node:util'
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

// New clients use only documented sign-in subcommands. Check help first:
// some agent CLIs treat an unknown command as a prompt.
export const loginCommands={
  grok:['grok','login','--oauth'],
  'meta-muse':['muse','login'],
  copilot:['copilot','login','--web-flow'],
  antigravity:['agy','login'],
  'ark-coding-plan':['arkcli','auth','login'],
  kiro:['kiro-cli','login','--license','free'],
  'kimi-code':['kimi','login','--region']
} as const

export type DeviceNotice=(code:string,page?:string)=>void
export class MuseKeychainError extends Error{}
type Region='mainland-cn'|'global'

// Only a short, explicitly labeled user code may be shown in a native dialog.
// Never send login output, URLs, codes or credentials to the renderer.
export function deviceNotice(id:string,region:Region|undefined,text:string){
  const clean=stripVTControlCharacters(text)
  const code=/(?:enter (?:this |the )?code|confirm this code matches|user code|verification code)[: ]+\s*([A-Z0-9]{4}-?[A-Z0-9]{4})(?=\s|$)/i.exec(clean)?.[1]
  if(!code||!['meta-muse','kimi-code'].includes(id))return
  const hosts=id==='meta-muse'?['auth.meta.com','www.meta.com','meta.com']:
    region==='global'?['auth.kimi.ai','kimi.ai','www.kimi.ai']:['auth.kimi.com','kimi.com','www.kimi.com']
  for(const [raw] of clean.matchAll(/https:\/\/[^\s<>"]{1,2048}/g)){
    try{
      const page=new URL(raw)
      if(hosts.includes(page.hostname)&&!page.port&&!page.username&&!page.password&&
        !page.hash&&!/redirect|return_url|access_token|id_token/i.test(page.search))return {code,page:page.href}
    }catch{}
  }
  return {code}
}

export async function browserLogin(id:keyof typeof loginCommands,paths:ClientPaths,signal:AbortSignal,
 notice:DeviceNotice,region?:Region){
  signal.throwIfAborted()
  if(!Object.hasOwn(loginCommands,id))throw Error()
  const [name,...fixed]=loginCommands[id]
  const launch=launcher(name,paths)
  if(!launch)throw Error()
  const {file,env}=launch
  for(const key of Object.keys(env)){
    if(/^(?:GITHUB_|GH_|COPILOT_|MUSE_|GROK_|XAI_|AGY_|GOOGLE_|KIMI_|AWS_|ARK_|VOLCENGINE_|VOLC_ACCESS|CURSOR_)|(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN)$/i.test(key))delete env[key]
  }
  // Authorize the same client profile that supplied the signed-out result.
  if(id==='copilot'&&paths.env.COPILOT_HOME)env.COPILOT_HOME=paths.env.COPILOT_HOME
  if(id==='kimi-code'){
    if(region!=='mainland-cn'&&region!=='global')throw Error()
    if(paths.env.KIMI_CODE_HOME)env.KIMI_CODE_HOME=paths.env.KIMI_CODE_HOME
  }
  Object.assign(env,{NO_COLOR:'1',GROK_DISABLE_AUTOUPDATER:'1',MUSE_NO_AUTO_UPDATE:'1',AGY_CLI_DISABLE_AUTO_UPDATE:'true'})
  const options={env,cwd:paths.home,windowsHide:true,signal}
  async function help(args:string[]){
    // Kiro and Kimi may first run here after installation and OS verification.
    const {stdout,stderr}=await promisify(execFile)(file,[...args,'--help'],{...options,timeout:args.length?5000:15000,maxBuffer:128*1024})
    return stripVTControlCharacters(stdout+'\n'+stderr)
  }
  const top=await help([])
  if(!(id==='ark-coding-plan'?/^\s+auth\s/m:/^\s+login\s/m).test(top))throw Error()
  const args:string[]=[...fixed]
  const flag=args.findIndex(arg=>arg.startsWith('--'))
  if(flag>0&&!((await help(args.slice(0,flag))).split(/\s+/).includes(args[flag])))throw Error()
  if(id==='kimi-code')args.push(region!)
  signal.throwIfAborted()
  const child=spawn(file,args,{...options,stdio:['pipe','pipe','pipe']})
  let output='',shown=false,opened=false
  const onData=(chunk:Buffer)=>{
    if(signal.aborted||id!=='meta-muse'&&id!=='kimi-code')return
    output=(output+chunk.toString()).slice(-8192)
    if(!opened&&/press enter to open (?:it in )?your browser/i.test(stripVTControlCharacters(output))){
      opened=true
      child.stdin.write('\n')
    }
    if(shown)return
    const message=deviceNotice(id,region,output)
    if(message){
      shown=true
      notice(message.code,message.page)
    }
  }
  child.stdout.on('data',onData)
  child.stderr.on('data',onData)
  child.stdin.on('error',()=>{})
  await new Promise<void>((resolve,reject)=>{
    child.once('error',reject)
    child.once('close',code=>{
      if(code===0&&!signal.aborted)return resolve()
      if(!signal.aborted&&id==='meta-muse'&&/keychain (?:write failed|read-back verify failed|did not answer|became unavailable)|failed to (?:save|write)[^\r\n]{0,100}keychain/i.test(stripVTControlCharacters(output))){
        return reject(new MuseKeychainError())
      }
      reject(Error())
    })
  })
}
