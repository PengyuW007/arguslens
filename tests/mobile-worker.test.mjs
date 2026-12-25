// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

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
      for (const request of urls) {
        assert.equal(request.credentials, 'omit')
        assert.equal(request.cache, 'reload')
        stored.add(request.url)
      }
    },
    match: url => stored.has(url) ? url : undefined
  }
  const worker = await readFile('src/mobile/sw.js', 'utf8')
  runInNewContext(worker, {
    URL, Request, STATIC_FILES: {'app.js':'', 'index.html':''},
    self: {registration: {scope}, addEventListener(name, handler) { handlers[name] = handler }},
    caches: {open: async () => cache}
  })
  let pending
  handlers.install({waitUntil(value) { pending = value }})
  await pending
  assert.deepEqual(stored, new Set([scope, scope + 'app.js']))
  for (const path of ['', '#usage', 'index.html', 'index.html#quota']) {
    let response
    handlers.fetch({
      request: new Request(scope + path),
      respondWith(value) { response = value }
    })
    assert.equal(await response, scope)
  }
  for (const request of [
    new Request(scope + '?code=private'),
    new Request(scope + 'index.html?access_token=private'),
    new Request(scope, {headers: {Authorization: 'Bearer private'}}),
    new Request('https://example.test/auth/v1/token', {method: 'POST'})
  ]) handlers.fetch({request, respondWith() { assert.fail('Private request intercepted') }})
})

test('Only an explicit request for the installed build can skip waiting', async () => {
  let activations = 0
  const handlers = {}
  runInNewContext(await readFile('src/mobile/sw.js','utf8'), {
    URL, Request, STATIC_FILES:{},
    self:{
      registration:{scope:'https://example.test/'},
      addEventListener(name, callback) { handlers[name] = callback },
      async skipWaiting() { activations++ }
    }
  })
  let running
  handlers.message({data:'version', ports:[{postMessage(id) { running = id }}]})
  assert.equal(running,'BUILD_ID')
  handlers.message({data:{activate:'another build'}})
  assert.equal(activations,0)
  handlers.message({data:{activate:running},waitUntil() {}})
  assert.equal(activations,1)
})
