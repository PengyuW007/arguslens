import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {dateError, usageDates} from '../src/mobile/usage/data.ts'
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
    import Usage from './src/mobile/usage'
    import Intelligence from './src/mobile/intelligence'
    import Quotas from './src/mobile/quota'
    import {readDemo} from './src/mobile/quota/mock'
    import {readUsage} from './src/mobile/usage/data'
    import {readIntelligence} from './src/mobile/intelligence/mock'
    export {initialLanguage}
    export function render(read, snapshot, now) {
      let accounts=null, data=null
      try { accounts=readDemo(Date.now(),new URLSearchParams(location.search).get('demo')) } catch {}
      try { data=(read??readUsage)() } catch {}
      return renderToStaticMarkup(<LanguageProvider>
        <LanguageSwitch/><Quotas accounts={accounts} now={Date.now()}/><Usage data={data} now={now}/><Intelligence snapshot={snapshot??readIntelligence()}/>
      </LanguageProvider>)
    }
  `},
  loader:{'.css':'empty'}, jsx:'automatic', platform:'node', packages:'external',
  format:'cjs', bundle:true, write:false
}).outputFiles[0].text

function preview(language, saved, search = '') {
  const module = {}
  const storage = {getItem: () => saved}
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

test('Mobile views localize controls and preserve provider and source text', () => {
  const html = preview('zh-CN').render()
  for (const key of ['Updated', 'Task usage', 'Quick categories', 'Source & history']) {
    assert.ok(html.includes(chinese[key]), key)
  }
  for (const value of ['OpenAI', 'MacBook Pro', 'gpt-6.3-astra', 'Atlas Mini launches', 'UTC']) {
    assert.ok(html.includes(value), value)
  }
  assert.match(preview('de').render(), /Task usage/)
})

test('Mobile error and empty states follow the current language', () => {
  const empty = preview('zh', null, '?demo=empty').render(() => [], {now:1, items:[]})
  const error = preview('zh', null, '?demo=error').render(() => { throw Error() }, {now:1, items:[], error:'Original'})
  for (const key of ['No subscriptions synced yet.', 'No calls in this time range.', 'No matching updates']) {
    assert.ok(empty.includes(chinese[key]), key)
  }
  for (const key of ['Could not load quotas.', 'Couldn’t load usage.', 'Could not load updates.']) {
    assert.ok(error.includes(chinese[key]), key)
  }
  assert.match(error, /Original/)
})

test('Custom range labels follow the language while UTC input boundaries stay fixed', () => {
  const now = Date.UTC(2024, 2, 1, 0, 1)
  for (const language of ['en', 'zh']) {
    const html = preview(language).render(undefined, undefined, now)
    for (const key of ['Custom range', 'Start date', 'End date', 'Cancel', 'Apply']) {
      assert.ok(html.includes(language === 'zh' ? chinese[key] : key), key)
    }
    const day = new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {dateStyle:'medium', timeZone:'UTC'})
    assert.ok(html.includes(day.format(now)))
    assert.equal(html.match(/min="2024-02-01" max="2024-03-01"/g)?.length, 2)
  }
  const dates = usageDates(now)
  for (const start of ['', '2024-03-02', '2024-01-31', '2024-03-01']) {
    const error = dateError({start, end:'2024-02-29'}, dates)
    assert.ok(chinese[error], error)
  }
})
