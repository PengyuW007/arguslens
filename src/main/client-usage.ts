// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {realpathSync,statSync,existsSync,lstatSync,readFileSync,readdirSync,accessSync,constants} from 'node:fs'
import {join,isAbsolute,dirname} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {createMessageConnection,StreamMessageReader,StreamMessageWriter} from 'vscode-jsonrpc/node'
import {AccountError,adapters,meter} from './adapters.ts'
import {readAccountResponse} from './account-query.ts'
import {localPath} from './codex-launcher.ts'
import {managedBinary} from './client-install.ts'
import type {Monitor} from '../shared/connections.ts'

export type ClientID=Extract<Monitor,{auth:'client'}>['id']
export type ClientPaths={home:string,appData:string,env:NodeJS.ProcessEnv,systemBins?:string[]}
const signedOut={left:null,error:'clientSignedOut'}
const unavailable={left:null,error:'clientUnavailable'}
const execute=promisify(execFile)

// Resolve the native binary recorded by Meta's Windows launcher. Never run
// the .cmd shim, a PowerShell script or an arbitrary path from the marker.
function museBinary(dir:string){
  const marker=join(dir,'.muse-version')
  const info=lstatSync(marker)
  if(!info.isFile()||info.size>96)return
  const version=readFileSync(marker,'utf8').trim()
  if(!/^\d+\.\d+\.\d+-R\d+(?:\.\d+)?$/.test(version))return
  const file=join(dir,'muse-bin-'+version+'.exe')
  if(lstatSync(file).isFile())return file
}

// npm's Windows shims need a shell. Only accept the matching native package
// under the user's global prefix, with no links escaping the package tree.
function npmBinary(name:string,root:string){
  if(!['x64','arm64'].includes(process.arch)||!lstatSync(root).isDirectory())return
  const owner=name==='arkcli'?'@volcengine/ark-cli':name==='copilot'?'@github/copilot':
    name==='claude'?'@anthropic-ai/claude-code':undefined
  if(!owner)return
  const base=join(root,'node_modules',owner)
  function regular(file:string){
    for(let dir=dirname(file);dir!==root;dir=dirname(dir)){
      if(dir===dirname(dir)||!lstatSync(dir).isDirectory())throw Error()
    }
    const stat=lstatSync(file)
    if(!stat.isFile()||!stat.size)throw Error()
    return file
  }
  const parent=json(regular(join(base,'package.json')))
  if(parent.name!==owner||typeof parent.version!=='string'||!parent.version)return
  if(name==='claude')return regular(join(base,'bin','claude.exe'))
  const pkg=owner+'-win32-'+process.arch
  if(parent.optionalDependencies?.[pkg]!==parent.version)return
  const target=join(base,'node_modules',pkg)
  const child=json(regular(join(target,'package.json')))
  if(child.name!==pkg||child.version!==parent.version||child.os?.length!==1||child.os[0]!=='win32'||
     child.cpu?.length!==1||child.cpu[0]!==process.arch)return
  const arch=process.arch==='x64'?'amd64':'arm64'
  return regular(join(target,name==='copilot'?'copilot.exe':'bin/arkcli-windows-'+arch+'.exe'))
}

