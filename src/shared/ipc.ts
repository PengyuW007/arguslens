import type {Discovery} from './connections'
import type {Language,Message} from './i18n'

export const channels=['language','dashboard','discover','sync','save','enable','restore'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'language'|'dashboard'|'discover'>

export type Lens={
 language:(next?:Language)=>Promise<Language|'failed'>
 discover:()=>Promise<Discovery|'failed'>
 dashboard:(includeAll:boolean)=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
