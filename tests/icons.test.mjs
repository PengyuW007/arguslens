// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mobileIcons, windowsIcon} from '../scripts/icons.mjs'

test('mobile manifest icons match the SVG master and include a maskable variant', () => {
  const {icons} = JSON.parse(readFileSync('src/mobile/manifest.webmanifest','utf8'))
  const generated = mobileIcons()
  assert.equal(icons.find(icon=>icon.purpose==='maskable')?.src,'maskable.png')
  assert.deepEqual(icons.map(icon=>icon.src), Object.keys(generated))
  for (const {src,sizes} of icons) {
    const png = readFileSync('src/mobile/'+src)
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),sizes)
    assert.ok(png.equals(generated[src]), 'Regenerate '+src+' with npm run icons')
  }
})

test('the Windows app and both NSIS executables share a multi-size icon', () => {
  const {build} = JSON.parse(readFileSync('package.json','utf8'))
  assert.equal(build.win.icon, 'out/icons/app.ico')
  assert.equal(build.nsis.installerIcon, build.win.icon)
  assert.equal(build.nsis.uninstallerIcon, build.win.icon)
  assert.equal(build.mac.icon,'out/icons/mac.png')
  const ico = windowsIcon()
  const sizes = []
  for (let i=0; i<ico.readUInt16LE(4); i++) {
    const entry = 6+i*16
    const offset = ico.readUInt32LE(entry+12)
    const size = ico[entry] || 256
    assert.equal(ico.readUInt32BE(offset+16),size)
    assert.equal(ico.readUInt32BE(offset+20),size)
    sizes.push(size)
  }
  assert.deepEqual(sizes,[16,20,24,32,40,48,64,96,128,256])
})
