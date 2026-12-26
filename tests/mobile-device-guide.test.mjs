// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {guide} from '../src/mobile/device-guide/copy.ts'
import {chinese} from '../src/mobile/translations.ts'

const bundle = buildSync({
  stdin:{resolveDir:process.cwd(), loader:'tsx', contents:`
    import {renderToStaticMarkup} from 'react-dom/server'
    import {LanguageProvider} from './src/mobile/language'
    import {Profile} from './src/mobile/Profile'
    import {dailyBuilds, stableRelease} from './src/mobile/device-guide/downloads'
    export function profile(devices,selfEnrollment,verified) {
      dailyBuilds.selfEnrollment = {Mac:true}
      stableRelease.selfEnrollment = {Windows:true}
      stableRelease.verified = verified
      return renderToStaticMarkup(<LanguageProvider>
        <Profile devices={devices} selfEnrollment={selfEnrollment} owner="sample" logout={()=>{}}/>
      </LanguageProvider>)
    }
  `},
  define:{MOBILE_AUTH:'null'}, loader:{'.css':'empty'}, jsx:'automatic', platform:'node',
  packages:'external', format:'cjs', bundle:true, write:false
}).outputFiles[0].text

function render(language, devices, selfEnrollment, verified) {
  const module = {}
  const storage = {getItem:key=>key==='arguslens.timeZone' ? 'Asia/Kathmandu' : language}
  new Function('module','require','localStorage',bundle)(module,createRequire(import.meta.url),storage)
  return module.exports.profile(devices,selfEnrollment,verified).replaceAll('&amp;','&')
}

test('Use the selected channel when Profile receives no capability override', () => {
  for (const language of ['en','zh']) {
    const label = guide[language]
    for (const verified of [undefined,false,'true',true]) {
      const html = render(language,[],undefined,verified)
      assert.equal(html.includes(label.signInDetails), verified !== true)
      assert.equal(html.includes(label.optionsDetails), verified === true)
      assert.equal(html.includes(label.macDownload), verified === true)
      assert.doesNotMatch(html,/windows-approval|mac-device-setup|mobile-read\.md/)
    }
  }
})

test('Require an explicit platform capability before offering automatic setup', () => {
  for (const language of ['en','zh']) {
    const label = guide[language]
    for (const flags of [null,{}, {Windows:true}, {Mac:false}, {Mac:'true'}, {Mac:1}]) {
      const html = render(language,[],flags)
      assert.ok(html.includes(label.optionsDetails))
      assert.ok(!html.includes(label.signInDetails))
    }
    const automatic = render(language,[],{Mac:true})
    for (const key of ['signInDetails','setupHelp','localOnly'])
      assert.ok(automatic.includes(label[key]),key)
    for (const key of ['optionsDetails','received'])
      assert.ok(!automatic.includes(label[key]),key)
    assert.doesNotMatch(automatic,/mobile-read\.md/)
  }
})

test('Only verified stable downloads bypass Actions, independently of automatic setup', () => {
  for (const language of ['en','zh']) {
    const label = guide[language]
    for (const value of [undefined,null,false,'true',1]) {
      const fallback = render(language,[],{Mac:true},value)
      assert.ok(fallback.includes(label.github))
      assert.ok(fallback.includes(label.pageLink))
      assert.ok(!fallback.includes(label.copied))
      assert.match(fallback,/actions\/workflows\/package-macos.yml/)
      assert.doesNotMatch(fallback,/releases\//)
    }
    const direct = render(language,[],{},true)
    assert.ok(direct.includes(label.macDownload))
    assert.ok(direct.includes(label.copy))
    assert.ok(!direct.includes(label.pageLink))
    assert.ok(!direct.includes(label.copied))
    assert.ok(direct.includes(label.optionsDetails))
    assert.ok(direct.includes('https://github.com/PengyuW007/arguslens/releases/latest/download/ArgusLens-macos-arm64.dmg'))
    assert.ok(!direct.includes(label.github))
    assert.doesNotMatch(direct,/actions\/workflows|Artifacts|ZIP/)
  }
})

test('Keep sign-in instructions inside Help and the link above the download', () => {
  for (const language of ['en','zh']) {
    const label = guide[language]
    for (const verified of [false,true]) {
      const [intro,help] = render(language,[],{Mac:true},verified).split('<details>')
      assert.ok(!intro.includes(label.signInDetails))
      assert.ok(!intro.includes(label.optionsDetails))
      assert.doesNotMatch(intro,/dg-instruction/)
      assert.match(intro,/<input .*?readOnly="".*?value="https:.*?class="dg-copy".*?class="dg-download"/i)
      const [fallbackIntro,fallbackHelp] = render(language,[],{},verified).split('<details>')
      assert.equal(fallbackIntro,intro)
      assert.ok(fallbackHelp.includes(label.optionsDetails))
      const steps = [...help.matchAll(/<li>(.*?)<\/li>/g)].map(match=>match[1])
      assert.equal(steps.length,3)
      assert.ok(steps[0].includes(label.macInstall))
      assert.ok(steps[1].includes(label.signInDetails))
      assert.ok(steps[2].includes(label.confirmDetails))
      assert.ok(!help.includes(label.optionsDetails))
    }
  }
})

test('A missing or unusable receipt never confirms a device', () => {
  for (const received of [undefined,null,0,-1,NaN,Infinity,Number.MAX_SAFE_INTEGER]) {
    const html = render('en',[{platform:'Mac',device:'abcd1234',received,status:'Online'}],{Mac:true})
    assert.ok(html.includes(guide.en.connect))
    assert.ok(!html.includes(guide.en.received))
    assert.ok(!html.includes('abcd1234'))
  }
})

test('Show setup immediately with no devices and avoid claiming a sync', () => {
  assert.deepEqual(Object.keys(guide.en),Object.keys(guide.zh))
  for (const language of ['en','zh']) {
    const html = render(language,[],{})
    for (const key of ['connect','builds','copy','pageLink','optionsDetails','setupHelp'])
      assert.ok(html.includes(guide[language][key]),key)
    assert.match(html,/ArgusLens-macos-arm64/)
    assert.match(html,/Windows <small>x64/)
    assert.ok(!html.includes(guide[language].received))
    assert.ok(!html.includes(guide[language].add))
  }
})

test('Keep offline receipts distinct from fresh deliveries in the selected time zone', () => {
  const old = {platform:'Mac',device:'aa0123bc',received:Date.UTC(2026,11,25,23,30),status:'Offline'}
  const recent = {platform:'Windows',device:'dd4567ef',received:old.received+300000,status:'Online'}
  for (const language of ['en','zh']) {
    const label = guide[language]
    const offline = render(language,[old])
    assert.ok(offline.includes(language==='zh' ? chinese['Last sync'] : 'Last sync'))
    assert.ok(!offline.includes(label.received))
    const both = render(language,[recent,old])
    assert.equal(both.split(label.received).length,2)
    assert.ok(both.includes(label.add))
    assert.ok(!both.includes(label.connect))
    assert.ok(!both.includes('github.com'))
    assert.match(both,/aria-expanded="false"/)
    for (const device of [old,recent]) {
      const time = new Intl.DateTimeFormat(language, {timeZone:'Asia/Kathmandu',month:'short',
        day:'numeric',hour:'numeric',minute:'2-digit'}).format(device.received)
      assert.ok(both.includes(device.device))
      assert.ok(both.includes(time+' · Asia/Kathmandu'))
    }
  }
})
