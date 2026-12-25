import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readUsage, summarize} from '../src/mobile/usage/data.ts'

test('Mobile usage combines matching tiers across devices and reconciles both totals', () => {
  const data = readUsage()
  const today = summarize(data, '', 1)
  assert.equal(today.calls, 419)
  assert.equal(today.rows.length, 4)
  assert.equal(today.rows.find(row => row.tier === 'Low').calls, 212)
  assert.equal(summarize(data, 'MacBook Pro', 1).calls, 246)
  assert.equal(summarize(data, 'Windows PC', 7).calls, 498)
  for (const days of [1, 7, 30]) {
    const summary = summarize(data, '', days)
    for (const key of ['calls', 'tokens']) {
      assert.equal(summary.rows.reduce((sum, row) => sum + row[key], 0), summary[key])
    }
    assert.equal(Object.values(summary.counts).reduce((a, b) => a + b), summary.tokens)
  }
})

test('Cache hit rate includes writes and stays unavailable without input', () => {
  const sample = {...readUsage()[0], input: 1, reads: 6, writes: 3}
  assert.equal(summarize([sample], '', 1).rate, 60)
  assert.equal(summarize([{...sample, input: 0, reads: 0, writes: 0}], '', 1).rate, null)
  assert.deepEqual(summarize([], '', 7).rows, [])
})
