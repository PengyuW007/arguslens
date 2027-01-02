// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFile} from 'node:child_process'
import {existsSync,lstatSync,readFileSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {promisify,stripVTControlCharacters} from 'node:util'
import {desktopApps,type Installations,type Monitor,type OptionalClient} from '../shared/connections.ts'
import {localCodex,localPath} from './codex-launcher.ts'
import {releaseFor} from './tool-releases.ts'
import {meter} from './adapters.ts'
import {readAccountResponse} from './account-query.ts'
import {clientFailure,launcher,masked,type ClientPaths} from './client-usage.ts'

const execute=promisify(execFile)
function tencent(product:string){
  return {file:'tccli',args:['tokenhub','DescribeTokenPlanPersonalPackage','--ProductType',product,
    '--profile','arguslens','--region','ap-guangzhou','--endpoint','tokenhub.tencentcloudapi.com','--output','json']}
}
const agyLog=['--log-file',process.platform==='win32'?'NUL':'/dev/null']
const commands={
  tokenhub:tencent('personal'),
  'tokenhub-hunyuan':tencent('personal-hunyuan'),
  aihubmix:{file:'aihubmix',args:['me','--json','--base-url','https://aihubmix.com']},
  'meta-muse':{file:'muse',args:['usage','--json']},
  'antigravity-credits':{file:'agy',args:[...agyLog,'-p','/credits','--output-format','json']},
  grok:{file:'grok',args:['usage','--json']},
  antigravity:{file:'agy',args:[...agyLog,'usage','--json']},
  'ark-coding-plan':{file:'arkcli',args:['usage','plan','--product','coding-plan','--format','json']}
}
const signedOut={left:null,error:'clientSignedOut'}

// Grok Build 1.x has no usage subcommand. Only accept an unambiguous
// first-party login and never fall back to this file after a 2.x failure.
async function legacyGrok(home:string,request:typeof fetch){
  const file=join(home,'.grok','auth.json')
  function grant(){
    if(!existsSync(file))return
    const info=lstatSync(file)
    if(!info.isFile()||info.size>1024*1024)return
    const logins=JSON.parse(readFileSync(file,'utf8'))
    if(logins['cursor::session'])return
    const entries=Object.entries<any>(logins).filter(([scope])=>
      scope==='https://accounts.x.ai/sign-in'||/^https:\/\/auth\.x\.ai::[\w.-]+$/.test(scope))
    if(entries.length!==1)return
    const login=entries[0][1]
    if(login?.oidc_issuer!=null&&login.oidc_issuer!=='https://auth.x.ai')return
    if(typeof login?.key!=='string'||!/^[!-~]{1,16384}$/.test(login.key))return
    if(login.expires_at!=null&&!(Date.parse(login.expires_at)>Date.now()))return
    return {key:login.key,identity:masked(login.user_id)}
  }
  const login=grant()
  if(!login)return signedOut
  const data=await readAccountResponse(await request('https://cli-chat-proxy.grok.com/v1/billing?format=credits',{
    method:'GET',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+login.key,'X-XAI-Token-Auth':'xai-grok-cli'}
  }))
  if(grant()?.key!==login.key)return signedOut
  const result={...meter('grok',data),identity:login.identity}
  if(JSON.stringify(result).includes(login.key))throw Error()
  return result
}

// Scan known installation locations on dialog open and rescan. No process,
// credential or account request is needed to report a launcher or app hint.
export function clientInstallations(paths:ClientPaths,platform=process.platform){
  const {env,home}=paths
  const dirs:string[]=[]
  if(platform==='darwin')dirs.push(join(home,'Applications'),'/Applications')
  if(platform==='win32'){
    if(env.LOCALAPPDATA&&localPath(env.LOCALAPPDATA))dirs.push(join(env.LOCALAPPDATA,'Programs'))
    for(const dir of [env.ProgramFiles,env['ProgramFiles(x86)']])if(dir&&localPath(dir))dirs.push(dir)
  }
  function hasApp(name:string){
    return dirs.some(dir=>{
      const marker=platform==='darwin'?join(dir,name+'.app','Contents','Info.plist'):join(dir,name,name+'.exe')
      try{return lstatSync(marker).isFile()}catch{return false}
    })
  }
  const cli:Record<string,string>={'claude-code':'claude',copilot:'copilot','kimi-code':'kimi',kiro:'kiro-cli'}
  for(const [id,command] of Object.entries(commands))cli[id]=command.file
  const found:Installations={}
  const available=new Map<string,boolean>()
  for(const id of new Set([...Object.keys(desktopApps),...Object.keys(cli)])){
    const names=desktopApps[id==='antigravity-credits'?'antigravity':id as Monitor['id']]
    const app=names?.some(hasApp)
    if(id==='codex'){
      const command=localCodex(home,env,platform)
      // The Windows Store lookup runs only during an account check.
      if(app||command||platform!=='win32')found.codex={app:app||command?.bundled||undefined,
        cli:command?true:platform==='win32'?undefined:false}
      continue
    }
    const file=cli[id]
    if(file&&!available.has(file))available.set(file,!!launcher(file,paths,platform))
    // Kimi and Kiro can supply a valid local grant without a launcher on PATH.
    const present=available.get(file)
    const detected=(id==='kimi-code'||id==='kiro')&&!present?undefined:present
    if(app||detected!==undefined)found[id]={app:app||undefined,cli:detected}
  }
  for(const id of ['codex',...Object.keys(cli)]){
    const release=releaseFor(id,platform)
    if(release)(found[id]??={}).release=release.version
  }
  return found
}

