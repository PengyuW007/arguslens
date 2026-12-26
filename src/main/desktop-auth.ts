// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFile} from 'node:child_process'
import {createHash,generateKeyPairSync,randomBytes,randomUUID,sign,verify} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {enclave,fingerprint,keyFolder,loadKey,macPublisher,type MacKey} from './mac-sync.ts'
import {createServer} from 'node:http'
import {translate} from '../shared/i18n.ts'

const host='127.0.0.1:48929'
const path='/auth/callback'
export function pkce(){
 const verifier=randomBytes(32).toString('base64url')
 return {verifier,challenge:{
   code_challenge:createHash('sha256').update(verifier).digest('base64url'),
   code_challenge_method:'s256'
 }}
}

export async function browserGrant(url:string,provider:'google'|'github',open:(url:string)=>Promise<void>,signal:AbortSignal,
 t:(key:'browserInvalid'|'browserReturn')=>string=key=>translate('en',key)){
 signal.throwIfAborted()
 const {verifier,challenge}=pkce()
 const params=new URLSearchParams({provider,redirect_to:'http://'+host+path,...challenge})
 const server=createServer()
 try{
   const code=await new Promise<string>((resolve,reject)=>{
     let done=false
     signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
     server.once('error',reject)
     server.on('request',(req,res)=>{
       res.setHeader('Cache-Control','no-store')
       res.setHeader('Referrer-Policy','no-referrer')
       res.setHeader('Content-Type','text/plain; charset=utf-8')
       if(done||signal.aborted||req.method!=='GET'||req.headers.host!==host||!req.url?.startsWith(path+'?')){
         res.writeHead(404).end()
         return
       }
       const query=new URLSearchParams(req.url.slice(path.length+1))
       const value=query.get('code')
       if(!query.has('error')&&(!value||value.length>1024||query.getAll('code').length!==1)){
         res.writeHead(400).end(t('browserInvalid'))
         return
       }
       done=true
       res.end(t('browserReturn'))
       if(query.has('error')||!value)reject(Error())
       else resolve(value)
     })
     server.listen({host:'127.0.0.1',port:48929,exclusive:true},()=>{
       if(!signal.aborted)open(url+'/auth/v1/authorize?'+params).catch(reject)
     })
   })
   return {auth_code:code,code_verifier:verifier}
 }finally{
   server.close()
   server.closeAllConnections()
 }
}

type Platform='Mac'|'Windows'
type Storage=Pick<typeof import('electron').safeStorage,'encryptString'|'decryptString'|'isEncryptionAvailable'>
type Native=ReturnType<typeof enclave>
type Publisher=ReturnType<typeof macPublisher>
const sha=(text:string)=>createHash('sha256').update(text).digest()
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function pipe(exe:string,args:string[],input:object):Promise<any>{
  return new Promise((resolve,reject)=>{
    const env=process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{}
    const child=execFile(exe,args,{env,timeout:30000,maxBuffer:8192,windowsHide:true},(error,out)=>{
      if(error)return reject('invalid-key')
      try{resolve(JSON.parse(out))}catch{reject('invalid-key')}
    })
    child.stdin!.on('error',()=>reject('invalid-key'))
    child.stdin!.end(JSON.stringify(input))
  })
}

