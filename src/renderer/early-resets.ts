// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {resetTimestamp} from './alerts.ts'
import {stories,type Story} from '../shared/announcements.ts'

type Window={period?:string,hours?:number,value:number|null,reset?:unknown}
export type EarlyReset={story:Story,at:number,by:boolean}

// A completion reply can end a wait early, but a late reply cannot renew it.
export function resetSchedule(story:Story){
 const plan=story.plan!
 const timed=plan.reportedComplete?stories(plan.history.slice(0,-1))[0]?.plan:plan
 const due=plan.reportedComplete?Math.min(timed?.at??story.date,story.date):plan.at??story.date
 return {timed,due}
}

export function resetExpired(due:number,now:number,day:(at:number)=>string){
 return due<=now&&day(due)!==day(now)
}

// A shared feed can cover other products even when only one account is connected.
export function matchesProduct(id:string,author:string,text:string){
 if(/\b(?:api|password|settings|billing cycle)\b/i.test(text))return false
 switch(id){
  case 'codex':return /\bcodex\b/i.test(text)||author==='thsottiaux'&&!/\bchatgpt\b/i.test(text)
  case 'go':return (/\bopencode\s+go\b/i.test(text)||/\bGo\b/.test(text))&&!/\bzen\b/i.test(text)
  case 'zai-coding-plan':return /\bz\.ai\b/i.test(text)
  case 'zhipuai-coding-plan':return /\bzhipu(?:ai)?\b|\u667a\u8c31/i.test(text)
  case 'minimax-cn-coding-plan':return /\b(?:cn|china)\b|\u56fd\u5185/i.test(text)
  case 'minimax-coding-plan':return /\bglobal\b/i.test(text)
  default:return false
 }
}

// Use the most recent explicit scope, including Chinese period names. A delay
// such as "in 2 hours" describes the announcement time, not a two-hour window.
export function resetTargets<T extends Pick<Window,'period'|'hours'|'reset'>>(plan:NonNullable<Story['plan']>,rows:T[]):T[]{
 const {history,originalAt}=plan
 const windows=originalAt===undefined?rows:rows.filter(row=>
  Math.floor(resetTimestamp(row.reset)/60000)===Math.floor(originalAt/60000))
 for(const post of [...history].reverse()){
  const text=post.text.replace(/\bin\s+\d+\s*(?:hours?|hrs?)\b|\b\d+\s*(?:hours?|hrs?)\s+(?:early|earlier|later)\b/gi,'')
  // "Some" can modify an unrelated noun in a different clause.
  if(/\bfor some\b|\bsome\b[^,.;!?]*\b(?:users?|accounts?|plans?|customers?|regions?|countries|subscribers?|people|tiers?|limits?|quotas?|windows?|members?|teams?|workspaces?|organizations?|developers?|of|you|us|reset\w*)\b/i.test(text))return []
  if(/\b(?:select|eligible|certain|affected|only (?:pro|plus)|pro only|plus only)\b/i.test(text))return []
  const hours=[...text.matchAll(/\b(\d+)[ -]?(?:hours?|hrs?|h)\b|(\d+)\s*\u5c0f\u65f6/gi)].map(m=>Number(m[1]||m[2]))
  const weekly=/\b(?:weekly|7[ -]days?)\b|\u6bcf\u5468|\u5468\u989d\u5ea6/i.test(text)
  const monthly=/\bmonthly\b|\u6bcf\u6708|\u6708\u989d\u5ea6/i.test(text)
  const daily=/\bdaily\b|\u6bcf\u5929/i.test(text)
  const mcp=/\bmcp\b/i.test(text)
  if(hours.length||weekly||monthly||daily||mcp)return windows.filter(row=>
   row.hours!==undefined&&hours.includes(row.hours)||
   weekly&&(row.period==='weekly'||row.hours===168)||
   monthly&&row.period==='monthly'||daily&&row.hours===24||mcp&&row.period==='mcpQuota')
  if(/\ball (?:codex |opencode go )?(?:usage |rate )?(?:limits|windows|quotas)\b/i.test(text))return windows
 }
 // An unspecified reset only moves the next scheduled window.
 const next=Math.min(...windows.map(row=>resetTimestamp(row.reset)))
 return windows.filter(row=>resetTimestamp(row.reset)===next)
}

export function earlyResets(id:string,rows:Window[],items:Story[],now:number){
 const windows=rows.filter(row=>Number.isFinite(row.value)&&resetTimestamp(row.reset)>now)
 const result=new Map<Window,EarlyReset>()
 const conflicts=new Set<Window>()
 for(const story of items){
  const {plan,feed}=story
  if(!plan?.at||plan.cancelled||plan.at<=now||story.date>now||!feed.author||!feed.ids.includes(id))continue
  if(plan.history.some(post=>post.feed.failed||!post.feed.ids.includes(id)))continue
  if(!matchesProduct(id,feed.author,plan.history.map(post=>post.text).join(' ')))continue
  for(const row of resetTargets(plan,windows)){
   const previous=result.get(row)
   if(previous&&(previous.at!==plan.at||previous.by!==plan.by))conflicts.add(row)
   else if(!previous)result.set(row,{story,at:plan.at,by:plan.by})
  }
 }
 for(const [row,plan] of result){
  if(conflicts.has(row)||plan.at>=resetTimestamp(row.reset))result.delete(row)
 }
 return result
}