export function launcher(name:string,{home,env,systemBins=[]}:ClientPaths,platform=process.platform){
  // A GUI process may have started before the installer updated PATH.
  const windows=platform==='win32'
  const separator=windows?';':':'
  const search=env.PATH??(windows?env.Path:undefined)
  const bins=[join(home,'.local/bin')]
  if(name==='kimi')bins.push(join(home,'.kimi-code','bin'))
  if(name==='muse'&&env.MUSE_INSTALL_DIR&&localPath(env.MUSE_INSTALL_DIR))bins.unshift(env.MUSE_INSTALL_DIR)
  let museInstall:string|undefined
  if(name==='grok')bins.push(join(home,'.grok','bin'))
  if(windows){
    const local=env.LOCALAPPDATA
    if(local&&localPath(local)){
      if(name==='agy'||name==='aihubmix')bins.push(join(local,name,'bin'))
      if(name==='muse')bins.push(museInstall=join(local,'Programs','muse'))
      bins.push(join(local,'Microsoft/WinGet/Links'))
    }
  }else bins.push(...systemBins)
  const inherited=[]
  for(const entry of (search||'').split(separator)){
    const bin=windows?entry.replace(/^"([^"]+)"$/,'$1'):entry
    if(localPath(bin))inherited.push(bin)
  }
  bins.push(...inherited)
  if(!windows){
    if(env.NVM_BIN)bins.push(env.NVM_BIN)
    for(const base of new Set([env.NVM_DIR,join(home,'.nvm')])){
      if(!base||!localPath(base))continue
      const root=join(base,'versions/node')
      try{
        for(const version of readdirSync(root).filter(v=>/^v\d+\.\d+\.\d+$/.test(v)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))){
          bins.push(join(root,version,'bin'))
        }
      }catch{}
    }
  }
  const npm=windows&&env.APPDATA&&localPath(env.APPDATA)?join(env.APPDATA,'npm'):undefined
  if(npm&&['arkcli','copilot','claude'].includes(name))bins.push(npm)
  for(const dir of new Set(bins.filter(localPath))){
    let file=join(dir,name+(windows?'.exe':''))
    try{
      // A desktop Muse.exe can share the installer directory on Windows.
      // Only the native version selected by the CLI marker belongs here.
      if(windows&&(dir.toLowerCase()===museInstall?.toLowerCase()||!existsSync(file))){
        const native=name==='muse'?museBinary(dir):dir===npm?npmBinary(name,dir):undefined
        if(!native)continue
        file=native
      }
      accessSync(file,constants.X_OK)
      // On a case-insensitive Mac, "muse" can resolve to Muse.app's GUI.
      if(!statSync(file).isFile()||/\.app[\\/]Contents[\\/]MacOS[\\/]/i.test(realpathSync(file)))continue
      const child={...env}
      if(windows)for(const key of Object.keys(child))if(key.toUpperCase()==='PATH')delete child[key]
      child.PATH=[...new Set([dir,...inherited,...(windows?[]:['/usr/bin','/bin'])])].join(separator)
      return {file,env:child}
    }catch{}
  }
  const file=name!=='opencode'&&localPath(home)&&managedBinary(home,name,platform)
  if(file){
    try{
      accessSync(file,constants.X_OK)
      return {file,env:{...env}}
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

// Kimi Code scopes non-default OAuth files to the issuer and API origin.
// Never try one region's token on a second server or scan arbitrary profiles.
function kimiGrant(root:string,env:NodeJS.ProcessEnv){
  const {cn,global}=adapters['kimi-code']
  const base=env.KIMI_CODE_BASE_URL?.replace(/\/+$/,'')
  if(base&&base!==cn&&base!==global||env.KIMI_OAUTH_HOST||env.KIMI_CODE_OAUTH_HOST)return unavailable
  const dir=join(root,'credentials')
  const scoped=(oauthHost:string)=>{
    const key=createHash('sha256').update(JSON.stringify({oauthHost,baseUrl:global})).digest('hex').slice(0,16)
    return {url:global,file:join(dir,'kimi-code-env-'+key+'.json')}
  }
  const grants=[{url:cn,file:join(dir,'kimi-code.json')},scoped('https://auth.kimi.ai'),scoped('https://auth.kimi.com')]
    .filter(g=>(!base||g.url===base)&&existsSync(g.file))
  if(grants.length>1)return {left:null,error:'kimiRegion'}
  return grants[0]??signedOut
}

async function kimi(paths:ClientPaths,request:typeof fetch){
  const {home,env}=paths
  const root=env.KIMI_CODE_HOME||join(home,'.kimi-code')
  if(!isAbsolute(root))return unavailable
  if(!existsSync(root))return launcher('kimi',paths)?signedOut:undefined
  const grant=kimiGrant(root,env)
  if(!('file' in grant))return grant
  const {file,url}=grant
  const stored=json(file)
  if(stored?.revoked_reason_code!=null)return signedOut
  const expires=stored?.expires_at
  const expired=()=>expires!=null&&(!Number.isFinite(expires)||(expires>=1e12?expires:expires*1000)<=Date.now())
  if(expired())return signedOut
  const token=stored?.access_token
  if(typeof token!=='string'||!/^[!-~]{1,8192}$/.test(token))return signedOut
  const data=await readAccountResponse(await request(url+'/usages',{
    method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000)
  }))
  const current=kimiGrant(root,env)
  if(!('file' in current)||current.file!==file)return signedOut
  const after=json(file)
  if(after?.access_token!==token||after?.expires_at!==expires||after?.revoked_reason_code!=null||expired())return signedOut
  return meter('kimi-code',data)
}

async function claude(exe:string,{home,env}:ClientPaths){
  const options={cwd:home,env,windowsHide:true,timeout:8000,maxBuffer:65536}
  let output
  try{output=(await execute(exe,['auth','status'],options)).stdout}
  catch(error){
    const failure=error as {stdout?:string,killed?:boolean}
    if(failure.killed)return {left:null,error:'clientTimeout'}
    output=failure.stdout
  }
  const auth=JSON.parse(output||'{}')
  if(auth.loggedIn===false)return signedOut
  if(auth.loggedIn!==true)return unavailable
  if(auth.authMethod==='api_key'||auth.authMethod==='apiKey')return {left:null,error:'noQuotaSupport'}
  const identity=masked(auth.email)
  const pending={identity,left:null,notice:'statusLineWaiting'}
  const file=join(env.CLAUDE_CONFIG_DIR||join(home,'.claude'),'arguslens-limits.json')
  if(!isAbsolute(file)||!existsSync(file))return pending
  const {at,limits}=json(file)
  if(!Number.isSafeInteger(at)||at>Date.now()||Date.now()-at>=60000||!limits)return pending
  const reading=meter('claude-code',limits)
  return {...reading,identity,at}
}

// Use the SDK's account and catalog methods. Never open an agent session.
async function copilot(exe:string,{home,env}:ClientPaths,list?:()=>boolean){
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
    if(list){
      if(!list())return unavailable
      const result=await rpc.sendRequest<any>('models.list',{})
      if(!list()||!Array.isArray(result?.models)||result.models.length>256)return unavailable
      const ids=new Set<string>()
      for(const model of result.models){
        if(model?.policy?.state==='disabled'||model?.hidden===true||typeof model?.id!=='string')continue
        if(model.id==='auto'||/^(?:gpt-|claude-|gemini-|o[1-9]|grok-)[a-z0-9.-]{0,60}$/.test(model.id))ids.add(model.id)
      }
      return {models:[...ids]}
    }
    const reading=meter('copilot',await rpc.sendRequest('account.getQuota',{}))
    return {...reading,identity:masked(auth.activeLogin??auth.login)}
  }finally{
    clearTimeout(timer)
    rpc.dispose()
    child.kill()
  }
}

