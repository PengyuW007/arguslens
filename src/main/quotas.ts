// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {monitors,keyChange,type Monitor} from '../shared/connections.ts'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import {join,isAbsolute,delimiter} from 'node:path'
import {homedir} from 'node:os'
import {execFile,spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {AccountError,meter} from './adapters.ts'
import {queryAccount} from './account-query.ts'
import {clientUsage,type ClientPaths,type ClientID} from './client-usage.ts'
import {harnessBalance} from './harness.ts'
import {cachedMeter} from './data.ts'
import type {userFiles} from './storage.ts'

function executable(path:string){
 try{
   fs.accessSync(path,fs.constants.X_OK)
   return fs.statSync(path).isFile()
 }catch{return false}
}

// Resolve only the current user's registered Codex Store package.
let retryStoreAt=0
async function windowsInstallLocation(env:NodeJS.ProcessEnv){
 // Avoid starting PowerShell on every polling tick on PCs without Codex.
 if(Date.now()<retryStoreAt)return
 const root=env.SystemRoot
 if(!root||!isAbsolute(root))return
 const shell=join(root,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const script="[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-AppxPackage -Name OpenAI.Codex | Where-Object PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' | Select-Object -First 1 -ExpandProperty InstallLocation"
 const location=await new Promise<string>(resolve=>{
   execFile(shell,['-NoProfile','-NonInteractive','-Command',script],
     {windowsHide:true,timeout:4000,encoding:'utf8'},(error,output)=>resolve(error?'':output.trim()))
 })
 if(!location)retryStoreAt=Date.now()+300000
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

export async function codexCommand(home:string,env:NodeJS.ProcessEnv,platform=process.platform,lookup=windowsInstallLocation){
 if(platform==='win32'){
   const vendor=join(env.APPDATA||home,'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
   if(isAbsolute(vendor)&&executable(vendor))return {exe:vendor,env}
   const bins=[...(env.PATH||env.Path||'').split(';'),join(home,'.local/bin')]
   if(env.LOCALAPPDATA)bins.push(join(env.LOCALAPPDATA,'Microsoft/WinGet/Links'))
   for(const bin of bins.filter(isAbsolute)){
     const exe=join(bin,'codex.exe')
     if(executable(exe))return {exe,env}
   }
   const exe=await windowsDesktop(env,lookup)
   if(exe)return {exe,env}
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
 if(platform==='darwin'){
   for(const dir of ['/Applications',join(home,'Applications')]){
     const exe=join(dir,'Codex.app/Contents/Resources/codex')
     if(executable(exe))return {exe,env}
   }
 }
 throw new CodexError('codexMissing')
}

class CodexError extends Error{
 readonly code:'codexMissing'|'codexSignedOut'
 constructor(code:CodexError['code']){super(code);this.code=code}
}

export async function codex(home=homedir(),environment=process.env,current=()=>true){
 const {exe,env}=await codexCommand(home,environment)
 if(!current())throw Error('Monitoring changed')
 return new Promise((resolve,reject)=>{
  const proc=spawn(exe,['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:home,env})
  const timer=setTimeout(()=>{proc.kill();reject()},12000)
  proc.on('error',error=>reject((error as NodeJS.ErrnoException).code==='ENOENT'?new CodexError('codexMissing'):error));proc.stdin.on('error',reject)
  proc.on('close',()=>{clearTimeout(timer);reject()})
  const send=(o:any)=>proc.stdin.write(JSON.stringify(o)+'\n')
  createInterface({input:proc.stdout}).on('line',line=>{
   try{
    const v=JSON.parse(line)
    if(!current()){proc.kill();reject();return}
    if(v.error){proc.kill();reject();return}
    if(v.id===1){send({method:'initialized'});send({id:2,method:'account/read',params:{refreshToken:false}})}
    if(v.id===2){
      if(v.result?.account===null){reject(new CodexError('codexSignedOut'));proc.kill();return}
      send({id:3,method:'account/rateLimits/read'})
    }
    if(v.id===3){resolve(v.result);proc.kill()}
   }catch{}
  })
  send({id:1,method:'initialize',params:{clientInfo:{name:'arguslens',version:'0.1.0'}}})
 })
}

type KeyStorage=Pick<Electron.SafeStorage,'isEncryptionAvailable'|'encryptString'|'decryptString'>
type LocalAccounts={codex:typeof codex,harnessRoot?:string,clients?:ClientPaths,cursor?:ReturnType<typeof import('./cursor.ts').cursorAccount>['read']}
export function createQuotas(files:ReturnType<typeof userFiles>,safeStorage:KeyStorage,request=fetch,
 commands:LocalAccounts={codex,harnessRoot:process.env.DSH_HOME||join(homedir(),'.dsh')}){
 // Keep Desktop contacts and balances out of the plugin's file-based meter cache.
 let harness:(Awaited<ReturnType<typeof harnessBalance>>&{at:number})|undefined
 const clients=new Map<ClientID,{id:ClientID,at:number,identity?:string,rows?:unknown[]}>()
 const {path,put,get}=files
 const saved=(id:string)=>fs.existsSync(path(id+'.key'))
 const legacy=(id:string)=>id==='go'||id==='codex'
 const preferences='monitoring.json'
 type Preferences={excluded?:Record<string,'monitorPaused'|'monitorIgnored'>,versions?:Record<string,string>}
 const readPreferences=():Preferences=>get(preferences)??{}
 const blocked=(id:string)=>!!readPreferences().excluded?.['monitor:'+id]
 function monitoring(input:unknown){
   if(!input||typeof input!=='object')return 'failed'
   const {uid,state}=input as Record<string,unknown>
   if(typeof uid!=='string'||(state!=='monitorPaused'&&state!=='monitorIgnored'&&state!=='restore'))return 'failed'
   const monitor=monitors.find(m=>'monitor:'+m.id===uid)
   if(!monitor&&(!/^provider:[^\x00-\x1f]{1,512}$/u.test(uid)||state==='monitorPaused'))return 'failed'
   const {excluded={},versions={}}=readPreferences()
   if(state==='restore')delete excluded[uid]
   else excluded[uid]=state
   if(monitor){
     const id=monitor.id
     // Invalidate the routing cache before changing visibility, including on resume.
     if(monitor.auth==='cli'||monitor.auth==='key')put(id+'.meter',{at:0,left:null})
     if(monitor.auth==='client')clients.delete(id)
     if(monitor.auth==='desktop')harness=undefined
     versions[id]=randomUUID()
   }
   put(preferences,{excluded,versions})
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
   if(monitor.auth==='client'){
     if(!commands.clients)return
     const remote=monitor.id==='cursor'?await commands.cursor?.(current):undefined
     if(!current())return
     const reading=remote??await clientUsage(monitor.id,commands.clients,guarded)
     if(!current())return
     if(reading)clients.set(monitor.id,{id:monitor.id,at:Date.now(),...reading,
       ...(monitor.id==='cursor'?{cursorEnabled:!!remote}:{})})
     else clients.delete(monitor.id)
     return
   }
   if(monitor.auth==='desktop'){
     const root=commands.harnessRoot
     const balance=root&&fs.existsSync(root)?{...await harnessBalance(root,guarded),at:Date.now()}:undefined
     if(current())harness=balance
     return
   }
   const n=monitor.id
   if(monitor.auth==='key'&&!saved(n)){
     // Go's explicit failure also suppresses repeated router helper launches.
     if(legacy(n))put(n+'.meter',{at:Date.now(),left:null,error:'noKey',version})
     return
   }
   let info
   try{
     if(monitor.auth==='cli')info=meter(n,await commands.codex(undefined,undefined,current))
     else{
       const key=safeStorage.decryptString(fs.readFileSync(path(n+'.key')))
       const checkCredits=!timer||n!=='openrouter'||get(n+'.meter').creditError!=='permissionDenied'
       info=await queryAccount(monitor.id,key,guarded,checkCredits)
     }
   }catch(error){
     info={left:null,error:monitor.auth==='cli'?(error instanceof CodexError?error.code:'codexUnavailable'):error instanceof AccountError?error.code:'checkKey'}
   }
   if(current())put(n+'.meter',{at:Date.now(),...info,version})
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
   return 'synced'
 }
 async function save(input:unknown){
   const change=keyChange(input)
   if(!change)return 'failed'
   while(pending)await pending
   const n=change.id
   if(blocked(n))return 'failed'
   if(change.key&&!safeStorage.isEncryptionAvailable())return 'encryptionError'
   put(n+'.meter',{left:null,at:0})
   if(change.key)fs.writeFileSync(path(n+'.key'),safeStorage.encryptString(change.key),{mode:0o600})
   else fs.rmSync(path(n+'.key'),{force:true})
   if(!change.key&&!legacy(n))fs.rmSync(path(n+'.meter'),{force:true})
   else await sync('manual',n)
   return 'saved'
 }
 function status(){
  const {excluded={},versions={}}=readPreferences()
  const active=(id:string)=>!excluded['monitor:'+id]
  const savedKeys=Object.fromEntries(monitors.filter(m=>m.auth==='key').map(m=>[m.id,active(m.id)&&saved(m.id)]))
  const visible=monitors.filter(m=>active(m.id)&&(legacy(m.id)||savedKeys[m.id]))
  const meters=visible.map(({id})=>{
    const cached=get(id+'.meter')
    return {...cachedMeter(id,cached?.version===versions[id]?cached:{}),id}
  })
  if(harness)meters.push({...harness,id:'harness'})
  for(const m of monitors){
    if(m.auth!=='client')continue
    const reading=clients.get(m.id)
    if(!reading)continue
    if(m.id==='claude-code'&&reading.rows&&Date.now()-reading.at>=60000){
      meters.push({id:m.id,at:reading.at,identity:reading.identity,left:null,notice:'statusLineWaiting'})
    }else meters.push(reading)
  }
  return {savedKeys,meters:meters.filter(m=>active(m.id)),excluded}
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
