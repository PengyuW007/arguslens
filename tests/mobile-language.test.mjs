// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {dateError, readUsage, usageDates} from '../src/mobile/usage/data.ts'
import {chinese} from '../src/mobile/translations.ts'

test('Mobile translations preserve substitution fields', () => {
  const fields = text => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [key, label] of Object.entries(chinese)) {
    assert.match(label, /\p{Script=Han}/u, key)
    assert.deepEqual(fields(label), fields(key), key)
  }
})

// Render the same components as the preview with isolated browser settings.
const bundle = buildSync({
  stdin: {resolveDir: process.cwd(), loader:'tsx', contents: `
    import {renderToStaticMarkup} from 'react-dom/server'
    import {LanguageProvider, LanguageSwitch, initialLanguage} from './src/mobile/language'
    import {TimePicker} from './src/mobile/TimePicker'
    import Usage from './src/mobile/usage'
    import Intelligence from './src/mobile/intelligence'
    import {FilterBar} from './src/mobile/intelligence/FilterPanel'
    import {initialFilters} from './src/mobile/intelligence/filters'
    export function range(start, end) {
      const value = {start, end}
      return renderToStaticMarkup(<LanguageProvider>
        <TimePicker value={value} applied={value} initialDates={value} max="2026-12-31"
          presets={[]} validate={()=>''} onChange={()=>{}}/>
      </LanguageProvider>).split('</button>')[0]
    }
    export function shortcuts(types) {
      return renderToStaticMarkup(<LanguageProvider>
        <FilterBar now={0} filters={{...initialFilters(0), types}} apply={()=>{}}/>
      </LanguageProvider>)
    }
    import Quotas from './src/mobile/quota'
    import {readDemo} from './src/mobile/quota/mock'
    import {readUsage} from './src/mobile/usage/data'
    import {readIntelligence} from './src/mobile/intelligence/mock'
    export {initialLanguage}
    export {compactCount} from "./src/renderer/pages/UsageNumber"
    export function quotas(accounts,now) {
      return renderToStaticMarkup(<LanguageProvider><Quotas accounts={accounts} now={now}/></LanguageProvider>)
    }
    export function render(read, snapshot, now, reviewAmount) {
      let accounts=null, data=null
      try { accounts=readDemo(Date.now(),new URLSearchParams(location.search).get('demo')) } catch {}
      if (reviewAmount) accounts[2].windows[0].amount = reviewAmount
      try { data=(read??readUsage)() } catch {}
      return renderToStaticMarkup(<LanguageProvider>
        <LanguageSwitch/><Quotas accounts={accounts} now={Date.now()}/><Usage data={data} now={now}/><Intelligence snapshot={snapshot??readIntelligence()}/>
      </LanguageProvider>)
    }
  `},
  loader:{'.css':'empty'}, jsx:'automatic', platform:'node', packages:'external',
  format:'cjs', bundle:true, write:false
}).outputFiles[0].text

function preview(language, saved, search = '', zone) {
  const module = {}
  const storage = {getItem: key => key === 'arguslens.timeZone' ? zone : saved}
  if (saved === false) storage.getItem = () => { throw Error('Blocked') }
  new Function('module', 'require', 'navigator', 'localStorage', 'location', bundle)(
    module, createRequire(import.meta.url), {language}, storage, {search})
  return module.exports
}

test('Mobile language honors valid preferences and falls back safely', () => {
  assert.equal(preview('zh-TW', false).initialLanguage(), 'zh')
  assert.equal(preview('fr-FR', 'invalid').initialLanguage(), 'en')
  assert.equal(preview('zh-CN', 'en').initialLanguage(), 'en')
  assert.equal(preview('en-US', 'zh').initialLanguage(), 'zh')
})

