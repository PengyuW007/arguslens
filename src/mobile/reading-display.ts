// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Item} from './intelligence/feed.ts'

// Format already decoded values here. Keep snapshot access and validation in readings.ts.
export function publishedPost(id:string, title:string, source:string, at:number, topic:'model'|'product'|'plan'):Extract<Item,{topic:'model'|'product'|'plan'}> {
  return {id, title, source, provider:source, topic, post:true, changes:[{at, note:'Published'}]}
}

export function windowLabel(currency:boolean, credit:boolean, metric:string, hours?:number, period?:string) {
  if (currency) return credit ? 'Credit balance' : metric === 'keyLimit' ? 'Key limit' : 'Balance'
  return hours ? hours + ' hours' : period?.replaceAll('_',' ') ?? 'Subscription'
}

export function balanceLabel(currency:string, value:number|null, spent?:number) {
  return currency + ' ' + (value ?? spent) + (value == null ? ' spent · limit unavailable' : ' remaining')
}

export function scopeLabel(metric:string, id:string) {
  if (metric !== 'subscription') return 'Account funds'
  return ['go','codex','claude-code','minimax-coding-plan','minimax-cn-coding-plan'].includes(id)
    ? 'Shared plan windows · Model list unavailable' : 'Subscription · Model scope unavailable'
}