// The native provider creates only nonexportable TPM keys. The script
// is fixed, with the key name and digest arriving as JSON through stdin.
const cng=String.raw`
$ErrorActionPreference = 'Stop'
$r = [Console]::In.ReadToEnd() | ConvertFrom-Json
$provider = [Security.Cryptography.CngProvider]::new('Microsoft Platform Crypto Provider')
if ($r.operation -eq 'create') {
  $p = [Security.Cryptography.CngKeyCreationParameters]::new()
  $p.Provider = $provider
  $p.ExportPolicy = [Security.Cryptography.CngExportPolicies]::None
  $p.KeyUsage = [Security.Cryptography.CngKeyUsages]::Signing
  $name = 'ArgusLens-' + [guid]::NewGuid()
  $key = [Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::ECDsaP256,$name,$p)
  $blob = $key.Export([Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob)
  if ($blob.Length -ne 72) {throw 'Invalid key'}
  @{handle=$name;point=[Convert]::ToBase64String($blob[8..71])} | ConvertTo-Json -Compress
} else {
  $key = [Security.Cryptography.CngKey]::Open($r.handle,$provider)
  if ($key.ExportPolicy -ne 0) {throw 'Invalid key'}
  $signer = [Security.Cryptography.ECDsaCng]::new($key)
  $hash = [Security.Cryptography.SHA256]::Create().ComputeHash([Convert]::FromBase64String($r.digest))
  @{signature=[Convert]::ToBase64String($signer.SignHash($hash))} | ConvertTo-Json -Compress
}
`
export function windowsKey(root:string,run=pipe):Native{
  const exe=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const args=['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(cng,'utf16le').toString('base64')]
  return {
    async create(){
      const {handle,point}=await run(exe,args,{operation:'create'})
      const prefix=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d03010703420004','hex')
      return {handle,publicKey:Buffer.concat([prefix,Buffer.from(point,'base64')]).toString('base64')}
    },
    async sign(handle,digest){
      if(!handle.startsWith('ArgusLens-')||!uuid.test(handle.slice(10))||digest.length!==32)throw 'invalid-key'
      return (await run(exe,args,{operation:'sign',handle,digest:digest.toString('base64')})).signature
    }
  }
}

// For a first installation without working hardware support, safeStorage
// protects a local software key. Never downgrade or replace a stored key.
export function installationKey(native:Native):Native{
  return {
    async create(){
      try{return await native.create()}catch{
        const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
        return {publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64'),
          handle:'local:'+privateKey.export({type:'pkcs8',format:'der'}).toString('base64')}
      }
    },
    async sign(handle,digest){
      if(!handle.startsWith('local:'))return native.sign(handle,digest)
      const key=Buffer.from(handle.slice(6),'base64')
      try{return sign('sha256',digest,{key,format:'der',type:'pkcs8',dsaEncoding:'ieee-p1363'}).toString('base64')}
      catch{throw 'invalid-key'}finally{key.fill(0)}
    }
  }
}

export function deviceEnrollment(url:string,platform:Platform,device:string,native:Native,
  load:()=>MacKey|undefined,save:(record:MacKey)=>void){
  let expected:string|undefined
  function read(){
    const record=load()
    if(record){
      if(record.url!==url||record.device!==device||!record.handle)throw 'invalid-key'
      const id=fingerprint(record)
      if(expected&&expected!==id)throw 'invalid-key'
      expected=id
    }else if(expected)throw 'invalid-key'
    return record
  }
  async function prepareDevice(){
    try{
      const saved=read()
      const record=saved??{url,device,...await native.create()}
      const key=fingerprint(record)
      const digest=sha(JSON.stringify(['arguslens.check.v1',url,device,key]))
      const proof=await native.sign(record.handle,digest)
      if(!verify('sha256',digest,{key:Buffer.from(record.publicKey,'base64'),type:'spki',format:'der',
        dsaEncoding:'ieee-p1363'},Buffer.from(proof,'base64')))throw 'invalid-key'
      if(!saved)save(record)
      expected=key
      return key
    }catch{throw 'invalid-key'}
  }
  const publishDevice:Publisher=async (user,collect,send)=>{
    const {owner,access,intent}=user
    let record
    try{record=read()}catch{throw 'invalid-key'}
    if(!record||device!==user.device)throw 'invalid-key'
    const {publicKey,handle}=record
    const publish=macPublisher(record,native.sign,platform)
    return publish(user,collect,async body=>{
      if(body.action!=='begin'||!intent)return send(body)
      const issued=await send({...body,intent})
      if(!issued.registration)return issued
      const nonce=issued.registration
      if(typeof nonce!=='string'||!uuid.test(nonce))throw 403
      const {session_id}=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString())
      const key=body.key
      const binding=['arguslens.enroll.v1',url,owner,session_id,platform,device,key,intent,nonce]
      const signature=await native.sign(handle,sha(JSON.stringify(binding)))
      await send({action:'enroll',platform,device,key,intent,nonce,publicKey,signature})
      return send(body)
    })
  }
  return {keyDevice:device,prepareDevice,publishDevice}
}

export function desktopKeys(home:string,root:string,resources:string,url:string,storage:Storage,
  os:NodeJS.Platform=process.platform,provider?:Native){
  if(os!=='darwin'&&os!=='win32'||!storage.isEncryptionAvailable())return {}
  const mac=os==='darwin'
  const platform=mac?'Mac':'Windows'
  const native=provider??(mac?enclave(join(resources,'mac-key')):windowsKey(process.env.SystemRoot!))
  const file=join(root,'device-'+sha(url).toString('hex')+'.bin')
  if(mac&&!existsSync(file)){
    const folder=keyFolder(home,url)
    if(existsSync(join(folder,'device.json'))||existsSync(join(folder,'pin.sql'))){
      const legacy=loadKey(home,url)
      return deviceEnrollment(url,platform,legacy.device,native,()=>loadKey(home,url),()=>{throw 'invalid-key'})
    }
  }
  // An independent marker keeps loss of just the encrypted key file from
  // turning the next launch into a new installation.
  const marker=file+'.id'
  const existing=existsSync(file)
  const load=():MacKey|undefined=>{
    if(!existsSync(file)){
      if(existing||existsSync(marker))throw 'invalid-key'
      return
    }
    const record=JSON.parse(storage.decryptString(readFileSync(file)))
    if(record.url!==url||existsSync(marker)&&readFileSync(marker,'utf8')!==fingerprint(record))throw 'invalid-key'
    return record
  }
  const save=(record:MacKey)=>{
    const create={mode:0o600,flag:'wx',flush:true}
    const encrypted=storage.encryptString(JSON.stringify(record))
    writeFileSync(file,encrypted,create)
    writeFileSync(marker,fingerprint(record),create)
  }
  const device=load()?.device??randomUUID()
  return deviceEnrollment(url,platform,device,installationKey(native),load,save)
}
