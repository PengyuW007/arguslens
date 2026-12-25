// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {readFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'

const origin = 'https://arguslens-mobile.pages.dev/'
const files = ['version.json', 'index.html', 'sw.js', 'app.js', 'app.css',
  'manifest.webmanifest', '192.png', '512.png', 'maskable.png']
for (let attempt = 1; ; attempt++) {
  try {
    await Promise.all(files.map(async file => {
      const expected = await readFile('out/mobile/' + file)
      const response = await fetch(origin + (file === 'index.html' ? '' : file), {
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
      })
      if (!response.ok || !expected.equals(Buffer.from(await response.arrayBuffer()))) {
        throw Error(file + ' differs from the build (HTTP ' + response.status + ')')
      }
    }))
    console.log('Verified', origin, JSON.parse(await readFile('out/mobile/version.json')).release)
    break
  } catch (error) {
    if (attempt === 10) throw error
    console.warn('Waiting for Pages propagation:', error.message)
    await delay(10000)
  }
}