test('Mobile breakdown keeps sort icons out of localized button names', () => {
  for (const language of ['en', 'zh']) {
    const html = preview(language).render()
    const header = html.match(/<article class="au-models">.*?<thead>(.*?)<\/thead>/s)[1]
    assert.match(header, /aria-sort="descending"/)
    const labels = [...header.matchAll(/<button[^>]*>([^<]+)<svg aria-hidden="true".*?<\/svg><\/button>/gs)]
    assert.deepEqual(labels.map(match => match[1]), ['Calls', 'Total tokens'].map(key => language === 'zh' ? chinese[key] : key))
  }
})

test('Mobile usage localizes synced reasoning tiers without changing source values', () => {
  const tiers = ['xhigh', 'extra-high', 'High', 'medium', 'low', 'custom']
  const rows = tiers.map((tier, i) => ({...readUsage()[0], tier, recordId: String(i), calls: tiers.length - i}))
  function labels(language) {
    const html = preview(language).render(() => rows)
    return [...html.matchAll(/<span class="au-tier"[^>]*>([^<]+)<\/span>/g)].map(match => match[1])
  }
  assert.deepEqual(labels('zh'), [
    chinese['Extra high reasoning'], chinese['Extra high reasoning'], chinese['High reasoning'],
    chinese['Medium reasoning'], chinese['Low reasoning'], 'custom'
  ])
  assert.deepEqual(labels('en'), tiers)
})

test('Mobile views localize controls and preserve provider and source text', () => {
  const html = preview('zh-CN').render()
  for (const key of ['Last successful reading', 'Task usage', 'Quick categories', 'Source & history', 'Quota and policy', 'Reset forecasts']) {
    assert.ok(html.includes(chinese[key]), key)
  }
  for (const value of ['OpenAI', 'MacBook Pro', 'gpt-6.3-astra', 'Atlas Mini launches']) {
    assert.ok(html.includes(value), value)
  }
  assert.match(preview('de').render(), /Task usage/)
})

test('Mobile intelligence marks a single shortcut or exposes a combination as removable chips', () => {
  for (const language of ['en', 'zh']) {
    const {shortcuts} = preview(language)
    const label = key => language === 'zh' ? chinese[key] : key
    for (const types of [[], ['model'], ['product']]) {
      const html = shortcuts(types)
      assert.equal(html.match(/aria-current="true"/g)?.length, 1)
      assert.ok(!html.includes('intel-chips'))
    }
    const combined = shortcuts(['product', 'model'])
    assert.ok(!combined.includes('aria-current'))
    for (const type of ['Product updates', 'New models']) {
      const action = label('Remove {label}').replace('{label}', label(type))
      assert.ok(combined.includes('aria-label="' + action + '"'))
    }
  }
})

test('Mobile error and empty states follow the current language', () => {
  const empty = preview('zh', null, '?demo=empty').render(() => [], {now:1, items:[]})
  const error = preview('zh', null, '?demo=error').render(() => { throw Error() }, {now:1, items:[], error:'Original'})
  for (const key of ['No desktop quota readings available.', 'No calls in this time range.', 'Latest updates']) {
    assert.ok(empty.includes(chinese[key]), key)
  }
  for (const key of ['Could not load quotas.', 'Couldn’t load usage.', 'Could not load updates.']) {
    assert.ok(error.includes(chinese[key]), key)
  }
  assert.match(error, /Original/)
})