function versionOf(id:keyof typeof commands,output:string,minimumMusePatch=20){
  const prefix=id==='grok'?/^Grok(?:[ -]Build)?(?:[ -](?:CLI|TUI))?[: ]+\s*/i:
    id==='meta-muse'?/^(?:Meta )?Muse(?:[ -]Code)?(?: CLI)?[: ]+\s*/i:/^(?:Antigravity(?: CLI)?|agy)[: ]+\s*/i
  const banner=stripVTControlCharacters(output).trim().replace(prefix,'')
  // Grok reports its public release in parentheses after the CLI version.
  const value=id==='grok'?banner.replace(/[ \t]+\[unified\]$/,''):banner
  const match=/^(?:version[: ]+)?v?(\d+)\.(\d+)\.(\d+)(?:-R(\d+)(?:\.(\d+))?)?(?:[ \t]+\([^()\r\n]*\))?$/i.exec(value)
  if(!match)return
  const [,major,minor,patch,release,revision]=match.map(Number)
  if(![major,minor,patch].every(Number.isSafeInteger))return
  if(id==='grok')return major===1||major===2?major:undefined
  if(id==='meta-muse'){
    if(major<1||major===1&&(minor<4||minor===4&&patch<minimumMusePatch))return
    if(major===1&&minor===4&&patch===20&&match[4]&&
      (release<8619||release===8619&&!(revision>=1)))return
  }else if(major<1||major===1&&(minor<5||minor===5&&patch<22))return
  return major
}

function clientCommand(name:string,paths:ClientPaths){
  const launch=launcher(name,paths)
  if(!launch)return
  const {env}=launch
  // Use the client's own login. Do not select an inherited automation key or project.
  for(const key of Object.keys(env)){
    if(/^(?:MUSE_|AGY_|TENCENT|TCCLI|AIHUBMIX_|GEMINI_|GOOGLE_|GROK_|XAI_|ARK_|VOLCENGINE_|VOLC_ACCESS|CURSOR_|AWS_)|(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN)$/i.test(key))delete env[key]
  }
  env.GROK_DISABLE_AUTOUPDATER='1'
  env.AGY_CLI_DISABLE_AUTO_UPDATE='true'
  env.MUSE_NO_AUTO_UPDATE='1'
  env.MUSE_LOGIN='0'
  env.NO_COLOR='1'
  return launch
}

function hasCommand(help:string,name:string){
  const list=stripVTControlCharacters(help).split(/^Commands:[ \t]*\r?$/im)[1]?.split(/^\S/m)[0]
  if(!list)return false
  const indent=list.match(/^([ \t]+)\S/m)?.[1]
  return !!indent&&list.split(/\r?\n/).some(line=>
    line.startsWith(indent)&&line.slice(indent.length).split(/[ \t]/,1)[0]===name)
}

// A configurable CLI catalog can list models that the account cannot use.
// Expose only recognized first-party IDs, never a banner or a custom deployment name.
function modelIds(id:'grok'|'meta-muse',output:string){
  const grok=id==='grok'
  if(grok){
    const sections=output.split(/^Available models:[ \t]*\r?$/m)
    if(sections.length!==2)return []
    output=sections[1]
  }
  const models=new Set<string>()
  const rows=output.split(/\r?\n/).filter(line=>line.trim())
  if(rows.length>128)return []
  const known=grok?/^grok-(?:\d{1,2}(?:\.\d{1,2})?|code|build)(?:-(?:fast|reasoning|non|mini|beta|latest|\d{1,4})){0,4}$/:
    /^muse-(?:ember|spark|wonder)(?:-\d{1,2}(?:\.\d{1,2})?)?$/
  for(const line of rows){
    const name=grok?/^[ \t]+(?:\*[ \t]+)?([a-z0-9.-]{1,64})(?:[ \t]+\(default\))?[ \t]*$/.exec(line)?.[1]:
      /^([a-z0-9.-]{1,64})$/.exec(line)?.[1]
    if(!name)return []
    if(known.test(name))models.add(name)
  }
  return [...models]
}

