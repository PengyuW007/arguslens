// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {build} from 'esbuild'
import {copyFile, mkdir, readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {brandFiles} from '../src/mobile/account-prototype/brands.ts'

const out = 'out/mobile-account-prototype'
const source = 'src/mobile/account-prototype'
await mkdir(out + '/brands', {recursive:true})
await build({entryPoints:[source + '/index.ts'], bundle:true, outfile:out + '/preview.js'})
await copyFile(source + '/index.html', out + '/index.html')
await copyFile('src/renderer/assets/logo.svg', out + '/logo.svg')

const types = {'index.html':'text/html', 'preview.js':'text/javascript', 'preview.css':'text/css', 'logo.svg':'image/svg+xml'}
const images = {'.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon'}
for (const file of new Set(brandFiles.values())) {
  const path = 'brands/' + file
  await copyFile(source + '/' + path, out + '/' + path)
  types[path] = images[extname(file)]
}

if (process.argv.includes('--preview')) {
  const server = createServer(async (req, res) => {
    const file = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (req.method !== 'GET' || !req.url.startsWith('/') || !Object.hasOwn(types, file)) {
      return res.writeHead(404).end()
    }
    try {
      const body = await readFile(out + '/' + file)
      res.writeHead(200, {'Content-Type':types[file].startsWith('text/') ? types[file] + '; charset=utf-8' : types[file], 'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"frame-ancestors 'none'"}).end(body)
    } catch {
      res.writeHead(500).end()
    }
  })
  server.listen(Number(process.env.PORT ?? 4174), '127.0.0.1', () => {
    console.log('http://127.0.0.1:' + server.address().port + '/')
  })
}