test('Custom calendar labels retain both years, localized endpoints and the selected zone', () => {
  for (const language of ['en', 'zh']) {
    const {range} = preview(language, undefined, '', 'America/New_York')
    const cross = range('2025-12-31', '2026-12-31')
    assert.match(cross, /aria-label="[^"]*2025[^"]*2026[^"]*America\/New_York"/)
    assert.doesNotMatch(cross, /time-inline/)
    const markers = language === 'zh' ? [chinese.From, chinese.To] : ['From', 'To']
    assert.deepEqual([...cross.matchAll(/<small>(.*?)<\/small>/g)].map(m=>m[1]), markers)
    assert.deepEqual([...cross.matchAll(/<time [^>]*>(.*?)<\/time>/g)].map(m=>m[1]), ['2025/12/31','2026/12/31'])
    assert.match(range('2026-01-01','2026-01-01'), /<span>1\/1<\/span>/)
    assert.match(range('2024-02-29','2024-02-29'), /<span>2024\/02\/29<\/span>/)
    assert.match(range('2026-10-20','2026-12-31'), /time-inline">10\/20–12\/31</)
  }
})

test('Usage calendar bounds follow the selected zone independently of language', () => {
  const now = Date.UTC(2024, 2, 1, 0, 1)
  for (const language of ['en', 'zh']) {
    const html = preview(language,undefined,'','UTC').render(undefined, undefined, now)
    const west = preview(language,undefined,'','America/New_York').render(undefined, undefined, now)
    assert.equal(west.match(/min="2024-01-31" max="2024-02-29"/g)?.length, 2)
    assert.doesNotMatch(west, /au-dates|<time dateTime=/)
    assert.equal(west.match(/<bdi>America\/New_York<\/bdi>/g)?.length, 2)
    assert.equal(html.split('<dialog')[0].includes('time-ranges'), false)
    const dialogs = [...html.matchAll(/<dialog class="time-dialog"[^>]*>(.*?)<\/dialog>/g)]
    assert.equal(dialogs.length, 2)
    for (const [, picker] of dialogs) {
      assert.doesNotMatch(picker, /al-language|auth-languages|time-actions/)
      assert.equal(picker.match(/<button/g).length, picker.match(/aria-pressed=/g).length + 1)
      const close = language === 'zh' ? chinese.Close : 'Close'
      assert.ok(picker.includes('type="button" aria-label="' + close + '"><svg aria-hidden="true"'))
    }
    const grids = [...html.matchAll(/class="time-ranges"[^>]*>(.*?)<\/div>/g)]
    assert.deepEqual(grids.map(grid => grid[1].match(/<button/g).length), [8, 5])
    const filters = html.split('class="intel-dialog"')[1].split('</dialog>')[0]
    assert.equal(filters.match(/<fieldset/g).length, 2)
    assert.doesNotMatch(filters, /time-ranges|type="date"/)
    for (const key of ['Time range', 'Today', 'Yesterday', 'Custom range', 'Start date', 'End date', 'Close']) {
      assert.ok(html.includes(language === 'zh' ? chinese[key] : key), key)
    }
    const day = new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {dateStyle:'medium', timeZone:'UTC'})
    assert.ok(html.includes(day.format(now)))
    assert.equal(html.match(/min="2024-02-01" max="2024-03-01"/g)?.length, 2)
  }
  const dates = usageDates(now, 'UTC')
  for (const start of ['', '2024-03-02', '2024-01-31', '2024-03-01']) {
    const error = dateError({start, end:'2024-02-29'}, dates)
    assert.ok(chinese[error], error)
  }
})

test('Mobile counts match desktop across categories, model rows and suffix boundaries', () => {
  const {compactCount} = preview('en')
  for (const [amount, expected] of [
    [0,'0'], [999,'999'], [1000,'1K'], [128000,'128K'], [26970827,'26.97M'],
    [999994,'999.99K'], [999995,'1M'], [999995000,'1B'], [999995000000,'1T'],
    ['10000004999999999','10,000T'], ['10000005000000000','10,000.01T']
  ]) assert.equal(compactCount(amount), expected)

  const row = {device:'PC', daysAgo:0, provider:'Provider', model:'Model 123456', tier:'Low',
    calls:128000, input:26000000, output:900000, reasoning:60000, reads:10000, writes:827}
  for (const language of ['en','zh']) {
    const html = preview(language).render(() => [row])
    for (const amount of [row.calls, 26970827]) {
      assert.equal(html.split('>' + compactCount(amount) + '<').length - 1, 3)
    }
    for (const value of ['26M','900K','60K','10K','827']) assert.ok(html.includes('>' + value + '<'))
    assert.match(html, /Model 123456/)
    assert.match(html, /aria-label="26,970,827"/)
  }
})

