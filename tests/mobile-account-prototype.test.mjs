// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile, readdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {directory, desktopOnly, monitors as allMonitors} from '../src/shared/connections.ts'
import {connectedCount, initialScreen, providerGroups, searchProviders, transition} from '../src/mobile/account-prototype/flow.ts'
import {brandFiles} from '../src/mobile/account-prototype/brands.ts'
import {labels} from '../src/mobile/account-prototype/labels.ts'

const monitors=allMonitors.filter(m=>!desktopOnly(m.id))

test('The unselected directory follows desktop names, order and availability', () => {
  const state = initialScreen()
  assert.deepEqual(state, {step:'choose', connections:new Map()})
  const desktop = directory({configuration:[], history:[], plugin:[], warnings:[]},{},[],monitors)
    .sort((a,b) => Number(!!b.monitor) - Number(!!a.monitor) || a.name.localeCompare(b.name))
  assert.deepEqual(searchProviders('', state.connections), desktop)
  for (const entry of desktop.filter(e => !e.monitor)) {
    assert.equal(transition(state, entry.provider, 0), state)
  }
})

test('Search handles shared IDs, regions, punctuation and Chinese provider names', () => {
  const ids = query => searchProviders(query, new Map()).map(e => e.monitor?.id ?? e.provider)
  assert.deepEqual(ids(' OPENai '), ['codex', 'openai-api'])
  assert.deepEqual(ids('open router'), ['openrouter'])
  assert.deepEqual(ids('moonshotai'), ['moonshotai-cn', 'moonshotai'])
  assert.deepEqual(ids('ZAI'), ['zai-coding-plan', 'zai'])
  assert.deepEqual(ids('unlisted'), [])
  // Cover the four localized provider aliases.
  assert.deepEqual(ids('\u6708\u4e4b\u6697\u9762'), ids('Kimi'))
  assert.deepEqual(ids('\u8c37\u6b4c'), ['gemini'])
  assert.deepEqual(ids('\u6df1\u5ea6\u6c42\u7d22'), ['deepseek', 'harness'])
  assert.deepEqual(ids('\u667a\u8c31'), ['zhipuai-coding-plan', 'zhipuai'])
})

const groups = providerGroups('', new Map())
const cards = groups.flatMap(g => g.items)
const cardFor = id => cards.find(card => card.options.some(option => option.id === id))
const go = (state, ...actions) => actions.reduce((s, a) => transition(s, a, 50), state)
const open = (state, id) => {
  const card = cardFor(id)
  const next = go(state, 'provider:' + card.id)
  return next.step === 'options' ? go(next, id) : next
}

test('One card per provider paginates supported brands and retains every desktop entry', () => {
  assert.deepEqual(groups.map(g => [g.supported, g.items.length]), [[true,12],[true,1],[false,3]])
  const all = searchProviders('', new Map())
  const members = cards.flatMap(c => c.options.filter(o => o.id !== 'openrouter-key').map(o => o.entry))
  assert.equal(members.length, all.length)
  assert.deepEqual(new Set(members), new Set(all))
  assert.equal(new Set(cards.map(c => brandFiles.get(c.id))).size, cards.length)
  assert.equal(cardFor('codex'), cardFor('openai-api'))
  assert.equal(cardFor('claude-code'), cardFor('anthropic'))
  assert.equal(cardFor('zai'), cardFor('zhipuai-coding-plan'))
  assert.equal(cardFor('qwen-cn'),cardFor('qwen-sg'))
  assert.equal(cardFor('minimax').options.length, 4)
  for (const entry of all) {
    const matches = providerGroups(entry.name, new Map()).flatMap(group => group.items)
    assert.ok(matches.includes(cardFor(entry.monitor?.id ?? entry.provider)))
  }
  assert.deepEqual(providerGroups('unlisted', new Map()), [])
  assert.deepEqual(providerGroups('Codex', new Map())[0].items, [cardFor('openai-api')])
})

test('Invalid choices and informational rows never start a review', () => {
  const start = initialScreen()
  for (const action of ['provider:xai','provider:unknown','codex']) assert.equal(go(start, action), start)
  const options = go(start, 'provider:zai-coding-plan')
  for (const action of ['zai','zhipuai','codex','succeed']) assert.equal(go(options, action), options)
  assert.deepEqual(go(options, 'back'), start)
})