function signedInClient(name:'copilot'|'claude',paths:ClientPaths){
  const launch=launcher(name,paths)
  if(!launch)return
  // Prefer the interactive client login over inherited automation credentials.
  for(const key of ['GH_TOKEN','GITHUB_TOKEN','COPILOT_GITHUB_TOKEN','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_OAUTH_TOKEN'])delete launch.env[key]
  return launch
}

export async function copilotModels(paths:ClientPaths,current:()=>boolean){
  const launch=signedInClient('copilot',paths)
  if(!launch||!current())return []
  const result=await copilot(launch.file,{...paths,env:launch.env},current)
  return 'models' in result?result.models:[]
}

export function clientFailure(error:unknown){
  if(error instanceof AccountError){
    if(error.code==='invalidKey')return signedOut
    if(error.code!=='checkKey')return {left:null,error:error.code}
  }
  if(error instanceof Error&&error.name==='TimeoutError')return {left:null,error:'clientTimeout'}
  return unavailable
}

export async function clientUsage(id:ClientID,paths:ClientPaths,request:typeof fetch){
  try{
    if(id==='cursor')return cursor(paths.appData)
    if(id==='kimi-code')return await kimi(paths,request)
    if(id!=='claude-code'&&id!=='copilot')return
    const launch=signedInClient(id==='copilot'?'copilot':'claude',paths)
    if(!launch)return
    const {file,env}:{file:string,env:NodeJS.ProcessEnv}=launch
    if(id!=='copilot')return await claude(file,{...paths,env})
    const reading=await copilot(file,{...paths,env})
    return 'models' in reading?unavailable:reading
  }catch(error){
    // The local database only supplies a hint. Dashboard failures come from cursorReading.
    if(id==='cursor')return {left:null,notice:'cursorCacheUnavailable'}
    return clientFailure(error)
  }
}
