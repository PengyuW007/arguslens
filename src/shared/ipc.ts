import type {Catalog,Discovery} from './connections'
import type {Language,Message} from './i18n'
import type {Interval} from './usage'

export const channels=['language','dashboard','discover','catalog','sync','save','enable','restore'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'language'|'dashboard'|'discover'|'catalog'>

export type Lens={
 language:(next?:Language)=>Promise<Language|'failed'>
 catalog:(refresh?:boolean)=>Promise<(Catalog & {failed:boolean})|'failed'>
 discover:()=>Promise<Discovery|'failed'>
 dashboard:(view:boolean|Interval)=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
