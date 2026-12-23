import {monitors,keyChange,type Monitor} from '../shared/connections.ts'
import * as fs from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {adapters,meter} from './adapters.ts'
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
const routingMonitors=monitors.filter(m=>m.id==='go'||m.id==='codex')

export function createQuotas(files:ReturnType<typeof userFiles>,safeStorage:KeyStorage,request=fetch,commands={codex}){
 const {path,put,get}=files
 async function query(monitor:Monitor){
  if(monitor.auth==='cli')return commands[adapters[monitor.id].command]()
  const key=safeStorage.decryptString(fs.readFileSync(path(monitor.id+'.key')))
  const {url}=adapters[monitor.id]
  const r=await request(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key}})
  if(!r.ok)throw Error()
  return r.json()
 }
 let pending:Promise<any>|undefined
 function sync(targets:readonly Monitor[]){
  return pending??=Promise.all(targets.map(async monitor=>{
   const n=monitor.id
   if(monitor.metric!=='subscription'&&!fs.existsSync(path(n+'.key')))return
   let info:any
   try{info=meter(n,await query(monitor))}catch{info={left:null,error:monitor.auth==='cli'?'codexLogin':fs.existsSync(path(n+'.key'))?'checkKey':'noKey'}}
   put(n+'.meter',{at:Date.now(),...info})
  })).finally(()=>pending=undefined)
 }
 async function refresh(id?:unknown){
   const targets=id===undefined?monitors:monitors.filter(m=>m.id===id)
   if(!targets.length)return 'failed'
   while(pending)await pending
   await sync(targets)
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
   await sync(monitors.filter(m=>m.id===n))
   return 'saved'
 }
 function status(){
  const savedKeys=Object.fromEntries(monitors.filter(m=>m.auth==='key').map(m=>[m.id,fs.existsSync(path(m.id+'.key'))]))
  const visible=monitors.filter(m=>m.metric==='subscription'||savedKeys[m.id])
  return {savedKeys,meters:visible.map(({id})=>({...cachedMeter(id,get(id+'.meter')),id}))}
 }
 return {sync:()=>sync(monitors),syncRouting:()=>sync(routingMonitors),save,status,refresh}
}
