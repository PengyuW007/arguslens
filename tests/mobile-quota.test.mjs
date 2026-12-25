import test from 'node:test'
import assert from 'node:assert/strict'
import {hour, ordered, readDemo, status} from '../src/mobile/quota/mock.ts'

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
