// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFile} from 'node:child_process'
import {existsSync,lstatSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {promisify} from 'node:util'
import type {OptionalClient} from '../shared/connections.ts'
import {AccountError,meter} from './adapters.ts'
import {readAccountResponse} from './account-query.ts'
import {launcher,masked,type ClientPaths} from './client-usage.ts'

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

async function cli(id:keyof typeof commands,paths:ClientPaths,run:typeof execute,current:()=>boolean,request:typeof fetch){
  const cmd=commands[id]
  const launch=launcher(cmd.file,paths)
  if(!launch)throw Error()
  const {file,env}:{file:string,env:NodeJS.ProcessEnv}=launch
  // Use the client's own login. Do not select an inherited automation key or project.
  for(const key of Object.keys(env)){
    if(/^(?:MUSE_|AGY_|TENCENT|TCCLI|AIHUBMIX_|GEMINI_|GOOGLE_|GROK_|XAI_|ARK_|VOLCENGINE_|VOLC_ACCESS|CURSOR_|AWS_)|(?:API_KEY|ACCESS_TOKEN|AUTH_TOKEN)$/i.test(key))delete env[key]
  }
  env.GROK_DISABLE_AUTOUPDATER='1'
  env.AGY_CLI_DISABLE_AUTO_UPDATE='true'
  const options={cwd:paths.home,env,windowsHide:true,timeout:15000,maxBuffer:256*1024}
  if(cmd.file==='agy'||id==='grok'||id==='meta-muse'){
    // Older agent CLIs may interpret a positional argument as a prompt.
    const version=(await run(file,['--version'],{...options,timeout:4000})).stdout.trim()
    const prefix=id==='grok'?/^Grok(?: Build)?(?: CLI)?\s+/i:
      id==='meta-muse'?/^(?:Meta )?Muse(?: Code)?(?: CLI)?\s+/i:/^(?:Antigravity CLI|agy)\s+/i
    const match=/^(?:version\s+)?v?(\d+)\.(\d+)\.(\d+)\b(?:-R(\d+)\.(\d+))?/i.exec(version.replace(prefix,''))
    if(!match||!current())throw Error()
    const [,major,minor,patch]=match.map(Number)
    if(id==='grok'&&major===1)return legacyGrok(paths.home,request)
    if(id==='grok'&&major!==2)throw Error()
    if(id==='meta-muse'){
      if(major<1||major===1&&(minor<4||minor===4&&patch<20))throw Error()
      if(major===1&&minor===4&&patch===20&&match[4]&&
        (Number(match[4])<8619||Number(match[4])===8619&&Number(match[5])<1))throw Error()
    }
    if(cmd.file==='agy'&&(major<1||major===1&&(minor<5||minor===5&&patch<22)))throw Error()
  }
  const data=JSON.parse((await run(file,cmd.args,options)).stdout)
  if(!current())throw Error()
  if(id==='tokenhub'||id==='tokenhub-hunyuan')return meter(id,data)
  const identity=id==='aihubmix'?masked(data.data?.username):id==='ark-coding-plan'?
    masked(data.viewer?.user_name)??masked(data.viewer?.user_id)??masked(data.viewer?.account_id):undefined
  return {...meter(id,data),identity}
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
    if(error instanceof AccountError){
      if(error.code==='invalidKey')return signedOut
      if(error.code!=='checkKey')return {left:null,error:error.code}
    }
    return {left:null,error:'clientUnavailable'}
  }
}
