// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFile} from 'node:child_process'
import {createHash,createPublicKey,verify} from 'node:crypto'
import {closeSync,constants,fstatSync,openSync,readFileSync} from 'node:fs'
import {join} from 'node:path'

type Session={intent?:string,owner:string,device:string,access:string}
type Send=(body:{action:string,[key:string]:unknown})=>Promise<any>
export type MacKey={url:string,device:string,publicKey:string,handle:string}
const sha=(data:string|Buffer)=>createHash('sha256').update(data).digest()
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

export function keyFolder(home:string,url:string){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))throw Error('Invalid project URL')
  return join(home,'Library','Application Support','ArgusLens','Device Keys',new URL(url).hostname)
}

export function fingerprint({url,device,publicKey}:Omit<MacKey,'handle'>){
  if(!uuid.test(device)||typeof device!=='string'||typeof publicKey!=='string'||
     !/^[A-Za-z0-9+/]{122}==$/.test(publicKey)||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))throw Error('Invalid device')
  const key=Buffer.from(publicKey,'base64')
  const spki=createPublicKey({key,format:'der',type:'spki'})
  if(spki.asymmetricKeyDetails?.namedCurve!=='prime256v1'||
    spki.export({format:'der',type:'spki'}).toString('base64')!==publicKey)throw Error('Invalid public key')
  return sha(key).toString('base64')
}

export function loadKey(home:string,url:string):MacKey{
  const file=openSync(join(keyFolder(home,url),'device.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=fstatSync(file)
    if(!stat.isFile()||stat.size>8192||stat.uid!==process.getuid?.()||stat.mode&0o077)throw Error('Insecure device file')
    const record=JSON.parse(readFileSync(file,'utf8'))
    if(record?.url!==url||typeof record.handle!=='string'||!record.handle)throw Error('Invalid device file')
    fingerprint(record)
    return record
  }finally{closeSync(file)}
}

export function enclave(helper:string){
  function request(data:object):Promise<any>{
    return new Promise((resolve,reject)=>{
      const child=execFile(helper,[],{timeout:8000,maxBuffer:8192,env:{}},(error,out)=>{
        if(error)return reject('invalid-key')
        try{resolve(JSON.parse(out))}catch{reject('invalid-key')}
      })
      child.stdin!.on('error',()=>reject('invalid-key'))
      child.stdin!.end(JSON.stringify(data))
    })
  }
  return {
    create:():Promise<{publicKey:string,handle:string}>=>request({operation:'create'}),
    async sign(handle:string,digest:Buffer):Promise<string>{
      const {signature}=await request({operation:'sign',handle,digest:digest.toString('base64')})
      return signature
    }
  }
}

export async function checkKey(helper:string,record:MacKey){
  const digest=sha(JSON.stringify(['arguslens.mac.check.v1',record.url,record.device,fingerprint(record)]))
  const proof=await enclave(helper).sign(record.handle,digest)
  if(!verify('sha256',digest,{key:Buffer.from(record.publicKey,'base64'),format:'der',type:'spki',
    dsaEncoding:'ieee-p1363'},Buffer.from(proof,'base64')))throw Error('Device key verification failed')
}

// Only the main process supplies a freshly collected snapshot. The renderer never signs bytes.
export function macPublisher(record:MacKey,sign:ReturnType<typeof enclave>['sign'],platform:'Mac'|'Windows'='Mac'){
  const {url,handle,device}=record
  const key=fingerprint(record)
  return async <T extends object>(user:Session,collect:()=>Promise<T>,send:Send)=>{
    const {owner,access}=user
    if(device!==user.device)throw 'invalid-key'
    const {session_id:session}=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString())
    if(!uuid.test(session)||!uuid.test(owner))throw 401
    const {nonce}=await send({action:'begin',device,key,platform})
    if(!uuid.test(nonce))throw 403
    const snapshot=await collect()
    const payload=JSON.stringify(snapshot)
    const domain=platform==='Windows'?'arguslens.windows.pin.v1':'arguslens.mac.pin.v1'
    const digest=sha(JSON.stringify([domain,url,owner,session,device,key,nonce,sha(payload).toString('hex')]))
    const signature=await sign(handle,digest)
    await send({action:'publish',device,key,platform,nonce,payload,signature})
    return snapshot
  }
}
