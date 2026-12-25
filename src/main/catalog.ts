// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Catalog,ProviderModels,Model} from '../shared/connections.ts'
import type {userFiles} from './storage.ts'

const cache='models-dev.json'
const day=24*60*60*1000
const maxBytes=24*1024*1024

function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}
function label(value:unknown){
  if(typeof value==='string'&&value.trim()&&value.length<=512&&!/[\u0000-\u001f\u007f]/.test(value))return value
}
function limit(value:unknown){
  if(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)return value
}
function price(value:unknown){
  if(typeof value==='number'&&Number.isFinite(value)&&value>=0)return value
}
function flag(value:unknown){
  if(typeof value==='boolean')return value
}
function modalities(value:unknown){
  if(Array.isArray(value)&&value.length&&value.every(label))return value as string[]
}

// Keep the v1 field names so disk and network data pass through the same allowlist.
export function parseCatalog(value:unknown):ProviderModels{
  if(!record(value))throw Error('Invalid catalog')
  const providers:ProviderModels=Object.create(null)
  let count=0
  for(const [id,provider] of Object.entries(value)){
    if(!label(id)||!record(provider)||provider.id!==id||!record(provider.models))continue
    const models:Record<string,Model>=Object.create(null)
    for(const [key,m] of Object.entries(provider.models)){
      if(!label(key)||!record(m)||m.id!==key)continue
      if(++count>50000)throw Error('Too many catalog models')
      const limits=record(m.limit)?m.limit:{}
      const cost=record(m.cost)?m.cost:{}
      const read=price(cost.cache_read),write=price(cost.cache_write)
      const modes=record(m.modalities)?m.modalities:{}
      models[key]={
        id:key,name:label(m.name),reasoning:flag(m.reasoning),tool_call:flag(m.tool_call),
        limit:{context:limit(limits.context),output:limit(limits.output)},
        cost:{input:price(cost.input),output:price(cost.output),
          ...(read!=null?{cache_read:read}:{}),...(write!=null?{cache_write:write}:{})},
        modalities:{input:modalities(modes.input),output:modalities(modes.output)}
      }
    }
    if(Object.keys(models).length)providers[id]={id,name:label(provider.name),models}
  }
  if(!count)throw Error('Empty catalog')
  return providers
}

async function download(request:typeof fetch){
  const response=await request('https://models.dev/api.json',{
    redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)
  })
  if(!response.ok||!response.body)throw Error('Catalog unavailable')
  const chunks:Uint8Array[]=[]
  let size=0
  for await(const chunk of response.body){
    size+=chunk.byteLength
    if(size>maxBytes)throw Error('Catalog too large')
    chunks.push(chunk)
  }
  return parseCatalog(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}

export function createCatalog(files:ReturnType<typeof userFiles>,request=fetch,now=Date.now){
  let current:Catalog={at:0,providers:{}}
  let pending:Promise<void>|undefined
  let failed=false
  try{
    const {at,providers}=files.get(cache)
    if(Number.isSafeInteger(at)&&at>0&&at<=now())current={at,providers:parseCatalog(providers)}
  }catch{} // Ignore unreadable snapshots and start with local discovery.

  async function update(){
    try{
      const providers=await download(request)
      const next={at:now(),providers}
      files.put(cache,next)
      current=next
      failed=false
    }catch{failed=true}
  }
  async function refresh(force=false){
    const age=now()-current.at
    if(force||!current.at||age<0||age>=day){
      await (pending??=update().finally(()=>{pending=undefined}))
    }
    return current
  }
  const status=()=>({at:current.at,updating:!!pending,failed})
  return {read:()=>current,refresh,status}
}
