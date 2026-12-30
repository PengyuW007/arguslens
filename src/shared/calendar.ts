// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export function systemZone() {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

// Accept named zones and aliases supported by the runtime, never raw offsets.
export function validZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 80 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return false
  try {
    new Intl.DateTimeFormat('en', {timeZone:value})
    return true
  } catch { return false }
}

// A filter or trend query compares many instants in the same calendar.
export function calendarIn(zone = systemZone()) {
  const format = new Intl.DateTimeFormat('en', {
    timeZone:zone, calendar:'iso8601', year:'numeric', month:'2-digit', day:'2-digit'
  })
  return (time:number, offset = 0) => {
    const parts = Object.fromEntries(format.formatToParts(time).map(p => [p.type,p.value]))
    const key = parts.year.padStart(4,'0') + '-' + parts.month + '-' + parts.day
    if (!offset) return key
    const date = new Date(key)
    date.setUTCDate(date.getUTCDate() + offset)
    return date.toISOString().slice(0,10)
  }
}

export function localDay(time:number, offset = 0, zone = systemZone()) {
  return calendarIn(zone)(time,offset)
}

// Resolve a calendar label even where a clock change skips or repeats midnight.
export function calendarStart(date:Date, dayInZone:ReturnType<typeof calendarIn>) {
  const key=date.toISOString().slice(0,10)
  let low=date.getTime()-86400000,high=date.getTime()+86400000
  while(high-low>1){
    const middle=Math.floor((low+high)/2)
    if(dayInZone(middle)<key)low=middle
    else high=middle
  }
  return high
}

export type Dates={from:string,to:string}

export function shiftDay(day:string,offset:number){
  return new Date(Date.parse(day)+offset*86400000).toISOString().slice(0,10)
}

export function dayCount({from,to}:Dates){
  return (Date.parse(to)-Date.parse(from))/86400000+1
}

// End at the next local midnight, exclusive. DST days need not last 24 hours.
export function historyWindow(from:unknown,to:unknown,zone:string,now=Date.now()){
  function valid(day:unknown):day is string{
    return typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&shiftDay(day,0)===day
  }
  if(!valid(from)||!valid(to))return
  const days=dayCount({from,to})
  const calendar=calendarIn(zone)
  if(days<1||days>366||from<'1970-01-01'||to>calendar(now))return
  const start=calendarStart(new Date(from),calendar)
  const through=Math.min(now,calendarStart(new Date(shiftDay(to,1)),calendar)-1)
  if(start>through)return
  return {start,through,days,day:to,zone}
}

// The ISO date already belongs to the viewer's calendar. Monday is row zero.
export function weekdayIndex(day:string){
  return (new Date(day).getUTCDay()+6)%7
}

export function hourSlot(zone:string){
  const calendar=calendarIn(zone)
  const hour=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',hourCycle:'h23'})
  return (at:number)=>weekdayIndex(calendar(at))*24+Number(hour.format(at))
}
