// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {connectionState,type Monitor} from '../shared/connections.ts'

// Desktop filters distinguish a supported client awaiting data from an unsupported provider.
export function accountState(monitor:Monitor|undefined,saved:boolean,meter:any,local:boolean){
 if(!monitor&&!local)return 'providerDirectory'
 if(monitor?.id==='codex'&&meter?.error==='codexMissing')return 'pendingCheck'
 if(monitor?.auth==='client'||monitor?.auth==='desktop'){
   if(!meter)return local?'pendingCheck':'providerDirectory'
   if(meter.error)return 'checkFailed'
   if(meter.notice)return 'pendingCheck'
 }
 return connectionState(monitor,saved,meter)
}

// Keep discovery and login hints available in account management.
export function showReading(meter:any,saved:boolean){
 if(meter.id==='cursor')return !!meter.cursorEnabled
 if(saved||meter.previouslyConnected)return true
 if(meter.error)return meter.id==='codex'&&meter.codexStep==='account/rateLimits/read'
 return !!meter.rows?.length
}

export function quotaView(value:string|null){
 return value==='cards'?'cards':'list'
}

export function expandedQuota(preferences:Record<string,boolean>,name:string,count:number){
 return typeof preferences[name]==='boolean'?preferences[name]:count<=3
}

export function quotaLevel(left:number){
 return left<=0?'quotaEmpty':left<=10?'quotaLow':null
}
