// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {currentReading,desktopOnly,monitors,keyChange,type SessionClient,type Monitor} from '../shared/connections.ts'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import {join,isAbsolute,delimiter} from 'node:path'
import {homedir} from 'node:os'
import {once} from 'node:events'
import {execFile,spawn,type ChildProcess} from 'node:child_process'
import {createInterface} from 'node:readline'
import {AccountError,meter} from './adapters.ts'
import {readCredential} from './saved-key.ts'
import {queryAccount} from './account-query.ts'
import {optionalUsage} from './optional-clients.ts'
import {clientUsage,masked,type ClientPaths,type ClientID} from './client-usage.ts'
import {harnessBalance,type HarnessCache,type HarnessClient} from './harness.ts'
import {cachedMeter} from './data.ts'
import type {userFiles} from './storage.ts'

function executable(path:string){
 try{
   fs.accessSync(path,fs.constants.X_OK)
   return fs.statSync(path).isFile()
 }catch{return false}
}

// Resolve only the current user's registered Codex Store package.
let retryStoreAt=0,storeError:CodexError|undefined
async function windowsInstallLocation(env:NodeJS.ProcessEnv,manual=false){
 // Avoid starting PowerShell on every polling tick on PCs without Codex.
 if(!manual&&Date.now()<retryStoreAt){
   if(storeError)throw storeError
   return
 }
 const root=env.SystemRoot
 if(!root||!isAbsolute(root))return
 const shell=join(root,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const script="[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop | Where-Object PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' | Select-Object -First 1 -ExpandProperty InstallLocation"
 const location=await new Promise<string>((resolve,reject)=>{
   execFile(shell,['-NoProfile','-NonInteractive','-Command',script],
     {windowsHide:true,timeout:4000,encoding:'utf8'},(error,output)=>error?reject(error):resolve(output.trim()))
 }).catch(error=>{
   retryStoreAt=Date.now()+300000
   storeError=new CodexError('codexUnavailable','Get-AppxPackage',undefined,!!error.killed)
   throw storeError
 })
 storeError=undefined
 retryStoreAt=location?0:Date.now()+300000
 return location
}

let desktopPath:string|undefined
async function windowsDesktop(env:NodeJS.ProcessEnv,lookup:typeof windowsInstallLocation){
 if(desktopPath&&executable(desktopPath))return desktopPath
 const location=await lookup(env)
 if(location&&isAbsolute(location)){
   const exe=join(location,'app/resources/codex.exe')
   if(executable(exe)){desktopPath=exe;return exe}
 }
}

async function desktopCommand(home:string,env:NodeJS.ProcessEnv,platform:NodeJS.Platform,lookup:typeof windowsInstallLocation):Promise<Command|undefined>{
 if(platform==='win32'){
   const exe=await windowsDesktop(env,lookup)
   if(exe)return {exe,env,bundled:true}
 }
 if(platform==='darwin'){
   // The Codex desktop app moved into ChatGPT.app. Releases have shipped
   // both the legacy flat executable and newer bundled CLI layouts.
   for(const dir of ['/Applications',join(home,'Applications')])for(const app of ['ChatGPT.app','Codex.app']){
     const resources=join(dir,app,'Contents/Resources')
     for(const relative of ['codex-cli/bin/codex','codex-cli/CodexCLI.app/Contents/MacOS/codex','codex']){
       const exe=join(resources,relative)
       if(executable(exe))return {exe,env,bundled:true}
     }
   }
 }
}

export async function codexCommand(home:string,env:NodeJS.ProcessEnv,platform=process.platform,lookup=windowsInstallLocation):Promise<Command>{
 if(platform==='win32'){
   const vendor=join(env.APPDATA||home,'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
   if(isAbsolute(vendor)&&executable(vendor))return {exe:vendor,env}
   const bins=[...(env.PATH||env.Path||'').split(';'),join(home,'.local/bin')]
   if(env.LOCALAPPDATA)bins.push(join(env.LOCALAPPDATA,'Microsoft/WinGet/Links'))
   for(const bin of bins.filter(isAbsolute)){
     const exe=join(bin,'codex.exe')
     if(executable(exe))return {exe,env}
   }
   const bundle=await desktopCommand(home,env,platform,lookup)
   if(bundle)return bundle
   throw new CodexError('codexMissing')
 }
 const bins=['/opt/homebrew/bin','/usr/local/bin',join(home,'.local/bin'),...(env.PATH||'').split(delimiter)]
 for(const bin of bins.filter(isAbsolute)){
   const exe=join(bin,'codex')
   if(!executable(exe))continue
   if(executable(join(bin,'node')))return {exe,env:{...env,PATH:bin+delimiter+(env.PATH||'/usr/bin:/bin')}}
   return {exe,env}
 }
 const candidates=env.NVM_BIN?[env.NVM_BIN]:[]
 for(const root of new Set([env.NVM_DIR,join(home,'.nvm')])) {
   if(!root||!isAbsolute(root))continue
   const versions=join(root,'versions/node')
   let names:string[]
   try{names=fs.readdirSync(versions)}catch{continue}
   const sorted=names.filter(n=>/^v\d+\.\d+\.\d+$/.test(n)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
   candidates.push(...sorted.map(name=>join(versions,name,'bin')))
 }
 for(const bin of candidates.filter(isAbsolute)){
   const exe=join(bin,'codex')
   // npm launchers use /usr/bin/env node, even when invoked by absolute path.
   if(executable(exe)&&executable(join(bin,'node')))return {exe,env:{...env,PATH:bin+delimiter+(env.PATH||'/usr/bin:/bin')}}
 }
 const bundle=await desktopCommand(home,env,platform,lookup)
 if(bundle)return bundle
 throw new CodexError('codexMissing')
}

type Command={exe:string,env:NodeJS.ProcessEnv,bundled?:boolean}
class CodexError extends Error{
 readonly code:'codexMissing'|'codexSignedOut'|'invalidReading'|'noQuotaSupport'|'codexUnavailable'
 readonly step?:string
 readonly source?:'CLI'|'Desktop'
 readonly timedOut:boolean
 constructor(code:CodexError['code'],step?:string,command?:Command,timedOut=false){
   super(code)
   this.code=code
   this.step=step
   this.source=command?(command.bundled?'Desktop':'CLI'):undefined
   this.timedOut=timedOut
 }
}

// Only an OS launch failure permits another executable. Once spawned, the
// selected client owns this attempt, including sign-out and protocol errors.
export async function startCodex<T extends ChildProcess>(home:string,env:NodeJS.ProcessEnv,current:()=>boolean,
 start:(command:Command)=>T,manual=true){
 const lookup=(env:NodeJS.ProcessEnv)=>windowsInstallLocation(env,manual)
 const first=await codexCommand(home,env,process.platform,lookup)
 async function launch(command:Command){
   if(!current())throw Error('Monitoring changed')
   const proc=start(command)
   await once(proc,'spawn')
   return {proc,command}
 }
 try{return await launch(first)}
 catch{
   if(!current())throw Error('Monitoring changed')
   if(!first.bundled){
     const bundle=await desktopCommand(home,env,process.platform,lookup)
     if(bundle&&bundle.exe!==first.exe){
       try{return await launch(bundle)}
       catch{throw new CodexError('codexUnavailable','launch',bundle)}
     }
   }
   throw new CodexError('codexUnavailable','launch',first)
 }
}

export async function codex(home=homedir(),environment=process.env,current=()=>true,manual=true){
 const {proc,command}=await startCodex(home,environment,current,({exe,env})=>
   spawn(exe,['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:home,env}),manual)
 return new Promise((resolve,reject)=>{
   const steps=['initialize','account/read','account/rateLimits/read']
   let identity:string|undefined
   let id=1,done=false
   const timer=setTimeout(()=>fail('codexUnavailable',steps[id-1],true),12000)
   function finish(){
     done=true
     clearTimeout(timer)
     proc.kill()
   }
   function fail(code:CodexError['code']='codexUnavailable',step=steps[id-1],timedOut=false){
     if(done)return
     finish()
     reject(new CodexError(code,step,command,timedOut))
   }
   proc.on('error',()=>fail())
   proc.stdin.on('error',()=>fail())
   proc.stdout.on('error',()=>fail())
   proc.on('close',()=>fail())
   const send=(o:any)=>proc.stdin.write(JSON.stringify(o)+'\n')
   createInterface({input:proc.stdout}).on('line',line=>{
     if(done)return
     let v
     try{v=JSON.parse(line)}catch{return}
     if(v?.id!==id||v.method)return
     if(!current()||v.error)return fail()
     if(!v.result||typeof v.result!=='object')return fail('invalidReading')
     if(id===1){
       send({method:'initialized'})
       send({id:++id,method:'account/read',params:{refreshToken:false}})
     }else if(id===2){
       const account=v.result.account
       if(account===null)return fail('codexSignedOut')
       if(account?.type==='apiKey'||account?.type==='amazonBedrock')return fail('noQuotaSupport',account.type)
       if(account?.type!=='chatgpt')return fail('invalidReading')
       identity=masked(account.email)
       send({id:++id,method:'account/rateLimits/read'})
     }else{
       finish()
       resolve({...v.result,identity})
     }
   })
   if(!current())return fail()
   send({id,method:'initialize',params:{clientInfo:{name:'arguslens',version:'0.1.0'}}})
 })
}

// Only the normalized subscription windows belong in the routing cache.
function codexDetails(data:any){
 const limits=data.rateLimitsByLimitId?.codex??data.rateLimits
 const plan=limits?.planType
 const planName=typeof plan==='string'&&plan!=='unknown'&&/^[a-z][a-z0-9_]{0,39}$/.test(plan)?plan:undefined
 const credits=limits?.credits
 const amount=credits?.balance
 const codexCredits=credits?.unlimited===false&&typeof credits.hasCredits==='boolean'&&
   typeof amount==='string'&&/^\d{1,15}(?:\.\d{1,12})?$/.test(amount)?amount:undefined
 return {identity:data.identity,planName,codexCredits}
}

type KeyStorage=Pick<Electron.SafeStorage,'isEncryptionAvailable'|'encryptString'|'decryptString'>
type LocalAccounts={
  codex:typeof codex,harnessRoot?:string,harnessClient?:()=>HarnessClient,clients?:ClientPaths,optional?:typeof optionalUsage
  sessions?:Partial<Record<SessionClient,ReturnType<typeof import('./bailian-window.ts').consoleAccount>>>
  cursor?:ReturnType<typeof import('./cursor.ts').cursorAccount>['read']
}
export function createQuotas(files:ReturnType<typeof userFiles>,safeStorage:KeyStorage,request=fetch,
 commands:LocalAccounts={codex,harnessRoot:process.env.DSH_HOME||join(homedir(),'.dsh')}){
 // Keep Desktop contacts and balances out of the plugin's file-based meter cache.
 let harness:(Awaited<ReturnType<typeof harnessBalance>>&{at:number})|undefined
 let harnessCache:HarnessCache={}
 let codexAccount:(ReturnType<typeof codexDetails>&{at:number})|undefined
 const connected=new Set<string>()
 const clients=new Map<ClientID,{id:ClientID,at:number,identity?:string,rows?:unknown[]}>()
 const {path,put,get}=files
 const saved=(id:string)=>fs.existsSync(path(id+'.key'))
 const legacy=(id:string)=>id==='go'||id==='codex'
 const preferences='monitoring.json'
 type Preferences={enabled?:Record<string,boolean>,excluded?:Record<string,'monitorPaused'|'monitorIgnored'>,versions?:Record<string,string>}
 const readPreferences=():Preferences=>get(preferences)??{}
 const blocked=(id:string)=>!!readPreferences().excluded?.['monitor:'+id]
 function monitoring(input:unknown){
   if(!input||typeof input!=='object')return 'failed'
   const {uid,state}=input as Record<string,unknown>
   if(typeof uid!=='string')return 'failed'
   const monitor=monitors.find(m=>'monitor:'+m.id===uid)
   if(!monitor&&(!/^provider:[^\x00-\x1f]{1,512}$/u.test(uid)||state==='monitorPaused'))return 'failed'
   const {enabled={},excluded={},versions={}}=readPreferences()
   if(state==='connect'||state==='disconnect'){
     if(!monitor||excluded[uid])return 'failed'
     if('optIn' in monitor){
       if(state==='connect')enabled[monitor.id]=true
       else delete enabled[monitor.id]
     }else if(!('sessionOnly' in monitor))return 'failed'
   }else if(state==='restore')delete excluded[uid]
   else if(state==='monitorPaused'||state==='monitorIgnored')excluded[uid]=state
   else return 'failed'
   if(monitor){
     const id=monitor.id
     connected.delete(id)
     if(id==='codex')codexAccount=undefined
     // Invalidate the routing cache before changing visibility, including on resume.
     if(monitor.auth==='cli'||monitor.auth==='key')put(id+'.meter',{at:0,left:null})
     if(monitor.auth==='client')clients.delete(monitor.id)
     if(monitor.auth==='desktop'){
       harness=undefined
       harnessCache={}
     }
     versions[id]=randomUUID()
   }
   put(preferences,{enabled,excluded,versions})
   return 'monitorUpdated'
 }
 async function update(monitor:Monitor,timer:boolean){
   const prefs=readPreferences()
   if(prefs.excluded?.['monitor:'+monitor.id])return
   const version=prefs.versions?.[monitor.id]
   const current=()=>readPreferences().versions?.[monitor.id]===version
   const guarded:typeof fetch=(url,options)=>{
     if(!current())return Promise.reject(Error('Monitoring changed'))
     return request(url,options)
   }
   function remember<T extends {rows?:unknown[],error?:string,notice?:string}>(reading:T|undefined){
     if(reading?.rows?.length)connected.add(monitor.id)
     else if(!reading||reading.error==='clientSignedOut'||reading.error==='harnessSignedOut')connected.delete(monitor.id)
     return reading&&!reading.rows?.length&&connected.has(monitor.id)?{...reading,previouslyConnected:true}:reading
   }
   if(monitor.auth==='client'){
     if(!commands.clients)return
     if('optIn' in monitor&&prefs.enabled?.[monitor.id]!==true)return
     let remote,result
     try{
       remote=monitor.id==='cursor'?await commands.cursor?.(current):undefined
       if(!current())return
       result='sessionOnly' in monitor?await commands.sessions?.[monitor.id]?.read(current):
         'optIn' in monitor?await (commands.optional??optionalUsage)(monitor.id,commands.clients,guarded,current):
         remote??await clientUsage(monitor.id,commands.clients,guarded)
     }catch{
       result={left:null,error:'clientUnavailable'}
     }
     if(!current())return
     const reading=remember(result)
     if(reading)clients.set(monitor.id,{id:monitor.id,at:Date.now(),...reading,
       ...(monitor.id==='cursor'?{cursorEnabled:!!remote}:{})})
     else clients.delete(monitor.id)
     return
   }
   if(monitor.auth==='desktop'){
     const root=commands.harnessRoot
     const installed=root&&fs.existsSync(root)
     if(!installed)harnessCache={}
     const balance=installed?{...await harnessBalance(root,guarded,{
       cache:harnessCache,timer,client:commands.harnessClient?.()
     }),at:Date.now()}:undefined
     if(current())harness=remember(balance)
     return
   }
   const n=monitor.id
   if(monitor.auth==='key'&&!saved(n)){
     // Go's explicit failure also suppresses repeated router helper launches.
     if(legacy(n))put(n+'.meter',{at:Date.now(),left:null,error:'noKey',version})
     return
   }
   let info,details
   try{
     if(monitor.auth==='cli'){
       const reading=await commands.codex(undefined,undefined,current,!timer)
       try{
         info=meter(n,reading)
         details=codexDetails(reading)
       }
       catch{throw new CodexError('invalidReading','account/rateLimits/read')}
     }else{
       const {key,workspace}=readCredential(n,safeStorage.decryptString(fs.readFileSync(path(n+'.key'))))
       const checkCredits=!timer||n!=='openrouter'||get(n+'.meter').creditError!=='permissionDenied'
       info=await queryAccount(monitor.id,key,guarded,checkCredits,workspace)
     }
   }catch(error){
     if(error instanceof CodexError){
       info={left:null,error:error.code,codexStep:error.step,codexSource:error.source,codexTimeout:error.timedOut}
     }else info={left:null,error:monitor.auth==='cli'?'codexUnavailable':error instanceof AccountError?error.code:'checkKey'}
   }
   if(current()&&monitor.auth==='cli'&&info.error&&!['codexMissing','codexSignedOut','noQuotaSupport'].includes(info.error)){
     const previous=get(n+'.meter')
     if(previous&&previous.version===version&&(previous.rows?.length||previous.previouslyConnected))info.previouslyConnected=true
   }
   if(current()){
     const at=Date.now()
     put(n+'.meter',{at,...info,version})
     if(n==='codex')codexAccount=details?{at,...details}:undefined
   }
 }
 let pending:Promise<void>|undefined
 function sync(mode:'startup'|'timer'|'routing'|'manual'='startup',id?:Monitor['id']){
   const targets=monitors.filter(m=>{
     if(id)return m.id===id
     if(mode==='routing')return m.id==='go'||m.id==='codex'
     return mode!=='timer'||m.metric!=='connectionOnly'
   })
   return pending??=Promise.allSettled(targets.map(m=>update(m,mode==='timer'))).then(results=>{
     if(results.some(r=>r.status==='rejected'))throw Error('Could not store a reading')
   }).finally(()=>pending=undefined)
 }
 async function refresh(id?:unknown){
   const target=monitors.find(m=>m.id===id)
   if(id!==undefined&&(!target||blocked(target.id)))return 'failed'
   while(pending)await pending
   await sync('manual',target?.id)
   if(target?.id==='harness'){
     if(!harness)return 'harnessUnavailable'
     if('error' in harness)return harness.error
   }
   if(target&&(desktopOnly(target.id)||target.id==='cursor')){
     const result=status().meters.find(m=>m.id===target.id)
     if(!currentReading(result))return result?.error??result?.notice??'failed'
   }
   return 'synced'
 }
 async function save(input:unknown){
   const change=keyChange(input)
   if(!change)return 'failed'
   while(pending)await pending
   const n=change.id
   if(blocked(n))return 'failed'
   if(change.key&&!safeStorage.isEncryptionAvailable())return 'encryptionError'
   const credential=change.workspace?JSON.stringify({workspace:change.workspace,key:change.key}):change.key
   if(desktopOnly(n)&&change.key){
     // Verify a reading before replacing a working credential.
     const version=readPreferences().versions?.[n]
     const current=()=>!blocked(n)&&readPreferences().versions?.[n]===version
     const key=change.key
     let result='failed'
     pending=(async()=>{
       try{
         const info=await queryAccount(n,key,(url,options)=>current()?request(url,options):Promise.reject(),true,change.workspace)
         if(!current())return
         put(n+'.meter',{left:null,at:0})
         fs.writeFileSync(path(n+'.key'),safeStorage.encryptString(credential!),{mode:0o600})
         put(n+'.meter',{at:Date.now(),...info,version})
         result='saved'
       }catch(error){if(error instanceof AccountError)result=error.code}
     })().finally(()=>pending=undefined)
     await pending
     return result
   }
   put(n+'.meter',{left:null,at:0})
   if(credential)fs.writeFileSync(path(n+'.key'),safeStorage.encryptString(credential),{mode:0o600})
   else fs.rmSync(path(n+'.key'),{force:true})
   if(!change.key&&!legacy(n))fs.rmSync(path(n+'.meter'),{force:true})
   else await sync('manual',n)
   return 'saved'
 }
 function status(){
  const {enabled={},excluded={},versions={}}=readPreferences()
  const active=(id:string)=>!excluded['monitor:'+id]
  const savedKeys=Object.fromEntries(monitors.filter(m=>m.auth==='key').map(m=>[m.id,active(m.id)&&saved(m.id)]))
  const visible=monitors.filter(m=>active(m.id)&&(legacy(m.id)||savedKeys[m.id]))
  const meters=visible.map(({id})=>{
    const cached=get(id+'.meter')
    const meter=cachedMeter(id,cached?.version===versions[id]?cached:{})
    if(id==='codex'&&codexAccount&&codexAccount.at===meter.at&&meter.rows?.length&&!meter.error){
      const age=Date.now()-meter.at
      if(age>=0&&age<60000)return {...meter,...codexAccount,id}
    }
    return {...meter,id}
  })
  if(harness)meters.push({...harness,id:'harness'})
  for(const m of monitors){
    if(m.auth!=='client')continue
    const reading=clients.get(m.id)
    if(!reading)continue
    if(m.id==='claude-code'&&reading.rows&&Date.now()-reading.at>=60000){
      meters.push({id:m.id,at:reading.at,identity:reading.identity,left:null,notice:'statusLineWaiting',previouslyConnected:true})
    }else meters.push(reading)
  }
  const now=Date.now()
  const visibleMeters=meters.filter(m=>active(m.id)).map(m=>{
    if((desktopOnly(m.id)||m.id==='cursor')&&m.rows?.length&&!currentReading(m,now))
      return {id:m.id,at:m.at,cursorEnabled:m.cursorEnabled,sharedGrok:m.sharedGrok,left:null,notice:'noReadings'}
    return m
  })
  // Keep a single weekly X pool on desktop. The CLI does not identify its account,
  // so this is a source preference, never an account match or a sum.
  const preferCLI=visibleMeters.some(m=>m.id==='grok'&&m.rows?.[0]?.period==='weekly')
  const metersForDisplay=visibleMeters.map(m=>m.sharedGrok&&preferCLI?
    {id:m.id,at:m.at,identity:m.identity,cursorEnabled:true,sharedGrok:true,notice:'cursorUnavailable',left:null}:m)
  for(const m of monitors)if('sessionOnly' in m)enabled[m.id]=clients.has(m.id)
  return {enabledClients:enabled,savedKeys,meters:metersForDisplay,excluded}
 }
 return {monitoring,blocked,sync,syncRouting:()=>sync('routing'),save,status,refresh}
}

// Take the snapshot after this round settles. Cursor can take two 10-second
// requests. Bound the wait so a stalled provider cannot stop other uploads.
export function startQuotaPolling(sync:(mode:'startup'|'timer')=>Promise<void>,publish:()=>void){
 let deadline:ReturnType<typeof setTimeout>|undefined
 function poll(mode:'startup'|'timer'){
   function finish(){
     if(deadline!==current)return
     clearTimeout(current)
     deadline=undefined
     publish()
   }
   const current=setTimeout(finish,25000)
   deadline=current
   void sync(mode).then(finish,finish)
 }
 poll('startup')
 const timer=setInterval(()=>poll('timer'),60000)
 return ()=>{
   clearInterval(timer)
   clearTimeout(deadline)
   deadline=undefined
 }
}
