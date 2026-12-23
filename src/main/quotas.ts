import {monitors,keyChange,type Monitor} from '../shared/connections.ts'
import * as fs from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {AccountError,meter} from './adapters.ts'
import {queryAccount} from './account-query.ts'
import {cachedMeter} from './data.ts'
import type {userFiles} from './storage.ts'

const home=homedir(),env=process.env
function codex(){
 const vendor=join(env.APPDATA||home,'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
 const exe=(process.platform==='win32'?[vendor]:['/opt/homebrew/bin/codex','/usr/local/bin/codex',join(home,'.local/bin/codex')]).find(p=>fs.existsSync(p))||'codex'
 return new Promise((resolve,reject)=>{
  const proc=spawn(exe,['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:home})
  const timer=setTimeout(()=>{proc.kill();reject()},12000)
  proc.on('error',reject);proc.stdin.on('error',reject)
  proc.on('close',()=>{clearTimeout(timer);reject()})
  const send=(o:any)=>proc.stdin.write(JSON.stringify(o)+'\n')
  createInterface({input:proc.stdout}).on('line',line=>{
   try{
    const v=JSON.parse(line)
    if(v.error){proc.kill();reject();return}
    if(v.id===1){send({method:'initialized'});send({id:2,method:'account/rateLimits/read'})}
    if(v.id===2){resolve(v.result);proc.kill()}
   }catch{}
  })
  send({id:1,method:'initialize',params:{clientInfo:{name:'arguslens',version:'0.1.0'}}})
 })
}

type KeyStorage=Pick<Electron.SafeStorage,'isEncryptionAvailable'|'encryptString'|'decryptString'>
export function createQuotas(files:ReturnType<typeof userFiles>,safeStorage:KeyStorage,request=fetch,commands={codex}){
 const {path,put,get}=files
 const saved=(id:string)=>fs.existsSync(path(id+'.key'))
 const legacy=(id:string)=>id==='go'||id==='codex'
 async function update(monitor:Monitor,timer:boolean){
   const n=monitor.id
   if(monitor.auth==='key'&&!saved(n)){
     // Go's explicit failure also suppresses repeated router helper launches.
     if(legacy(n))put(n+'.meter',{at:Date.now(),left:null,error:'noKey'})
     return
   }
   let info
   try{
     if(monitor.auth==='cli')info=meter(n,await commands.codex())
     else{
       const key=safeStorage.decryptString(fs.readFileSync(path(n+'.key')))
       const checkCredits=!timer||n!=='openrouter'||get(n+'.meter').creditError!=='permissionDenied'
       info=await queryAccount(monitor.id,key,request,checkCredits)
     }
   }catch(error){
     info={left:null,error:monitor.auth==='cli'?'codexLogin':error instanceof AccountError?error.code:'checkKey'}
   }
   put(n+'.meter',{at:Date.now(),...info})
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
   if(id!==undefined&&!target)return 'failed'
   while(pending)await pending
   await sync('manual',target?.id)
   return 'synced'
 }
 async function save(input:unknown){
   const change=keyChange(input)
   if(!change)return 'failed'
   while(pending)await pending
   const n=change.id
   if(change.key&&!safeStorage.isEncryptionAvailable())return 'encryptionError'
   put(n+'.meter',{left:null,at:0})
   if(change.key)fs.writeFileSync(path(n+'.key'),safeStorage.encryptString(change.key),{mode:0o600})
   else fs.rmSync(path(n+'.key'),{force:true})
   if(!change.key&&!legacy(n))fs.rmSync(path(n+'.meter'),{force:true})
   else await sync('manual',n)
   return 'saved'
 }
 function status(){
  const savedKeys=Object.fromEntries(monitors.filter(m=>m.auth==='key').map(m=>[m.id,saved(m.id)]))
  const visible=monitors.filter(m=>legacy(m.id)||savedKeys[m.id])
  return {savedKeys,meters:visible.map(({id})=>({...cachedMeter(id,get(id+'.meter')),id}))}
 }
 return {sync,syncRouting:()=>sync('routing'),save,status,refresh}
}