export async function clientModelIds(id:'grok'|'meta-muse',paths:ClientPaths,current:()=>boolean,run:typeof execute=execute):Promise<string[]>{
  try{
    if(id!=='grok'&&id!=='meta-muse')return []
    const launch=clientCommand(commands[id].file,paths)
    if(!launch)return []
    const {file,env}=launch
    const options={cwd:paths.home,env,windowsHide:true,timeout:4000,maxBuffer:64*1024}
    async function read(args:string[],cwd=paths.home){
      if(!current())throw Error()
      const {stdout,stderr}=await run(file,args,{...options,cwd})
      if(!current())throw Error()
      const output=args[0]==='--version'?stdout?.trim()||stderr:stdout
      if(typeof output!=='string'||output.length>options.maxBuffer)throw Error()
      return stripVTControlCharacters(output)
    }
    // An unknown command may be taken as a prompt. Muse added --list-models in 1.4.24.
    const major=versionOf(id,await read(['--version']),24)
    if(!major||id==='grok'&&major!==2)return []
    const grok=id==='grok'
    if(!hasCommand(await read(['--help']),grok?'models':'exec'))return []
    if(grok)return modelIds(id,await read(['models']))
    const help=await read(['exec','--help'])
    const flags=help.split(/^Options:[ \t]*\r?$/m)[1]?.split(/^\S/m)[0]
    if(!flags||!/^[ \t]+--list-models(?:[ \t]|\r?$)/m.test(flags))return []
    // Muse treats cwd as a workspace even for --list-models. A home directory
    // containing the temporary root is rejected, including common Windows layouts.
    const workspace=await mkdtemp(join(tmpdir(),'argus-muse-'))
    try{return modelIds(id,await read(['exec','--list-models'],workspace))}
    finally{await rm(workspace,{recursive:true,force:true,maxRetries:2})}
  }catch{return []}
}

function cliIssue(id:keyof typeof commands,data:any){
  const muse=id==='meta-muse'
  const code=muse?data?.error?.code??data?.reason??data?.status:
    data?.reason??data?.error?.code??data?.Response?.Error?.Code??data?.status
  if(['not_logged_in','signed_out','unauthenticated','UNAUTHENTICATED','not_authenticated','AuthFailure.TokenFailure'].includes(code)||
     data?.viewer?.auth_method==='none')return 'clientSignedOut'
  // Muse can omit the allowance field when no usage arrived. Only an explicit
  // null allowance can establish the more specific subscription or key result.
  if(muse&&['no_allowance','api_key','no_usage','server_sent_no_usage'].includes(code)){
    if(data.schemaVersion!==1||data.reason!==code||data.allowance!=null||data.error!=null||data.success===false)return 'invalidReading'
    if(code==='no_usage'||code==='server_sent_no_usage')return 'museNoUsage'
    if(data.allowance!==null)return 'invalidReading'
    return code==='api_key'?'museApiKey':'museNoAllowance'
  }
  if(['no_usage','server_sent_no_usage','no_allowance'].includes(code))return 'clientNoAllowance'
  if(['PERMISSION_DENIED','UnauthorizedOperation'].includes(code))return 'permissionDenied'
  if(['RESOURCE_EXHAUSTED','RequestLimitExceeded'].includes(code))return 'tooManyChecks'
  if(['UNAVAILABLE','unavailable','service_unavailable'].includes(code))return 'clientUnavailable'
}

