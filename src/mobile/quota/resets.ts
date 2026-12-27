// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {resetExpired, resetSchedule, resetTargets} from '../../renderer/early-resets.ts'
import {publicCodexReset, reminderPhase, type Story} from '../../shared/announcements.ts'
import {resetReminder} from '../intelligence/feed.ts'
import {mergeIntelligence, type PublicFeed} from '../intelligence/public.ts'
import {hour, type Account, type WindowReading} from './mock.ts'

export type PublicReset = {story: Story, cachedAt?: number}
type Source = {source: string, published: number, notice?: PublicReset, by: boolean}
export type ResetDetail = Source & (
  | {state: 'active', at: number}
  | {state: 'elapsed' | 'cached', at: number}
  | {state: 'cancelled' | 'reported' | 'unknown'}
)

export function publicResets(now: number, feed?: PublicFeed, offline = false): PublicReset[] {
  return mergeIntelligence({now, items: []}, feed, offline).items.flatMap(item =>
    'reset' in item && item.reset && publicCodexReset(item.reset) ?
      [{story: item.reset, cachedAt: item.cachedAt}] : [])
}

function announcement(notice: PublicReset, now: number, day: (at: number) => string): ResetDetail | undefined {
  const {story, cachedAt} = notice
  const plan = story.plan!
  // Mobile snapshots do not identify a plan tier or a separate review pool.
  const restricted = /\b(?:code reviews?|(?:pro|plus|enterprise|business|free|team) (?:plans?|tiers?|users?|accounts?|only)|(?:for|only) (?:pro|plus|enterprise|business|free|team))\b/i
  if (plan.history.some(post => restricted.test(post.text))) return
  if (resetExpired(resetSchedule(story).due, now, day)) return
  const source = {notice, source: story.feed.author!, published: story.date, by: plan.by}
  if (plan.cancelled || !plan.at) {
    if (plan.history.length < 2) return
    return {...source, state: plan.reportedComplete ? 'reported' : plan.cancelled ? 'cancelled' : 'unknown'}
  }
  return {...source, at: plan.at, state: plan.at <= now ? 'elapsed' : cachedAt ? 'cached' : 'active'}
}

function selectReset(candidates: ResetDetail[], reading: WindowReading, observed: number) {
  // A provider reading of full quota needs no early refill. Never infer a
  // refill from the passage of time, a source report or a nonzero balance.
  const applicable = candidates.filter(detail => {
    if (reading.remaining === 100 && observed >= detail.published) return false
    if (!('at' in detail)) return true
    if (detail.at >= reading.reset) return false
    // Don't carry an old deadline onto a newly observed fixed-length cycle.
    const start = reading.reset - (reading.hours ?? (reading.period === 'weekly' ? 168 : 0)) * hour
    return !(start >= detail.at && start <= observed)
  }).sort((a,b) => b.published - a.published)
  const active = applicable.filter(detail => detail.state === 'active')
  const first = active[0]
  if (!first) return applicable[0]
  if (active.some(d => d.at !== first.at || d.by !== first.by)) return
  return first
}

// Apply only to aggregated display rows. Keep the provider reset, percentage
// and observation time intact for freshness, risk and remaining-quota order.
export function withResets(account: Account, notices: PublicReset[], now: number, day: (at: number) => string): Account {
  // Keep a lapsed row in the scope check so a timer tick alone cannot move
  // its unscoped announcement onto the following window.
  const windows = account.windows.filter(w => !w.balance && !w.unknownReset && w.reset > (w.at ?? account.synced))
  const candidates = new Map(windows.filter(w => w.reset > now).map(w => [w, [] as ResetDetail[]]))
  const revisions = new Set<number>()
  if (account.poolId === 'codex') {
    for (const notice of notices) {
      const plan = notice.story.plan!
      for (const post of plan.history) revisions.add(post.date)
      const detail = announcement(notice, now, day)
      if (!detail) continue
      for (const w of resetTargets(plan, windows)) candidates.get(w)?.push(detail)
    }
  }
  for (const [w, list] of candidates) {
    const f = w.forecast
    if (!f || resetExpired(f.estimate, now, day) || (w.stale ?? account.stale) || now - (w.at ?? account.synced) >= 60000 ||
        f.source === 'thsottiaux' && (account.poolId !== 'codex' || revisions.has(f.at))) continue
    list.push({source: f.source, published: f.at, by: !!f.by, at: f.estimate,
      state: f.estimate > now ? 'active' : 'elapsed'})
  }
  return {...account, windows: account.windows.map(w => {
    const list = candidates.get(w)
    return list?.length ? {...w, detail: selectReset(list, w, w.at ?? account.synced)} : w
  })}
}

// Dismiss individual events together so changes in order, scope or the number
// of matching accounts cannot revive an old reminder. Never store account IDs.
export function resetSummary(accounts: Account[], notices: PublicReset[], now: number, seen: string[]) {
  type Entry = {
    provider: string, key: string, phase?: 'news' | 'due' | 'off', account?: Account
  } & ({at: number, by: boolean} | {updated: number})
  const active: Entry[] = []
  const changes: Entry[] = []
  const cached: Entry[] = []
  for (const notice of notices) {
    const {story, cachedAt} = notice
    const plan = story.plan
    if (!plan?.at || plan.at <= now || plan.cancelled) continue
    const {key, phase} = resetReminder(story, now)
    const account = accounts.find(a => a.windows.some(w => w.detail?.notice === notice))
    const row = {provider: 'Codex', at: plan.at, by: plan.by, key, account}
    if (cachedAt) cached.push(row)
    else active.push({...row, phase})
  }
  for (const account of accounts) {
    const {provider, windows} = account
    for (const {detail} of windows) {
      if (!detail) continue
      // Public announcements are already represented, even without a device.
      if (detail.state === 'active' && !detail.notice && detail.at > now) {
        const phase = reminderPhase(detail.published, detail.at, now)
        const origin = detail.source === 'thsottiaux' ? detail.source : provider
        const key = [origin, detail.published, detail.at, phase].join('/')
        active.push({provider, account, key, phase, at: detail.at, by: detail.by})
      } else if (!('at' in detail) && !detail.notice?.cachedAt) {
        changes.push({provider, account, key: [provider, detail.published, detail.state].join('/'), updated: detail.published})
      }
    }
  }
  const entries = active.length ? active : changes.length ? changes : cached
  const pending = entries.filter(row => !seen.includes(row.key))
  if (!pending.length) return
  // Pick the time and its destination together. An unmatched public post is
  // a fallback when there is no pending forecast with its own card.
  const order = (row: Entry) => 'at' in row ? row.at : row.updated
  const selected = new Map<string, Entry>()
  for (const row of pending) {
    const previous = selected.get(row.provider)
    if (!previous || (row.account && !previous.account) ||
        (!!row.account === !!previous.account && order(row) < order(previous))) {
      selected.set(row.provider, row)
    }
  }
  return {
    providers: [...selected.values()].sort((a,b) => order(a) - order(b)),
    keys: [...new Set(pending.map(row => row.key))],
    phase: pending.some(row => row.phase === 'due') ? 'due' :
      pending.some(row => row.phase === 'news') ? 'news' : undefined,
    changed: entries === changes,
    outdated: entries === cached,
  }
}