test('Mobile model pagination groups exact positions and totals without changing model IDs', () => {
  const rows = Array.from({length:1001},(_,i)=>({device:'PC',daysAgo:0,provider:'Provider',model:'Model '+(1000+i),tier:'Low',
    calls:1,input:1,output:0,reasoning:0,reads:0,writes:0}))
  for (const language of ['en','zh']) {
    const html = preview(language).render(()=>rows)
    assert.match(html,/Model 1000/)
    assert.match(html,/1–10[^<]*1,001/)
  }
})

test('Mobile review counts and caps preserve integer text precision and leave money alone', () => {
  for (const language of ['en','zh']) {
    const html = preview(language).render(undefined, undefined, undefined, '128000 of 10000004999999999 reviews')
    assert.match(html.replace(/<[^>]*>/g,''), /128K (?:of|\/) 10,000T/)
    assert.match(html, /aria-label="128,000"/)
    assert.match(html, /aria-label="10,000,004,999,999,999"/)
    assert.ok(html.includes(language === 'en' ? '$14 of $50' : chinese['$14 of $50']))
  }
})

test('Mobile wallets keep sub-cent debt, large limits and spend without a cap distinct', () => {
  const now = Date.now()
  const account = {provider:'Demo',name:'Wallet',scope:'Account funds',synced:now,
    windows:[{label:'Balance',balance:{currency:'USD'},remaining:-0.0001},
      {label:'Key limit',balance:{currency:'CNY'},remaining:999995},
      {label:'Key limit',balance:{currency:'USD',spent:117.7122044},remaining:null}]}
  for (const language of ['en','zh']) {
    const html = preview(language).quotas([account],now)
    assert.equal(html.match(/class="number-detail number-toggle"/g)?.length,3)
    const readings = html.replace(/<span class="number-unit">(.*?)<\/span>/g,'$1')
    assert.ok(readings.includes('aria-label="USD −(&lt;0.01)" aria-expanded="false">USD −(&lt;0.01)'))
    assert.match(readings,/aria-label="CNY 999,995\.00" aria-expanded="false">CNY 1M/)
    assert.match(readings,/aria-label="USD 117\.71" aria-expanded="false">USD 117\.71</)
    assert.doesNotMatch(html,/<meter|null|NaN|undefined/)
  }
})

test('Mobile quota summaries align the first sorted reading with its own status and keep additional windows inside the account', () => {
  const now = Date.now()
  const plan = {provider:'OpenCode Go', name:'Sample', device:'Mac', scope:'Shared', synced:now,
    windows:[{label:'Monthly',remaining:60,reset:now+900000}, {label:'Weekly',remaining:40,reset:now+300000}]}
  const wallet = {provider:'DeepSeek API', name:'Wallet', scope:'Account funds', synced:now,
    windows:[{label:'Balance',balance:{currency:'USD'},remaining:12}]}
  for (const language of ['en','zh']) {
    const label = key => language === 'zh' ? chinese[key] : key
    const html = preview(language).quotas([wallet,plan],now)
    const [subscription,balance] = html.match(/<article .*?<\/article>/gs)
    const [summary,details] = subscription.split('class="aq-details"')
    assert.ok(html.includes(label('Quota reading')))
    assert.ok(summary.includes(label('Weekly')) && !summary.includes(label('Monthly')))
    assert.ok(details.includes(label('Monthly')) && !details.includes(label('Weekly')))
    assert.match(summary,/40%.*aq-status.*<time>/)
    assert.match(details,/60%.*aq-status.*<time>/)
    assert.match(balance,/USD.*12.00.*aq-status.*aq-updated/)
    assert.doesNotMatch(balance,/<meter|aq-deadline/)
  }
})

