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
