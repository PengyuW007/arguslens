import type {Language,Message} from './i18n'

export const channels=['language','dashboard','sync','save','enable','restore'] as const
export type Channel=typeof channels[number]
export type Action=Exclude<Channel,'language'|'dashboard'>

export type Lens={
 language:(next?:Language)=>Promise<Language|'failed'>
 dashboard:(includeAll:boolean)=>Promise<any>
} & Record<Action,(value?:unknown)=>Promise<Message>>
