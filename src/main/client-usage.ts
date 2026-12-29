// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {existsSync,lstatSync,readFileSync,readdirSync,accessSync,constants} from 'node:fs'
import {join,delimiter,isAbsolute} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {createMessageConnection,StreamMessageReader,StreamMessageWriter} from 'vscode-jsonrpc/node'
import {AccountError,adapters,meter} from './adapters.ts'
import {readAccountResponse} from './account-query.ts'
import type {Monitor} from '../shared/connections.ts'

export type ClientID=Extract<Monitor,{auth:'client'}>['id']
export type ClientPaths={home:string,appData:string,env:NodeJS.ProcessEnv}
const signedOut={left:null,error:'clientSignedOut'}
const unavailable={left:null,error:'clientUnavailable'}
const execute=promisify(execFile)

export function launcher(name:string,{home,env}:ClientPaths){
  // An Electron process started before installation may have an older PATH.
  const search=env.PATH??(process.platform==='win32'?env.Path:undefined)
  const bins=[join(home,'.local/bin'),...(process.platform==='win32'?
    [join(env.LOCALAPPDATA||home,'Microsoft/WinGet/Links')]:['/opt/homebrew/bin','/usr/local/bin']),
    ...(search||'').split(delimiter)]
  if(name==='grok')bins.push(join(home,'.grok','bin'))
  if(name==='agy'&&process.platform==='win32'&&env.LOCALAPPDATA)bins.push(join(env.LOCALAPPDATA,'agy','bin'))
  if(process.platform!=='win32'){
    if(env.NVM_BIN)bins.push(env.NVM_BIN)
    const root=join(env.NVM_DIR||join(home,'.nvm'),'versions/node')
    try{
      for(const version of readdirSync(root).filter(v=>/^v\d+\.\d+\.\d+$/.test(v)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))){
        bins.push(join(root,version,'bin'))
      }
    }catch{}
  }
  for(const dir of bins.filter(isAbsolute)){
    const file=join(dir,name+(process.platform==='win32'?'.exe':''))
    try{
      accessSync(file,constants.X_OK)
      if(lstatSync(file).isDirectory())continue
      return {file,env:{...env,PATH:[dir,search].filter(Boolean).join(delimiter)}}
    }catch{}
  }
}

function json(file:string){
  const info=lstatSync(file)
  if(!info.isFile()||info.size>1024*1024)throw Error()
  return JSON.parse(readFileSync(file,'utf8'))
}

export function masked(value:unknown){
  if(typeof value!=='string'||!value.trim())return
  const email=/^([\w.+-])[\w.+-]*(@[\w.-]{1,64})$/.exec(value)
  if(email)return email[1]+'•••'+email[2]
  if(/^[a-z\d_-]{1,64}$/i.test(value))return value.slice(0,2)+'•••'
}

function cursor(appData:string){
  const file=join(appData,'Cursor','User','globalStorage','state.vscdb')
  if(!existsSync(file))return
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const email=db.prepare("SELECT value FROM ItemTable WHERE key='cursorAuth/cachedEmail'").get()?.value
    const identity=masked(email)
    return identity?{identity,left:null,notice:'cachedAccount'}:{left:null,notice:'noCachedAccount'}
  }finally{db.close()}
}

async function kimi({home,env}:ClientPaths,request:typeof fetch){
  const root=env.KIMI_CODE_HOME||join(home,'.kimi-code')
  if(!isAbsolute(root)||!existsSync(root))return
  const file=join(root,'credentials','kimi-code.json')
  if(!existsSync(file))return signedOut
  const stored=json(file)
  if(typeof stored?.expires_at==='number'&&stored.expires_at*1000<=Date.now())return signedOut
  const token=stored?.access_token
  if(typeof token!=='string'||!/^[!-~]{1,8192}$/.test(token))return signedOut
  const {cn,global}=adapters['kimi-code']
  const base=env.KIMI_CODE_BASE_URL?.replace(/\/+$/,'')
  if(base&&base!==cn&&base!==global)return unavailable
  if(env.KIMI_OAUTH_HOST||env.KIMI_CODE_OAUTH_HOST)return unavailable
  const data=await readAccountResponse(await request((base===global?global:cn)+'/usages',{
    method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000)
  }))
  if(!existsSync(file)||json(file)?.access_token!==token)return signedOut
  return meter('kimi-code',data)
}

async function claude(exe:string,{home,env}:ClientPaths){
  const options={cwd:home,env,windowsHide:true,timeout:8000,maxBuffer:65536}
  let output
  try{output=(await execute(exe,['auth','status'],options)).stdout}
  catch(error){output=(error as {stdout?:string}).stdout}
  const auth=JSON.parse(output||'{}')
  if(auth.loggedIn===false)return signedOut
  if(auth.loggedIn!==true)return unavailable
  const identity=masked(auth.email)
  const pending={identity,left:null,notice:'statusLineWaiting'}
  const file=join(env.CLAUDE_CONFIG_DIR||join(home,'.claude'),'arguslens-limits.json')
  if(!isAbsolute(file)||!existsSync(file))return pending
  const {at,limits}=json(file)
  if(!Number.isSafeInteger(at)||at>Date.now()||Date.now()-at>=60000||!limits)return pending
  const reading=meter('claude-code',limits)
  return {...reading,identity,at}
}

// Use only the account methods of the Copilot SDK stdio protocol. Never open an agent session.
async function copilot(exe:string,{home,env}:ClientPaths){
  const child=spawn(exe,['--headless','--no-auto-update','--stdio'],{
    cwd:home,env,windowsHide:true,stdio:['pipe','pipe','ignore']
  })
  const rpc=createMessageConnection(new StreamMessageReader(child.stdout),new StreamMessageWriter(child.stdin))
  const timer=setTimeout(()=>child.kill('SIGKILL'),10000)
  const stop=()=>rpc.dispose()
  child.on('error',stop)
  child.stdin.on('error',stop)
  child.on('close',stop)
  rpc.listen()
  try{
    await rpc.sendRequest('connect',{})
    const auth=await rpc.sendRequest<any>('auth.getStatus',{})
    if(auth.isAuthenticated===false)return signedOut
    if(auth.isAuthenticated!==true)return unavailable
    const reading=meter('copilot',await rpc.sendRequest('account.getQuota',{}))
    return {...reading,identity:masked(auth.activeLogin??auth.login)}
  }finally{
    clearTimeout(timer)
    rpc.dispose()
    child.kill()
  }
}

export async function clientUsage(id:ClientID,paths:ClientPaths,request:typeof fetch){
  try{
    if(id==='cursor')return cursor(paths.appData)
    if(id==='kimi-code')return await kimi(paths,request)
    if(id!=='claude-code'&&id!=='copilot')return
    const launch=launcher(id==='copilot'?'copilot':'claude',paths)
    if(!launch)return
    const {file,env}:{file:string,env:NodeJS.ProcessEnv}=launch
    // Prefer the interactive client login over inherited automation credentials.
    for(const key of ['GH_TOKEN','GITHUB_TOKEN','COPILOT_GITHUB_TOKEN','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN'])delete env[key]
    return id==='copilot'?await copilot(file,{...paths,env}):await claude(file,{...paths,env})
  }catch(error){
    // The local database only supplies a hint. Dashboard failures come from cursorReading.
    if(id==='cursor')return {left:null,notice:'cursorCacheUnavailable'}
    if(error instanceof AccountError&&error.code==='invalidKey')return signedOut
    return unavailable
  }
}
