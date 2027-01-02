// Copyright 2027 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountError,meter} from './adapters.ts'

export const museHome='https://muse.ai/'
export type MuseCache={action?:string}
const invalid=()=>new AccountError('invalidReading')
const mib=1024*1024

// The Next.js page can contain script names and the sign-in state inside encoded JSON.
const unquote=(text:string)=>text.replace(/\\{1,3}"/g,'"')

// Only fetch script filenames from the site's own static directory. No code is evaluated.
function scripts(text:string,limit:number){
  const files=new Set<string>()
  for(const match of unquote(text).matchAll(/["'](?:\/_next\/)?(static\/(?:immutable\/)?chunks\/[\w.~-]{1,180}\.js)(?:\?[^"'\s]{0,200})?["']/g)){
    files.add(museHome+'_next/'+match[1])
    if(files.size===limit)break
  }
  return [...files]
}

function loggedOut(text:string){
  return /"prelude"\s*:\s*\{\s*"user"\s*:\s*\{\s*"kind"\s*:\s*"loggedOut"/.test(unquote(text))
}

// Only a single successful subscription result can supply a reading.
// Other Flight rows can contain arbitrary page data.
function subscription(text:string){
  let result
  for(const line of text.split('\n')){
    const match=/^[\da-f]+:(\{.*\})\s*$/.exec(line)
    if(!match)continue
    let row
    try{row=JSON.parse(match[1])}catch{continue}
    if(!Object.hasOwn(row,'subscription')&&!Object.hasOwn(row,'success'))continue
    if(result||row.success!==true||!row.subscription)throw invalid()
    result=row
  }
  try{return meter('muse-app',result)}catch{throw invalid()}
}

// The settings action changes between deployments. Cache only its validated
// reference for this session, never the signed-in page, scripts or response.
export async function museReading(request:typeof fetch,current:()=>boolean,cache:MuseCache={}){
  const signal=AbortSignal.timeout(18000)
  let remaining=24*mib
  function check(){
    if(!current())throw new AccountError('invalidKey')
    signal.throwIfAborted()
  }
  async function load(url:string,action?:string){
    check()
    const asset=url!==museHome
    const response=await request(url,{
      method:action?'POST':'GET',redirect:'manual',credentials:asset?'omit':'include',cache:'no-store',signal,
      headers:action?{
        'Next-Action':action,Accept:'text/x-component',Origin:'https://muse.ai',Referer:museHome,
        'Content-Type':'text/plain;charset=UTF-8','Sec-Fetch-Site':'same-origin','Sec-Fetch-Mode':'cors','Sec-Fetch-Dest':'empty'
      }:{Accept:asset?'*/*':'text/html'},
      body:action?JSON.stringify([{includeAgreement:true}]):undefined
    })
    const {status,body}=response
    if(status!==200||!body||!current()){
      await body?.cancel()
      check()
      if(status===429)throw new AccountError('tooManyChecks')
      if(status>=500)throw new AccountError('serviceUnavailable')
      if(!asset&&(status===401||status===403||status>=300&&status<400))throw new AccountError('invalidKey')
      if(asset||action&&[400,404,409].includes(status))return
      throw invalid()
    }
    const parts:Uint8Array[]=[]
    let size=0
    for await(const part of body){
      check()
      size+=part.byteLength
      remaining-=part.byteLength
      if(remaining<0||size>(action?mib:4*mib))throw invalid()
      parts.push(part)
    }
    const text=Buffer.concat(parts).toString('utf8')
    if(!asset&&loggedOut(text))throw new AccountError('invalidKey')
    return text
  }
  async function discover(){
    const page=await load(museHome)
    if(!page)throw invalid()
    const chunks:string[]=[]
    async function scan(paths:string[]){
      for(let i=0;i<paths.length;i+=6){
        const batch=await Promise.all(paths.slice(i,i+6).map(path=>load(path)))
        for(const js of batch){
          if(!js)continue
          const action=/\bcreateServerReference\)?\(\s*"([a-f0-9]{40,64})",[^"\n]{0,240}"fetchSubscriptionAction"\s*\)/.exec(js)
          if(action)return action[1]
          chunks.push(js)
        }
      }
    }
    const direct=await scan(scripts(page,192))
    if(direct)return direct
    // Some deployments preload settings through a numbered lazy module.
    const source=chunks.join('\n')
    const module=/\.A\((\d{1,12})\)\.then\(\(\{[^}]{0,200}preloadHatchSettingsData/.exec(source)?.[1]
    if(!module)throw invalid()
    const loaders=source.matchAll(/[,\[{](\d{1,12}),\w+=>\{\w+\.v\(\w+=>Promise\.all\(\[([^\]]{1,32768})/g)
    const files=loaders.find(match=>match[1]===module)?.[2]
    const lazy=files&&await scan(scripts(files,32))
    if(!lazy)throw invalid()
    return lazy
  }
  let action=cache.action
  let response=action&&await load(museHome,action)
  if(response==null){
    delete cache.action
    action=await discover()
    response=await load(museHome,action)
  }
  check()
  if(!response)throw invalid()
  const reading=subscription(response)
  cache.action=action
  return reading
}
