// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {ResetDetail} from './resets.ts'

export const hour = 3600000
export type WindowReading = {
  unknownReset?: boolean
  balance?: {currency:string, spent?:number}
  stale?: boolean
  windowId?: string
  period?: string
  hours?: number
  forecast?: {estimate: number, by?: boolean, source: string, at: number}
  detail?: ResetDetail
  at?: number
  label: string
  remaining: number
  reset: number
  amount?: string
  earlyHours?: number
}
export type Account = {
  provider: string
  name: string
  device?: string
  accountId?: string
  poolId?: string
  stale?: boolean
  synced: number
  scope: string
  windows: WindowReading[]
}

export function readDemo(now: number, scenario = ''): Account[] {
  if (scenario === 'empty') return []
  if (scenario === 'error') throw new Error('Demo unavailable')
  const mac = 'MacBook Pro'
  const pc = 'Windows PC'
  return [
    {
      provider: 'OpenAI', name: scenario === 'long' ? 'PersonalWorkspace'.repeat(8) : 'Personal',
      device: mac, synced: now - 20000, scope: 'Shared · GPT-5 / GPT-5 Codex',
      windows: [
        {label: '5 hours', remaining: 8, reset: now + 2 * hour},
        {label: 'Weekly', remaining: 64, reset: now + 76 * hour}
      ]
    },
    {
      provider: 'Anthropic', name: 'Max', device: pc, synced: now - 40000,
      scope: 'Shared · Claude Sonnet / Opus',
      windows: [
        {label: 'Weekly', remaining: 46, reset: now + 36 * hour, earlyHours: 12},
        {label: 'Opus only · Weekly', remaining: 72, reset: now + 36 * hour}
      ]
    },
    {
      provider: 'OpenAI', name: 'Team', device: pc, synced: now - 30000,
      scope: 'Dedicated · Code review',
      windows: [{label: 'Weekly', remaining: 35, amount: '70 of 200 reviews', reset: now + 48 * hour}]
    },
    {
      provider: 'OpenRouter', name: 'API budget', device: mac, synced: now - 6 * hour,
      scope: 'Shared · All models',
      windows: [{label: 'Monthly', remaining: 28, amount: '$14 of $50', reset: now + 90 * hour}]
    },
    {
      provider: 'Anthropic', name: 'Pro', device: mac, synced: now - hour,
      scope: 'Dedicated · Claude Sonnet',
      windows: [{label: '5 hours', remaining: 0, reset: now - 50000}]
    }
  ]
}

export function expired(account: Account, reading: WindowReading, now: number) {
  return !!(reading.stale ?? account.stale) || now - (reading.at ?? account.synced) >= hour
}

export function status(account: Account, reading: WindowReading, now: number) {
  if (!reading.balance && reading.reset <= now) return 'Awaiting confirmation'
  if (expired(account, reading, now)) return 'Stale'
  return !reading.balance && reading.remaining <= 10 ? 'Low' : 'Current'
}

export const sorts = ['Soonest reset', 'Lowest % left'] as const

export function ordered(accounts: Account[], now: number, sort: typeof sorts[number] = 'Soonest reset') {
  return accounts.filter(account => account.windows.length).map(account => {
    const rank = (w: WindowReading) => {
      if (w.balance || w.unknownReset || w.reset <= now) return Infinity
      if (sort === 'Soonest reset') return w.detail?.state === 'active' && w.detail.at > now ? w.detail.at : w.reset
      return status(account, w, now) === 'Stale' ? Infinity : w.remaining
    }
    const windows = account.windows.toSorted((a, b) => rank(a) - rank(b))
    return {account: {...account, windows}, rank: rank(windows[0])}
  }).sort((a, b) => a.rank - b.rank).map(item => item.account)
}
