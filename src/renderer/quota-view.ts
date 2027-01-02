// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {translate,type Language,type Message} from '../shared/i18n.ts'
import {currentReading,desktopOnly,connectionState,matchesClient,monitors,type Installations,type Monitor} from '../shared/connections.ts'

export function connectionMethod(m?:Monitor,lang:Language='en'){
 if(!m)return ''
 const key=m.id==='cursor'||'sessionOnly' in m?'methodWeb':
   m.id==='tokenhub'||m.id==='tokenhub-hunyuan'?'methodProfile':
   'optIn' in m?'methodLocal':m.id==='xai'?'methodTeam':
   m.id==='huggingface'||m.id==='huggingface-org'?'methodBilling':
   m.auth==='key'?'apiKey':'methodLocal'
 return translate(lang,key)
}

export function localAccount(m:Monitor|undefined,meter:any){
 if(!m||!meter)return false
 if(m.id==='codex')return !!(meter.rows?.length||meter.codexSource||meter.error==='codexSignedOut')
 if(m.id==='cursor')return meter.notice==='cachedAccount'&&!!meter.identity
 if('sessionOnly' in m)return false
 if('optIn' in m)return currentReading(meter)
 return m.auth==='client'||m.auth==='desktop'
}

// A completed check can explain why no subscription window is available.
function museStatus(error?:string){
 if(error==='museNoAllowance')return 'noPlanReading'
 if(error==='museApiKey')return 'apiKey'
 if(error==='museNoUsage')return 'noReadings'
}

// Desktop filters distinguish a supported client awaiting data from an unsupported provider.
export function accountState(monitor:Monitor|undefined,saved:boolean,meter:any,local:boolean){
 if(!monitor&&!local)return 'providerDirectory'
 const muse=monitor?.id==='meta-muse'&&museStatus(meter?.error)
 if(muse)return muse
 if(['codexMissing','cliMissing','cliVersion','clientNoAllowance','clientStale','tccliProfile','kimiRegion'].includes(meter?.error))return 'pendingCheck'
 if(monitor&&meter?.rows?.length&&(desktopOnly(monitor.id)||monitor.id==='cursor')&&!meter.error&&!currentReading(meter))return 'pendingCheck'
 if(monitor?.auth==='client'||monitor?.auth==='desktop'){
   if(!meter)return local?'pendingCheck':'providerDirectory'
   if(meter.error)return 'checkFailed'
   if(meter.notice)return 'pendingCheck'
 }
 return connectionState(monitor,saved,meter)
}

// Keep discovery and login hints available in account management.
export function showReading(meter:any,saved:boolean){
 if(desktopOnly(meter.id)||meter.sharedGrok||meter.id==='cursor'&&meter.rows?.length)return currentReading(meter)
 if(meter.id==='cursor')return !!meter.cursorEnabled
 if(saved||meter.previouslyConnected)return true
 if(meter.error)return meter.id==='codex'&&meter.codexStep==='account/rateLimits/read'
 return !!meter.rows?.length
}

// Only these pairs share a launcher. A common provider alone does not imply a shared client.
const sharedTools:Partial<Record<Monitor['id'],string>>={
 antigravity:'agy','antigravity-credits':'agy',tokenhub:'tccli','tokenhub-hunyuan':'tccli'
}

// Filter individual monitors before grouping so a hidden or connected option never hides its sibling.
export function pendingClients(installed:Installations,dashboard:{
 meters:{id:string,error?:string,notice?:string}[],excluded?:Record<string,string>
},displayed:{id:string}[],search:string){
 const pending=monitors.flatMap(m=>{
   const found=installed[m.id]
   if(!(found?.app||found?.cli)||dashboard.excluded?.['monitor:'+m.id]||!matchesClient(m,search)||
      displayed.some(reading=>reading.id===m.id))return []
   const reading=dashboard.meters.find(r=>r.id===m.id)
   if(reading?.notice==='sharedPool')return []
   const error=reading?.error
   const muse=m.id==='meta-muse'&&found.cli&&museStatus(error)
   const label:Message=found.cli===false?'needsCli':muse?muse:
     error==='clientNoAllowance'?'noPlanReading':
     ['clientSignedOut','codexSignedOut','harnessSignedOut','cursorExpired'].includes(error??'')?'signInNeeded':
     error&&error!=='cliMissing'&&error!=='codexMissing'?'needsAttention':reading?'pendingCheck':'connect'
   return [{id:m.id,name:m.name,label,responded:!!muse,checked:!!reading}]
 })
 return Array.from(Map.groupBy(pending,m=>sharedTools[m.id]??m.id),([key,options])=>{
   const id=options[0].id
   return {key,options,tool:sharedTools[id],app:!!installed[id].app,cli:!!installed[id].cli,
     checked:options.some(option=>option.checked)}
 }).sort((a,b)=>Number(b.app)-Number(a.app)||Number(b.checked)-Number(a.checked))
}

export type Layout='cards'|'list'

export function quotaView(value:string|null):Layout{
 return value==='cards'?'cards':'list'
}

export function expandedQuota(preferences:Record<string,boolean>,name:string,count:number){
 return typeof preferences[name]==='boolean'?preferences[name]:count<=3
}

export function quotaLevel(left:number){
 return left<=0?'quotaEmpty':left<=10?'quotaLow':null
}
