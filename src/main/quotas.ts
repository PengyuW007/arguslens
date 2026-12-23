import {safeStorage} from 'electron'
import * as fs from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {meter,cachedMeter} from './data.ts'
import type {userFiles} from './storage.ts'

const home=homedir(),env=process.env
const names=['go','codex','deepseek']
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

export function createQuotas(files:ReturnType<typeof userFiles>){
 const {path,put,get}=files
 async function query(n:string){
  if(n==='codex')return codex()
  const key=safeStorage.decryptString(fs.readFileSync(path(n+'.key')))
  const url=n==='go'?'https://opencode.ai/inference/go/v1/usage':'https://api.deepseek.com/user/balance'
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key}})
  if(!r.ok)throw Error()
  return r.json()
 }
 let pending:Promise<any>|undefined
 function sync(){
  return pending??=Promise.all(names.map(async n=>{
   let info:any
   try{info=meter(n,await query(n))}catch{info={left:null,error:n==='codex'?'codexLogin':fs.existsSync(path(n+'.key'))?'checkKey':'noKey'}}
   put(n+'.meter',{at:Date.now(),...info})
  })).finally(()=>pending=undefined)
 }
 async function save(keys:Record<string,string>){
  if(!safeStorage.isEncryptionAvailable())return 'encryptionError'
  await pending
  for(const n of ['go','deepseek']){
   if(keys[n]?.trim())fs.writeFileSync(path(n+'.key'),safeStorage.encryptString(keys[n].trim()),{mode:0o600})
   else if(keys['remove'+n])fs.rmSync(path(n+'.key'),{force:true})
   put(n+'.meter',{left:null,at:0})
  }
  await sync();return 'saved'
 }
 function status(){
  const savedKeys={go:fs.existsSync(path('go.key')),deepseek:fs.existsSync(path('deepseek.key'))}
  return {savedKeys,meters:names.map(n=>cachedMeter(n,get(n+'.meter')))}
 }
 return {sync,save,status}
}
