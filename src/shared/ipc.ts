// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Command,DesktopState} from './desktop'
import type {Catalog,CatalogClient,Discovery} from './connections'
import type {Language,Message} from './i18n'
import type {Interval,RangeDays} from './usage'

export type IncidentStage='investigating'|'identified'|'monitoring'|'resolved'
export type Bulletin={url:string,date:number,text:string,headline?:string,reply:boolean,reference?:string,stage?:IncidentStage,
 kind:'resetNews'|'incident'|'correction'|'featureNews'|'releaseNews'|'posts'}
export type Feed={id:string,ids:string[],author?:string,official?:boolean,paused?:boolean,mirror?:boolean,at:number,failed:boolean,items:Bulletin[]}
export type RoutingCheck={
 opencode:boolean
 models:{ref:string,free:boolean,blocked:boolean,source?:'configuration'|'plugin'|'history'}[]
 detected:boolean
 error?:Message
}

export function routingCandidates(report?:RoutingCheck,free=false){
 if(!report?.opencode||report.error)return []
 return report.models.filter(m=>m.source&&!m.blocked&&(!m.free||free===true))
}

export const channels=['routingCheck','monitoring','previewGrants','desktop','language','dashboard','discover','clientModels','catalog','intelligence','openBulletin','sync','save','enable','restore','accountLogin','cancelLogin','cursorConnect','cursorDisconnect','savedKey'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'routingCheck'|'previewGrants'|'desktop'|'language'|'dashboard'|'discover'|'clientModels'|'catalog'|'intelligence'|'openBulletin'|'savedKey'>
export type SavedKeyResult={key:string}|'copied'|'failed'

export type Lens={
 previewGrants:()=>Promise<import('./openai-billing').GrantResult>
 desktop:(command:Command)=>Promise<DesktopState|'failed'>
 savedKey:(input:{id:string,action:'reveal'|'copy'})=>Promise<SavedKeyResult>
 intelligence:(disabled:string[])=>Promise<Feed[]|'failed'>
 openBulletin:(url:string)=>Promise<boolean|'failed'>
 language:(next?:Language)=>Promise<Language|'failed'>
 catalog:(refresh?:boolean)=>Promise<(Catalog & {failed:boolean})|'failed'>
 routingCheck:()=>Promise<RoutingCheck|'failed'>
 discover:(mode?:'installations')=>Promise<Discovery|'failed'>
 clientModels:(id:CatalogClient)=>Promise<string[]|'failed'>
 dashboard:(view:boolean|Interval|{interval:Interval|RangeDays|'today',zone:string}|{interval:'tasks'|number,zone:string,from:string,to:string})=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