async function cli(id:keyof typeof commands,paths:ClientPaths,run:typeof execute,current:()=>boolean,request:typeof fetch){
  const cmd=commands[id]
  const launch=clientCommand(cmd.file,paths)
  if(!launch)return {left:null,error:'cliMissing'}
  const {file,env}=launch
  const options={cwd:paths.home,env,windowsHide:true,timeout:15000,maxBuffer:256*1024}
  let data,checkingUsage=false
  try{
    if(cmd.file==='agy'||id==='grok'||id==='meta-muse'){
      // Older agent CLIs may interpret an unknown command as a prompt.
      // OS verification of a newly installed native binary can take several seconds.
      // Allow the full command timeout on first launch, then use a short help probe.
      const {stdout,stderr}=await run(file,['--version'],options)
      if(!current())return signedOut
      const major=versionOf(id,stdout?.trim()||stderr||'')
      if(!major)return {left:null,error:'cliVersion'}
      if(id==='grok'&&major===1)return legacyGrok(paths.home,request)
      if(id==='meta-muse'){
        const {stdout}=await run(file,['--help'],{...options,timeout:4000})
        if(!current())return signedOut
        if(!hasCommand(stdout,'usage'))return {left:null,error:'cliVersion'}
      }
    }
    checkingUsage=true
    const {stdout}=await run(file,cmd.args,options)
    if(!current())return signedOut
    data=JSON.parse(stdout.trim())
  }catch(error){
    const failure=error as {code?:string,killed?:boolean,stdout?:string,stderr?:string}
    if(failure.killed||failure.code==='ETIMEDOUT')return {left:null,error:'clientTimeout'}
    if(['ENOENT','EACCES','EPERM','ENOEXEC'].includes(failure.code??''))return {left:null,error:'cliLaunch'}
    if(error instanceof SyntaxError)return {left:null,error:'invalidReading'}
    if(id==='meta-muse'&&!checkingUsage)return clientFailure(error)
    // Never expose tool output, which can contain credentials or identifiers.
    const stderr=failure.stderr??''
    const diagnostic=id==='meta-muse'?[failure.stdout,stderr].filter(s=>s&&!s.trimStart().startsWith('{')).join('\n'):stderr
    if(/\b(?:not logged in|not signed in|login required|authentication required|session expired)\b/i.test(diagnostic))return signedOut
    if(cmd.file==='agy'&&/please sign in to view account usage/i.test(stderr))return signedOut
    if(cmd.file==='tccli'&&/^secretId is invalid\s*$/im.test(stderr))return {left:null,error:'tccliProfile'}
    if(/(?:unknown command|unrecognized subcommand) ['"]?usage/i.test(diagnostic))return {left:null,error:'cliVersion'}
    for(const output of [failure.stdout,stderr])try{
      const payload=JSON.parse(output??'')
      if(id==='ark-coding-plan'&&payload?.ok===false&&/^not configured, run .*arkcli auth login/i.test(payload.error?.message))return signedOut
      if(id==='aihubmix'&&payload?.error?.code==='unauthorized')return signedOut
      const issue=cliIssue(id,payload)
      // A nonzero exit can explain the missing reading, but cannot authorize a catalog probe.
      if(issue==='museNoAllowance')return {left:null,error:issue,usageFailed:true}
      if(issue)return {left:null,error:issue}
    }catch{}
    return clientFailure(error)
  }
  const issue=cliIssue(id,data)
  if(issue)return {left:null,error:issue}
  if(id==='meta-muse'&&data?.schemaVersion===1&&Number.isSafeInteger(data.allowance?.asOfMs)&&
    Date.now()-data.allowance.asOfMs>=60000)return {left:null,error:'clientStale'}
  if(id==='antigravity-credits'&&data?.status==='SUCCESS'&&!data.error&&data.num_turns===0&&
    data.command?.name==='credits'&&data.command.data&&data.command.data.remaining_credits==null)
    return {left:null,error:'clientNoAllowance'}
  if(id==='ark-coding-plan'&&!data?.error&&data?.viewer?.auth_method==='sso'&&data.viewer.tenant==='volc'&&
    Array.isArray(data.items)&&data.items.length===1&&data.items[0]?.product==='coding-plan'&&
    data.items[0].edition==='personal'&&data.items[0].subscribed===false&&!data.items[0].error)
    return {left:null,error:'clientNoAllowance'}
  const identity=id==='aihubmix'?masked(data?.data?.username):id==='ark-coding-plan'?
    masked(data?.viewer?.user_name)??masked(data?.viewer?.user_id)??masked(data?.viewer?.account_id):undefined
  try{
    const reading=meter(id,data)
    return identity?{...reading,identity}:reading
  }
  catch{return {left:null,error:'invalidReading'}}
}

// Limit each read to the current access grant. No refresh token is used or saved.
function kiroGrant(db:DatabaseSync){
  // A signed-out method can leave an expired record beside the current login.
  const rows=db.prepare("SELECT key,value FROM auth_kv WHERE key IN ('kirocli:odic:token','kirocli:social:token') AND length(value)<=131072").all()
    .map(row=>({social:row.key==='kirocli:social:token',login:JSON.parse(String(row.value))}))
    .filter(({login})=>Date.parse(login?.expires_at)>Date.now())
  if(rows.length!==1)return
  const {social,login}=rows[0]
  const profile=db.prepare("SELECT value FROM state WHERE key='api.codewhisperer.profile'").get()
  const state=profile&&JSON.parse(String(profile.value))
  const profileArn=login.profile_arn||(!social&&state?.profile_name==='Social_Default_Profile'?'':state?.arn)||''
  if(social&&!profileArn)return
  const match=/^arn:aws:codewhisperer:([a-z0-9-]+):\d+:profile\/[\w-]+$/.exec(profileArn)
  if(profileArn&&!match)return
  const region=match?.[1]??login.region
  if(!['us-east-1','eu-west-1','eu-central-1','us-west-2','ap-southeast-1','ap-northeast-1'].includes(region))return
  const token=login.access_token
  if(typeof token!=='string'||!/^[!-~]{1,16384}$/.test(token))return
  return {token,region,profileArn}
}

function windsurfGrant(db:DatabaseSync){
  const row=db.prepare("SELECT value FROM ItemTable WHERE key='windsurfAuthStatus'").get()
  if(!row)return
  const {apiKey,email}=JSON.parse(String(row.value))
  if(typeof apiKey!=='string'||!(/^(?:sk-ws-[\w-]{12,4096}|devin-session-token\$[!-~]{12,8192})$/.test(apiKey)))return
  return {apiKey,identity:masked(email)}
}

function readGrant<T>(file:string,read:(db:DatabaseSync)=>T){
  if(!existsSync(file)||!lstatSync(file).isFile())return
  const db=new DatabaseSync(file,{readOnly:true})
  try{return read(db)}finally{db.close()}
}

async function local(id:'kiro'|'windsurf',{home,appData}:ClientPaths,request:typeof fetch){
  const post=async(url:string,headers:Record<string,string>,body:unknown)=>readAccountResponse(await request(url,{
    method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000),headers,body:JSON.stringify(body)
  }))
  if(id==='kiro'){
    const file=join(process.platform==='linux'?join(home,'.local/share'):appData,'kiro-cli','data.sqlite3')
    const grant=readGrant(file,kiroGrant)
    if(!grant)return signedOut
    const {token,profileArn,region}=grant
    const data=await post('https://codewhisperer.'+region+'.amazonaws.com/',{
      Authorization:'Bearer '+token,'Content-Type':'application/x-amz-json-1.0',
      'X-Amz-Target':'AmazonCodeWhispererService.GetUsageLimits'
    },{origin:'AI_EDITOR',resourceType:'AGENTIC_REQUEST',profileArn})
    const after=readGrant(file,kiroGrant)
    if(after?.token!==token||after.profileArn!==profileArn||after.region!==region)return signedOut
    const reading={...meter(id,data),identity:masked(data.userInfo?.email)}
    if(JSON.stringify(reading).includes(token))throw Error()
    return reading
  }
  // An empty Devin database can coexist with a signed-in Windsurf editor.
  function editor(){
    for(const variant of ['Devin','Windsurf']){
      const file=join(appData,variant,'User','globalStorage','state.vscdb')
      const login=readGrant(file,windsurfGrant)
      if(login)return {...login,file}
    }
  }
  const grant=editor()
  if(!grant)return signedOut
  const migrated=grant.apiKey.startsWith('devin-session-token$')
  const origin=migrated?'https://server.codeium.com':'https://server.self-serve.windsurf.com'
  const name=migrated?'devin':'windsurf'
  const data=await post(origin+'/exa.seat_management_pb.SeatManagementService/GetUserStatus',
    {'Content-Type':'application/json','Connect-Protocol-Version':'1'},
    {metadata:{apiKey:grant.apiKey,ideName:name,extensionName:name,locale:'en'}})
  const after=editor()
  if(after?.file!==grant.file||after.apiKey!==grant.apiKey||after.identity!==grant.identity)return signedOut
  const reading={...meter(id,data),identity:masked(data.userStatus?.email)??grant.identity}
  if(JSON.stringify(reading).includes(grant.apiKey))throw Error()
  return reading
}

export async function optionalUsage(id:OptionalClient,paths:ClientPaths,request:typeof fetch,current:()=>boolean,run=execute){
  try{
    if(!current())return signedOut
    return id==='kiro'||id==='windsurf'?await local(id,paths,request):await cli(id,paths,run,current,request)
  }catch(error){
    return clientFailure(error)
  }
}
