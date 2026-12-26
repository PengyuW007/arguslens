// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {localDay, systemZone} from '../../shared/calendar.ts'

export const categories = {
  input: 'Input', output: 'Output', reasoning: 'Reasoning',
  reads: 'Cache reads', writes: 'Cache writes'
}
export const keys = Object.keys(categories) as (keyof typeof categories)[]
export type Usage = Record<keyof typeof categories, number> & {
  device: string
  deviceLabel?: string
  // Owner-wide call ID or immutable, guaranteed disjoint batch ID.
  recordId?: string
  // UTC day number from the source, when available. Zero denotes the archive.
  day?: number
  daysAgo: number
  // Upper bound for a UTC-only bucket spanning two local dates or the archive.
  oldestDaysAgo?: number
  provider: string
  model: string
  tier: string
  calls: number
}

export function readUsage(): Usage[] {
  const mac = 'MacBook Pro'
  const pc = 'Windows PC'
  // Each bucket includes calls from subsessions.
  return [
    {device: mac, daysAgo: 0, provider: 'OpenAI', model: 'gpt-6.3-astra', tier: 'Low',
      calls: 184, input: 28400, output: 9800, reasoning: 3100, reads: 760200, writes: 0},
    {device: pc, daysAgo: 0, provider: 'Anthropic', model: 'Claude Opus 4.6', tier: 'High',
      calls: 96, input: 52600, output: 19100, reasoning: 7260, reads: 1256000, writes: 46300},
    {device: mac, daysAgo: 0, provider: 'OpenAI', model: 'gpt-6.3-astra', tier: 'High',
      calls: 62, input: 15900, output: 9400, reasoning: 5820, reads: 412000, writes: 0},
    {device: pc, daysAgo: 0, provider: 'OpenAI', model: 'gpt-6.3-astra', tier: 'Low',
      calls: 28, input: 8900, output: 4900, reasoning: 810, reads: 112000, writes: 0},
    {device: pc, daysAgo: 0, provider: 'OpenAI', model: 'gpt-6-luna', tier: 'Medium',
      calls: 49, input: 13600, output: 8100, reasoning: 3200, reads: 210000, writes: 0},
    {device: mac, daysAgo: 2, provider: 'Anthropic', model: 'Claude Opus 4.6', tier: 'High',
      calls: 327, input: 172000, output: 39200, reasoning: 16300, reads: 3920000, writes: 132000},
    {device: pc, daysAgo: 5, provider: 'OpenAI', model: 'gpt-6-luna', tier: 'Medium',
      calls: 325, input: 92800, output: 52900, reasoning: 18900, reads: 1560000, writes: 0},
    {device: mac, daysAgo: 11, provider: 'OpenAI', model: 'gpt-6-luna', tier: 'Medium',
      calls: 581, input: 245000, output: 88900, reasoning: 39200, reads: 2610000, writes: 0},
    {device: pc, daysAgo: 16, provider: 'Anthropic', model: 'Claude Sonnet 4.6', tier: 'Low',
      calls: 872, input: 356000, output: 132000, reasoning: 23100, reads: 5180000, writes: 219000}
  ].map((row, index) => ({...row, recordId: 'sample-' + index}))
}

export type Dates = {start: string, end: string}

// Subtract from the calendar label, never from the instant on a DST day.
export function usageDates(now: number, zone = systemZone()) {
  const anchor = Date.parse(localDay(now, 0, zone))
  return Array.from({length: 30}, (_, offset) =>
    new Date(anchor - offset * 86_400_000).toISOString().slice(0, 10))
}

export function dateError({start, end}: Dates, dates: string[]) {
  if (!start || !end) return 'Enter both dates.'
  if (start > dates[0] || end > dates[0]) return 'Choose dates no later than today.'
  if (!dates.includes(start) || !dates.includes(end)) return 'Choose valid dates within the last 30 days.'
  if (start > end) return 'End date must be on or after the start date.'
  return ''
}

export function summarize(data: Usage[], device: string, range: number | Dates | 'yesterday', now = Date.now(), zone = systemZone()) {
  let newest = 0
  let oldest: number
  if (range === 'yesterday') {
    newest = oldest = 1
  } else if (typeof range === 'number') {
    if (range !== Infinity && (!Number.isInteger(range) || range < 1 || range > 30)) throw new RangeError('Expected 1 to 30 days.')
    oldest = range - 1
  } else {
    const dates = usageDates(now, zone)
    const error = dateError(range, dates)
    if (error) throw new RangeError(error)
    newest = dates.indexOf(range.end)
    oldest = dates.indexOf(range.start)
  }
  const counts = {input: 0, output: 0, reasoning: 0, reads: 0, writes: 0}
  const groups = new Map<string, Pick<Usage, 'provider' | 'model' | 'tier' | 'calls'> & {tokens: number}>()
  let calls = 0
  let tokens = 0
  const unresolved = new Map<string, number | undefined>()
  const excluded = new Set<number | undefined>()
  const selected = data.filter(row => {
    if ((device && row.device !== device) || !Number.isInteger(row.daysAgo)) return false
    const upper = row.oldestDaysAgo ?? row.daysAgo
    if (upper < newest || row.daysAgo > oldest) return false
    if (row.daysAgo < newest || upper > oldest) {
      if (row.recordId) unresolved.set(row.recordId, row.day)
      else excluded.add(row.day)
      return false
    }
    return true
  })
  // A timed copy can resolve a legacy call on either side of the boundary.
  if (unresolved.size) {
    for (const row of data) {
      if ((!device || row.device === device) && row.recordId && row.daysAgo === (row.oldestDaysAgo ?? row.daysAgo)) {
        unresolved.delete(row.recordId)
      }
    }
    for (const day of unresolved.values()) excluded.add(day)
  }
  const combined = new Set(selected.map(row => row.device)).size > 1
  const seen = new Set<string>()
  let incomplete = false
  for (const row of selected) {
    if (row.recordId?.trim()) {
      if (seen.has(row.recordId)) continue
      seen.add(row.recordId)
    } else if (combined) {
      incomplete = true
      continue
    }
    const {provider, model, tier} = row
    const id = JSON.stringify([provider, model, tier])
    const group = groups.get(id) ?? {provider, model, tier, calls: 0, tokens: 0}
    group.calls += row.calls
    calls += row.calls
    for (const key of keys) {
      counts[key] += row[key]
      group.tokens += row[key]
      tokens += row[key]
    }
    groups.set(id, group)
  }
  const denominator = counts.input + counts.reads + counts.writes
  const rate = denominator ? 100 * counts.reads / denominator : null
  const excludedDays = [...excluded].filter((day): day is number => !!day).sort((a,b) => a-b)
  return {incomplete, missingTimes: excluded.size > 0, excludedDays, counts, calls, tokens, rate, rows: Array.from(groups.values())}
}

export function modelPage(rows: ReturnType<typeof summarize>['rows'], sort: 'calls' | 'tokens', descending: boolean, page: number) {
  const size = 10
  const current = Math.max(0, Math.min(page, Math.ceil(rows.length / size) - 1))
  const offset = current * size
  const visible = rows.toSorted((a, b) => (a[sort] - b[sort]) * (descending ? -1 : 1)).slice(offset, offset + size)
  return {visible, current, start: rows.length ? offset + 1 : 0, end: offset + visible.length}
}