for (const monitor of monitors) {
  test(monitor.name + ' requires review, handles failure and drops the sample on disconnect', () => {
    const choose = initialScreen()
    const card = cardFor(monitor.id)
    const parent = card.options.length > 1 ? go(choose, 'provider:' + card.id) : choose
    const review = open(choose, monitor.id)
    assert.deepEqual(review, {step:'review', card, option:monitor.id, monitor, connections:new Map()})
    assert.deepEqual(go(review, 'back'), parent)
    const failed = go(review, 'fail')
    assert.deepEqual(failed, {...review, step:'failed'})
    assert.deepEqual(go(failed, 'back'), parent)
    assert.deepEqual(go(failed, 'retry'), review)
    for (const state of [choose, failed]) assert.equal(go(state, 'succeed'), state)
    const connected = transition(review, 'succeed', 1234)
    assert.deepEqual(connected, {...review, step:'connected',
      connections:new Map([[monitor.id, {at:1234, option:monitor.id}]])})
    assert.equal(go(connected, 'succeed'), connected)
    const removed = go(connected, 'disconnect')
    assert.deepEqual(removed, {step:'choose', removed:monitor, connections:new Map()})
    assert.deepEqual(open(removed, monitor.id), review)
  })
}

test('Connected plans share one card and disconnect independently', () => {
  const state = go(initialScreen(), 'provider:openai-api','openai-api','succeed','back','codex','succeed','back','back')
  assert.equal(state.connections.size, 2)
  assert.equal(providerGroups('', state.connections)[0].items[0], cardFor('codex'))
  assert.equal(connectedCount(cardFor('codex'), state.connections), 2)
  const left = go(open(state, 'codex'), 'disconnect')
  assert.equal(connectedCount(cardFor('codex'), left.connections), 1)
  assert.equal(open(left, 'openai-api').step, 'connected')
  assert.equal(open(left, 'codex').step, 'review')
})

test('Both OpenRouter methods share one monitor and require a disconnect to switch', () => {
  const current = go(open(initialScreen(), 'openrouter-key'), 'succeed', 'back')
  assert.equal(current.connections.size, 1)
  assert.equal(go(current, 'openrouter'), current)
  const cleared = go(current, 'openrouter-key','disconnect')
  assert.equal(open(cleared, 'openrouter').step, 'review')
})

test('Every prototype label has an English and a Chinese version', () => {
  function compare(en, zh) {
    assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
    for (const key in en) {
      if (typeof en[key] === 'object') compare(en[key], zh[key])
      else {
        assert.match(en[key], /[a-z]/i)
        assert.match(zh[key], /\p{Script=Han}/u)
      }
    }
  }
  compare(labels.en, labels.zh)
})

const source = 'src/mobile/account-prototype/'

test('Each desktop entry has a documented local icon with no external dependencies', async () => {
  const entries = searchProviders('', new Map())
  assert.deepEqual([...brandFiles.keys()].sort(), entries.map(e => e.monitor?.id ?? e.provider).sort())
  const icons = new Set(brandFiles.values())
  assert.deepEqual(new Set(await readdir(source + 'brands')), icons)
  const sources = await readFile(source + 'ASSETS.md', 'utf8')
  for (const icon of icons) {
    assert.match(icon, /^[a-z]+\.(png|ico|svg)$/)
    assert.ok(sources.includes('[' + icon + '](https://'), icon)
    if (icon.endsWith('.svg')) {
      const svg = await readFile(source + 'brands/' + icon, 'utf8')
      assert.doesNotMatch(svg, /<(?:script|foreignObject|image)\b|\bon\w+=|href=|@import|url\((?!#)/i)
    }
  }
})

async function bundle(entry) {
  return build({entryPoints:[entry], bundle:true, write:false, metafile:true,
    outfile:'preview.js', jsx:'automatic', packages:'external'})
}

test('The prototype has no credential, network, storage or production service inputs', async () => {
  const html = await readFile(source + 'index.html', 'utf8')
  assert.match(html, /default-src 'none'/)
  assert.match(html, /connect-src 'none'/)
  assert.match(html, /form-action 'none'/)
  assert.doesNotMatch(html, /<(?:input|textarea|form|a|iframe)\b|contenteditable/i)
  const {metafile, outputFiles} = await bundle(source + 'index.ts')
  for (const file of Object.keys(metafile.inputs)) {
    assert.ok(file.startsWith(source) || ['src/shared/calendar.ts','src/shared/count.ts','src/shared/connections.ts'].includes(file), file)
  }
  for (const output of Object.values(metafile.outputs)) assert.deepEqual(output.imports, [])
  const js = outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(js, /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker|localStorage|sessionStorage|indexedDB|cookie|clipboard|location|postMessage|innerHTML|contentEditable)\b/)
  assert.match(js, /input\.type = "search"/)
  assert.doesNotMatch(js, /\b(keyChange|savedKeys|apiKey)\b/)
  assert.doesNotMatch(js, /["'](password|textarea|form|iframe|a)["']|https:\/\//)
})

test('Mobile and desktop entry points exclude the account prototype', async () => {
  for (const entry of ['src/mobile/index.tsx', 'src/renderer/index.tsx', 'src/main/main.ts', 'src/preload/preload.ts']) {
    const {metafile} = await bundle(entry)
    assert.ok(!Object.keys(metafile.inputs).some(path => path.startsWith(source)), entry)
  }
})
