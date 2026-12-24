import type {Catalog,Discovery} from './connections'
import type {Language,Message} from './i18n'
import type {Interval} from './usage'

export type IncidentStage='investigating'|'identified'|'monitoring'|'resolved'
export type Bulletin={url:string,date:number,text:string,reply:boolean,reference?:string,stage?:IncidentStage,
 kind:'resetNews'|'incident'|'correction'|'featureNews'|'releaseNews'|'posts'}
export type Feed={id:string,ids:string[],author?:string,mirror?:boolean,at:number,failed:boolean,items:Bulletin[]}
export const channels=['language','dashboard','discover','catalog','intelligence','openBulletin','sync','save','enable','restore','cursorConnect','cursorDisconnect'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'language'|'dashboard'|'discover'|'catalog'|'intelligence'|'openBulletin'>

export type Lens={
 intelligence:(disabled:string[])=>Promise<Feed[]|'failed'>
 openBulletin:(url:string)=>Promise<boolean|'failed'>
 language:(next?:Language)=>Promise<Language|'failed'>
 catalog:(refresh?:boolean)=>Promise<(Catalog & {failed:boolean})|'failed'>
 discover:()=>Promise<Discovery|'failed'>
 dashboard:(view:boolean|Interval)=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
