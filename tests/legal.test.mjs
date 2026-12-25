// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {legalDefines, sourceURL} from '../scripts/legal.mjs'

test('release links identify the complete revision and reject mismatched sources', () => {
  const sha = 'a'.repeat(40)
  assert.equal(sourceURL(sha,false,sha),'https://github.com/PengyuW007/arguslens/tree/' + sha)
  assert.equal(sourceURL(sha,true),null)
  assert.equal(sourceURL(undefined,true),null)
  assert.throws(()=>sourceURL('main',false))
  assert.throws(()=>sourceURL(sha,false,'b'.repeat(40)))
  assert.throws(()=>sourceURL(sha,true,sha))
})

function hasLicense(notices, name, license) {
  return notices.split(/\r?\n/).some(line => line.startsWith('## ') &&
    line.slice(3).split(', ').some(item => item.startsWith(name + ' ') && item.endsWith('(' + license + ')')))
}

test('license headings match the final package with LF and CRLF line endings', () => {
  for (const eol of ['\n', '\r\n']) {
    const notices = ['# Notices', '## react 19 (MIT), electron 41 (MIT)', 'License text'].join(eol)
    assert.ok(hasLicense(notices, 'electron', 'MIT'))
    assert.ok(!hasLicense(notices, 'electron', 'ISC'))
    assert.ok(!hasLicense(notices, 'electron-builder', 'MIT'))
  }
})

test('offline notices include licenses for bundled packages', async () => {
  const {license,notice,thirdParty} = JSON.parse(legalDefines().ARGUS_LEGAL)
  assert.match(license,/^Mozilla Public License Version 2.0/)
  assert.match(notice,/SPDX-License-Identifier: MPL-2.0/)
  const packages = new Set(['electron'])
  for (const [platform,entryPoints] of [
    ['node',['src/main/main.ts','src/preload/preload.ts']],
    ['browser',['src/renderer/index.tsx','src/mobile/index.tsx']]
  ]) {
    const {metafile} = await build({entryPoints,platform,external:['electron'],bundle:true,
      mainFields:['module','main'],outdir:'out/check',metafile:true,write:false,jsx:'automatic'})
    for (const path of Object.keys(metafile.inputs)) {
      const match = path.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)
      if (match) packages.add(match[1])
    }
  }
  for (const name of packages) {
    const {license} = JSON.parse(readFileSync('node_modules/'+name+'/package.json','utf8'))
    assert.ok(hasLicense(thirdParty, name, license), name)
  }
})
