// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {monitors} from './connections.ts'

export const intervals=['daily','weekly','monthly'] as const
export type Interval=typeof intervals[number]

// A provider can identify a plan without identifying the credential that made a call.
export const sources=new Map<string,{name:string,plan:boolean}>()
for(const m of monitors){
  const shared=sources.has(m.provider)
  sources.set(m.provider,{name:shared?m.provider:m.name,plan:!shared&&m.auth!=='client'&&m.metric==='subscription'})
}

export type Estimate={source:'recorded'|'catalogPrice',usd:number} |
  {source:'subscription'|'unpriced',usd:null}
export type Call=Estimate & {model:string,at:number,tokens:number}
export type Totals={calls:number,tokens:number,usd:number,recorded:number,catalogPrice:number,subscription:number,unpriced:number}
export type ModelUsage=Totals & {model:string}
export type ProviderUsage=Totals & {provider:string,models:ModelUsage[],recent:Call[]}
export type HistoryStatus={error?:'dbError'|'historyFailed'|'historySchema'|'invalidHistory',historyErrors?:string[]}
export type Trend=HistoryStatus&{interval:Interval,at:number,buckets:{start:number,groups:ProviderUsage[]}[]}

export function totals():Totals{
  return {calls:0,tokens:0,usd:0,recorded:0,catalogPrice:0,subscription:0,unpriced:0}
}

export function combine(groups:Totals[]){
  const sum=totals()
  for(const field of Object.keys(sum) as (keyof Totals)[]){
    for(const group of groups)sum[field]+=group[field]
  }
  return sum
}

export const ranges=[7,30,90] as const
export type RangeDays=typeof ranges[number]
export type Measurement=Totals & {elapsed:number,timed:number,inputVolume:number,cacheRead:number}
export type Activity=Measurement & {day:string,provider:string,project:string,model:string}
export type Analysis=HistoryStatus&{interval:number,at:number,days:string[],rows:Activity[],hourly?: (Measurement & {provider:string,hour:number})[],activity:{day:string,provider:string,hours:number[]}[]}

export function measure(rows:Measurement[]):Measurement{
  const sum={...combine(rows),elapsed:0,timed:0,inputVolume:0,cacheRead:0}
  for(const row of rows){
    sum.inputVolume+=row.inputVolume
    sum.cacheRead+=row.cacheRead
    sum.elapsed+=row.elapsed
    sum.timed+=row.timed
  }
  return sum
}
