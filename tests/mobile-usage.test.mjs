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

test('Migrated calls count once while ambiguous rollups remain available by device', () => {
  const row = {...readUsage()[0], calls: 1, reads: 6, input: 4}
  const copy = {...row, device: 'Other'}
  const independent = {...copy, recordId: 'independent', reads: 2, input: 8}
  const unknown = {...copy, recordId: undefined}
  const data = [row, copy, independent, unknown]
  const summary = summarize(data, '', 1)
  assert.equal(summary.incomplete, true)
  assert.equal(summary.calls, 2)
  assert.equal(summary.rate, 40)
  assert.equal(summary.rows[0].tokens, summary.tokens)
  assert.equal(summarize(data, 'Other', 1).calls, 3)
  assert.equal(summarize([unknown, {...unknown, device: 'Another'}], '', 1).calls, 0)
})

test('Changing the time range preserves device scope even when today has no calls', () => {
  const [today, older] = readUsage()
  const data = [today, {...older, daysAgo: 6}]
  assert.deepEqual(summarize(data, older.device, 1).rows, [])
  assert.equal(summarize(data, older.device, 7).calls, older.calls)
  assert.equal(summarize(data, '', 7).calls, today.calls + older.calls)
})

test('Custom UTC dates include both endpoints across leap day and exclude older rollups', () => {
  const now = Date.parse('2024-03-01T00:01:00Z')
  const data = [0, 1, 2, 29, 30].map(daysAgo => ({
    ...readUsage()[0], daysAgo, recordId: String(daysAgo), calls: 1
  }))
  const range = (start, end) => summarize(data, '', {start, end}, now)
  assert.equal(range('2024-02-29', '2024-03-01').calls, 2)
  assert.equal(range('2024-02-29', '2024-02-29').calls, 1)
  assert.deepEqual(range('2024-02-01', '2024-03-01'), summarize(data, '', 30))
  assert.deepEqual(range('2024-02-04', '2024-02-06').rows, [])
  for (const [start, end] of [
    ['2024-02-29', '2024-02-28'], ['2024-01-31', '2024-02-01'],
    ['2024-03-01', '2024-03-02'], ['2024-02-30', '2024-03-01'], ['', '2024-03-01']
  ]) assert.throws(() => range(start, end), RangeError)
  assert.throws(() => summarize(data, '', 31), RangeError)
})
