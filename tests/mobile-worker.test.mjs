import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'

test('Mobile offline navigation avoids the Cloudflare Pages index.html redirect', async () => {
  const scope = 'https://example.test/preview/'
  const handlers = {}
  const stored = new Set()
  const cache = {
    addAll(urls) {
      for (const url of urls) stored.add(url)
    },
    match: url => stored.has(url) ? url : undefined
  }
  const worker = await readFile('src/mobile/sw.js', 'utf8')
  runInNewContext(worker, {
    URL, STATIC_FILES: ['app.js', 'index.html'],
    self: {registration: {scope}, addEventListener(name, handler) { handlers[name] = handler }},
    caches: {open: async () => cache}
  })
  let pending
  handlers.install({waitUntil(value) { pending = value }})
  await pending
  assert.deepEqual(stored, new Set([scope, scope + 'app.js']))
  for (const path of ['', '?demo=long#usage', 'index.html', 'index.html?demo=empty']) {
    let response
    handlers.fetch({
      request: new Request(scope + path),
      respondWith(value) { response = value }
    })
    assert.equal(await response, scope)
  }
})
