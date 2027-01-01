// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {createWriteStream,lstatSync} from 'node:fs'
import {chmod,link,mkdir,mkdtemp,rm,stat} from 'node:fs/promises'
import {join,isAbsolute} from 'node:path'
import {pipeline} from 'node:stream/promises'
import type {releaseFor} from './tool-releases.ts'

type Release=NonNullable<ReturnType<typeof releaseFor>>
const maxBytes=768*1024*1024

export function managedBin(home:string){
  return join(home,'.arguslens','clients')
}

function privateDirectory(path:string){
  const info=lstatSync(path)
  return info.isDirectory()&&(!process.getuid||info.uid===process.getuid()&&(info.mode&0o022)===0)
}

export function managedBinary(home:string,name:string,platform=process.platform){
  try{
    if(!/^[a-z][a-z0-9-]*$/.test(name)||!privateDirectory(join(home,'.arguslens'))||!privateDirectory(managedBin(home)))return
    const file=join(managedBin(home),name+(platform==='win32'?'.exe':''))
    const info=lstatSync(file)
    if(info.isFile()&&info.size&&(!process.getuid||info.uid===process.getuid()&&(info.mode&0o022)===0))return file
  }catch{}
}

async function download(release:Release,signal:AbortSignal,request:typeof fetch){
  const options={redirect:'manual',credentials:'omit',signal} as const
  let reply=await request(release.url,options)
  if(reply.status===302&&release.name==='aihubmix'){
    const url=new URL(reply.headers.get('location')||'')
    await reply.body?.cancel()
    if(url.origin!=='https://release-assets.githubusercontent.com'||url.username||url.password)throw Error()
    reply=await request(url,options)
  }
  const size=Number(reply.headers.get('content-length'))
  if(reply.status!==200||!reply.body||size>maxBytes){
    await reply.body?.cancel()
    throw Error()
  }
  return {body:reply.body,size}
}

async function extract(archive:string,member:string,dest:string,signal:AbortSignal){
  const windows=process.platform==='win32'
  const root=process.env.SystemRoot
  if(windows&&(!root||!/^\w:[\\/]/.test(root)))throw Error()
  const tar=windows?join(root!,'System32','tar.exe'):'/usr/bin/tar'
  // Stream just the pinned native member. Never unpack paths or run install scripts.
  const proc=spawn(tar,['-xOf',archive,member],{signal,stdio:['ignore','pipe','ignore'],
    env:windows?{SystemRoot:root}:{},windowsHide:true})
  try{
    const done=once(proc,'close')
    const write=pipeline(proc.stdout,async function*(source){
      let size=0
      for await(const chunk of source){
        if((size+=chunk.length)>maxBytes)throw Error()
        yield chunk
      }
    },createWriteStream(dest,{flags:'wx',mode:0o600}),{signal})
    const [[exit]]=await Promise.all([done,write])
    if(exit!==0)throw Error()
  }finally{if(proc.exitCode===null)proc.kill()}
}

// The caller supplies a release selected by monitor ID in the main process.
// There is no IPC for URLs, paths, hashes or command arguments.
export async function installRelease(home:string,release:Release,signal:AbortSignal,
  progress:(percent:number)=>void,request=fetch){
  signal.throwIfAborted()
  if(!isAbsolute(home)||/^[\\/]{2}/.test(home)||!/^[a-z][a-z0-9-]*$/.test(release.name))throw Error()
  const bin=managedBin(home)
  for(const dir of [join(home,'.arguslens'),bin]){
    try{await mkdir(dir,{mode:0o700})}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e}
    if(!privateDirectory(dir))throw Error()
  }
  const stage=await mkdtemp(join(bin,'.install-'))
  try{
    const {body,size}=await download(release,signal,request)
    const hash=createHash(release.digest.length===128?'sha512':'sha256')
    const payload=join(stage,'download')
    let received=0
    await pipeline(body,async function*(stream){
      for await(const chunk of stream){
        if((received+=chunk.length)>maxBytes)throw Error()
        hash.update(chunk)
        if(size>0)progress(Math.min(99,Math.floor(received*100/size)))
        yield chunk
      }
    },createWriteStream(payload,{flags:'wx',mode:0o600}),{signal})
    if(!received||hash.digest('hex')!==release.digest)throw Error()
    const exe=release.member?join(stage,'native'):payload
    if(release.member)await extract(payload,release.member,exe,signal)
    if(!(await stat(exe)).size)throw Error()
    await chmod(exe,0o700)
    signal.throwIfAborted()
    // Publish without replacing a file created by a concurrent installer.
    await link(exe,join(bin,release.name+(process.platform==='win32'?'.exe':'')))
    progress(100)
  }finally{await rm(stage,{recursive:true,force:true,maxRetries:3})}
}
