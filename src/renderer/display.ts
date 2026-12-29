// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {calendarIn} from '../shared/calendar.ts'
import type {ViewerClock} from '../shared/useSystemTime'
import {displayValue,formatters,translate,type Language,type Message} from '../shared/i18n.ts'

export function display(lang:Language,clock:ViewerClock){
 const locale=lang==='zh'?'zh-CN':'en-US'
 const timeZone=clock.zone
 const calendar=calendarIn(timeZone)
 const format=(options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{timeZone,...options}).format
 const minutes=format({timeStyle:'short'})
 const taskDate=format({year:'numeric',month:'2-digit',day:'2-digit'})
 const monthDay=format({month:'2-digit',day:'2-digit'})
 const seconds=format({timeStyle:'medium',hourCycle:'h23'})
 const shortDate=format({month:'short',day:'numeric'})
 const stamp=format({dateStyle:'medium',timeStyle:'short'})
 const bounds=new Intl.DateTimeFormat(locale,{timeZone,dateStyle:'medium',timeStyle:'medium'})
 const exact=new Intl.DateTimeFormat(locale,{timeZone,year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'shortOffset'})
 const values=formatters(lang,timeZone)
 // Keep the numeric offset of the event so repeated fall-back times remain distinguishable.
 const valid=(at:number)=>Number.isFinite(at)&&!!at&&Math.abs(at)<=8.64e15
 const fullTime=(at:number)=>valid(at)?exact.format(at)+' · '+timeZone:'—'
 function taskTime(at:number){
   if(!valid(at))return '—'
   const day=calendar(at)
   if(day===clock.day)return seconds(at)
   const date=day.slice(0,4)===clock.day.slice(0,4)?monthDay:taskDate
   return date(at)+' '+seconds(at)
 }
 const turnTime=(at:number)=>valid(at)?taskDate(at)+' '+seconds(at):'—'
 const utcOffset=(name?:string)=>name?.replace(/^GMT(?:\+0$)?/,'UTC')
 const offsetAt=(at:number)=>valid(at)?utcOffset(exact.formatToParts(at).find(p=>p.type==='timeZoneName')?.value):undefined
 function periodTime(from:number,to:number){
   if(!valid(from)||!valid(to))return '—'
   const span=offsetAt(from)===offsetAt(to)?bounds.formatRange(from,to):exact.format(from)+' – '+exact.format(to)
   return span+' · '+timeZone
 }
 function eventTime(at:number){
   if(!valid(at))return '—'
   const day=calendar(at)
   if(day===clock.day)return minutes(at)
   return day.slice(0,4)===clock.day.slice(0,4)?shortDate(at)+' '+minutes(at):stamp(at)
 }
 return {
   lang,clock,calendar,stamp,shortDate,eventTime,taskTime,turnTime,offsetAt,fullTime,periodTime,currentOffset:utcOffset(clock.offset),
   providerConnections:lang==='zh'?'AI '+translate(lang,'usageProvider')+translate(lang,'connect'):'AI provider connections',
   t:(key:Message)=>translate(lang,key),
   value:(code?:string)=>displayValue(lang,code),
   ...values
 }
}

export type Display=ReturnType<typeof display>
