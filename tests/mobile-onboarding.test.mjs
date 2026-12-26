// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {landingPage} from '../src/mobile/onboarding/landing.ts'

const now = Date.now()
const snapshot = devices => ({data:{owner:'sample', now, devices}, now, message:'', offline:false})
const desktop = {
  platform:'Windows', device:'synthetic', received:now,
  payload:{collected:now, tasks:[], updates:[], meters:[], failed:[]}
}
const empty = snapshot([])
const linked = snapshot([desktop])

test('Only a successful device read decides the default mobile page', () => {
  assert.equal(landingPage({pending:true}), undefined)
  assert.equal(landingPage({...empty, message:'Invalid sync response'}), undefined)
  assert.equal(landingPage({...empty, offline:true}), undefined)
  assert.equal(landingPage(empty), 'intelligence')
  assert.equal(landingPage(linked), 'quota')
  assert.equal(landingPage(snapshot([{...desktop, received:now-500000}])), 'quota')
})

const bundle = buildSync({
  stdin:{resolveDir:process.cwd(), loader:'tsx', contents:`
    import {renderToStaticMarkup} from 'react-dom/server'
    import {LanguageProvider} from './src/mobile/language'
    import {Monitor} from './src/mobile/Monitor'
    export function render(page, reader) {
      return renderToStaticMarkup(<LanguageProvider>
        <Monitor page={page} reader={reader} onOpenProfile={()=>{}}/>
      </LanguageProvider>)
    }
  `},
  loader:{'.css':'empty'}, jsx:'automatic', platform:'node', packages:'external',
  format:'cjs', bundle:true, write:false
}).outputFiles[0].text

function preview(language) {
  const module = {}
  new Function('module', 'require', 'navigator', bundle)(module, createRequire(import.meta.url), {language})
  return module.exports.render
}

for (const language of ['en','zh']) {
  const render = preview(language)
  // Verify the localized link action without depending on the global label table.
  const action = language === 'zh' ? '\u5173\u8054\u684c\u9762\u7aef' : 'Link a desktop'
  test('Zero devices keep Intelligence mounted and offer Profile once per page in ' + language, () => {
    for (const page of ['usage','quota','intelligence']) {
      const html = render(page, empty)
      assert.equal(html.split('>'+action+'<').length, 2)
      assert.doesNotMatch(html, /reader-notice/)
      assert.match(html, page === 'intelligence' ? /mobile-intelligence/ : /desktop-empty/)
    }
  })

  test('Loading, offline and failed reads do not invite linking in ' + language, () => {
    for (const reader of [{now, pending:true}, {...empty, offline:true}, {...empty, message:'Sync unavailable · stale'}]) {
      for (const page of ['usage','quota','intelligence']) {
        const html = render(page, reader)
        assert.match(html, /reader-notice/)
        assert.ok(!html.includes(action))
        if (page === 'intelligence' && reader.data) assert.match(html, /mobile-intelligence/)
      }
    }
  })

  test('A desktop without accounts still has its own usage history in ' + language, () => {
    assert.match(render('quota', linked), /desktop-empty/)
    assert.match(render('usage', linked), /time-trigger/)
    for (const page of ['usage','quota','intelligence']) assert.ok(!render(page, linked).includes(action))
    const failed = snapshot([{...desktop, payload:{...desktop.payload, failed:['cursor']}}])
    assert.match(render('quota', failed), /reader-warnings/)
    assert.doesNotMatch(render('quota', failed), /desktop-empty/)
  })
}
