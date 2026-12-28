// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Command,DesktopState} from './desktop'
import type {Catalog,Discovery} from './connections'
import type {Language,Message} from './i18n'
import type {Interval,RangeDays} from './usage'

export type IncidentStage='investigating'|'identified'|'monitoring'|'resolved'
export type Bulletin={url:string,date:number,text:string,headline?:string,reply:boolean,reference?:string,stage?:IncidentStage,
 kind:'resetNews'|'incident'|'correction'|'featureNews'|'releaseNews'|'posts'}
export type Feed={id:string,ids:string[],author?:string,official?:boolean,paused?:boolean,mirror?:boolean,at:number,failed:boolean,items:Bulletin[]}
export const channels=['monitoring','previewGrants','desktop','language','dashboard','discover','catalog','intelligence','openBulletin','sync','save','enable','restore','accountLogin','cancelLogin','cursorConnect','cursorDisconnect','savedKey'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'previewGrants'|'desktop'|'language'|'dashboard'|'discover'|'catalog'|'intelligence'|'openBulletin'|'savedKey'>
export type SavedKeyResult={key:string}|'copied'|'failed'

export type Lens={
 previewGrants:()=>Promise<import('./openai-billing').GrantResult>
 desktop:(command:Command)=>Promise<DesktopState|'failed'>
 savedKey:(input:{id:string,action:'reveal'|'copy'})=>Promise<SavedKeyResult>
 intelligence:(disabled:string[])=>Promise<Feed[]|'failed'>
 openBulletin:(url:string)=>Promise<boolean|'failed'>
 language:(next?:Language)=>Promise<Language|'failed'>
 catalog:(refresh?:boolean)=>Promise<(Catalog & {failed:boolean})|'failed'>
 discover:()=>Promise<Discovery|'failed'>
 dashboard:(view:boolean|Interval|{interval:Interval|RangeDays|'today',zone:string})=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
