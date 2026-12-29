// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {currentReading,desktopOnly,connectionState,type Monitor} from '../shared/connections.ts'

export function connectionMethod(m?:Monitor){
 if(!m)return ''
 if(m.id==='cursor'||'sessionOnly' in m)return 'Web sign-in'
 if(m.id==='tokenhub'||m.id==='tokenhub-hunyuan')return 'CLI profile'
 if('optIn' in m)return 'Local sign-in'
 if(m.id==='xai')return 'Team key'
 if(m.id==='huggingface'||m.id==='huggingface-org')return 'Billing token'
 return m.auth==='key'&&desktopOnly(m.id)?'API key':''
}

export function localAccount(m:Monitor|undefined,meter:any){
 if(!m||!meter)return false
 if(m.id==='cursor')return meter.notice==='cachedAccount'&&!!meter.identity
 if('sessionOnly' in m)return false
 if('optIn' in m)return currentReading(meter)
 return m.auth==='client'||m.auth==='desktop'
}

// Desktop filters distinguish a supported client awaiting data from an unsupported provider.
export function accountState(monitor:Monitor|undefined,saved:boolean,meter:any,local:boolean){
 if(!monitor&&!local)return 'providerDirectory'
 if(monitor?.id==='codex'&&meter?.error==='codexMissing')return 'pendingCheck'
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
