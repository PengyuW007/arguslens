// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {subscriptions} from '../src/mobile/quota/aggregate.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {hour, ordered, readDemo, sorts, status} from '../src/mobile/quota/mock.ts'

const now = Date.UTC(2026, 11, 24)
const accounts = readDemo(now)
test('Mobile quotas keep official resets independent of forecasts', () => {
  const [personal, max] = ordered(accounts.toReversed(), now)
  assert.equal(personal.windows[0].remaining, 8)
  assert.equal(personal.windows[0].reset, now + 2 * hour)
  assert.equal(max.windows[0].remaining, 46)
  assert.equal(max.windows[0].earlyHours, 12)
  assert.equal(max.windows[0].reset, now + 36 * hour)
  assert.equal(ordered(accounts, now + 2 * hour)[0].name, 'Max')
})

test('Mobile windows age and wait for confirmation without refilling', () => {
  const account = accounts[0]
  const window = account.windows[0]
  assert.equal(status(account, window, now), 'Low')
  assert.equal(status(account, window, account.synced + hour), 'Stale')
  assert.equal(status(account, window, window.reset), 'Awaiting confirmation')
  assert.equal(window.remaining, 8)
})

test('Quota pools choose valid readings per window without guessing identity', () => {
  const [first, second] = accounts[0].windows
  const base = {...accounts[0], accountId: 'a', poolId: 'p', synced: now - hour,
    windows: [{...first, windowId: 'short'}, {...second, windowId: 'long'}]}
  const latest = {...base, synced: now, device: 'Other', windows: [{...first, windowId: 'short', remaining: 44}]}
  const invalid = {...latest, windows: [{...first, windowId: 'short', remaining: 101}]}
  const [merged] = subscriptions([invalid, latest, base], now)
  assert.deepEqual(merged.windows.map(w => w.remaining), [44, 64])
  assert.equal(status(merged, merged.windows[1], now), 'Stale')
  for (const field of ['accountId', 'poolId', 'provider']) {
    assert.equal(subscriptions([base, {...base, [field]: 'other'}], now).length, 2)
    const unknown = {...base, [field]: ''}
    assert.equal(subscriptions([unknown, unknown], now).length, 2)
  }
  assert.equal(subscriptions([base, {...latest, windows: [first]}], now)[0].windows.length, 3)
})

test('Both quota orders retain every window and its individual status', () => {
  for (const sort of sorts) {
    const sorted = ordered(accounts, now, sort)
    const states = sorted.flatMap(a => a.windows.map(w => status(a, w, now)))
    assert.deepEqual(states, ['Low', 'Current', 'Current', 'Current', 'Current', 'Stale', 'Awaiting confirmation'])
    assert.equal(ordered(accounts, now + hour, sort).flatMap(a => a.windows).length, 7)
  }
})

test('Sorting by remaining percentage ranks current readings before historical readings and cash balances', () => {
  const balance = {...accounts[0], name: 'Cash', windows: [
    {label: 'Credits', balance: true, amount: '$12', reset: 0, remaining: 0}
  ]}
  const mixed = {...accounts[0], windows: accounts[0].windows.toReversed()}
  const input = [balance, mixed, ...accounts.slice(1)]
  const sorted = ordered(input, now, 'Lowest % left')
  assert.deepEqual(sorted.map(a => a.name), ['Personal', 'Team', 'Max', 'Cash', 'API budget', 'Pro'])
  assert.equal(sorted[0].windows[0].remaining, 8)
  assert.equal(mixed.windows[0].remaining, 64)
  assert.equal(status(balance, balance.windows[0], now), 'Current')
})