test('Quota history groups by page, account or window and preserves reset risk', () => {
  const now = Date.now()
  const {quotas} = preview('en')
  const accounts = Array.from({length:4}, (_,i) => ({
    provider:'Provider', accountId:String(i), poolId:'pool', name:'Account', scope:'Subscription',
    synced:now-90000, stale:true, windows:[
      {label:'Weekly',remaining:45,reset:now+60000},
      {label:'Monthly',remaining:8,reset:i ? now+120000 : now-1}
    ]
  }))
  const all = quotas(accounts,now)
  assert.equal(all.match(/Historical snapshot/g).length,1)
  assert.equal(all.match(/<h2><button aria-expanded="false"/g).length,4)
  assert.match(all,/Awaiting update/)
  assert.doesNotMatch(all,/Low quota|<span>left<|Up to date/)
  accounts[1].stale = false
  const mixed = quotas(accounts.slice(0,3),now)
  assert.equal(mixed.match(/aria-expanded="true"/g).length,3)
  assert.equal(mixed.match(/Outdated/g).length,2)
  assert.match(mixed,/Low quota/)
  assert.match(mixed,/Updated/)
  accounts[1].windows[1].stale = true
  const single = quotas([accounts[1]],now)
  assert.match(single,/data-state="Stale".*Outdated.*last seen/)
  assert.doesNotMatch(single,/Low quota/)
})

test('Outdated mobile balances retain currency without implying current funds', () => {
  const now = Date.now()
  const account = {provider:'Provider',name:'Wallet',scope:'Account funds',synced:now-90000,stale:true,
    windows:[{label:'Balance',balance:{currency:'USD'},reset:NaN,remaining:12}]}
  for (const language of ['en','zh']) {
    const html = preview(language).quotas([account],now)
    const text = markup => markup.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')
    assert.ok(text(html).includes((language === 'en' ? 'last seen' : chinese['last seen'])+' USD 12.00'))
    const fresh = preview(language).quotas([{...account,stale:false}],now)
    assert.ok(text(fresh).includes((language === 'en' ? 'remaining' : chinese.left)+' USD 12.00'))
    assert.doesNotMatch(html,/USD 12 remaining|<meter/)
  }
})

test('News distinguishes empty, offline, unconfigured, paused and filtered sources from account events',()=>{
  const {render}=preview('en')
  const sample={now:123456,items:[{id:'active',title:'Private label',topic:'alert',period:'5h',
    remaining:4,official:234567,source:'Sample',changes:[{at:123456,note:'Active'}]}]}
  for(const [newsState,label] of Object.entries({
    ready:'Latest updates',waiting:'No desktop news yet',unconfigured:'Connect an account',
    paused:'Sources · Paused',unavailable:'News · Unavailable',partial:'Some news sources unavailable'
  })){
    const html=render(()=>[],{...sample,newsState}).split('class="mobile-intelligence"')[1]
    assert.ok(html.includes(label),label)
    assert.doesNotMatch(html,/Private label|intel-active|data-section="alert"|intel-risk/)
  }
})

test('Excluded legacy calls show only the selected zone and both local bounds on a DST day', () => {
  const now = Date.parse('2026-03-08T06:45Z')
  const day = Math.floor(now / 86400000)
  const usage = () => [{...readUsage()[0], day, daysAgo:0, oldestDaysAgo:1}]
  for (const [lang,locale] of [['zh','zh-CN'],['en','en-US']]) {
    const timeZone = 'America/New_York'
    const html = preview(lang,undefined,'',timeZone).render(usage, {now,items:[]}, now)
    const stamp = new Intl.DateTimeFormat(locale, {timeZone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
    const start = stamp.format(day*86400000)
    const end = stamp.format((day+1)*86400000)
    assert.ok(html.includes(start+' – '+end+'</div><bdi>'+timeZone+'</bdi>'))
    assert.doesNotMatch(html,/UTC/)
  }
})
