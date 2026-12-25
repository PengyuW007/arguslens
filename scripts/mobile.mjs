// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {legalDefines} from './legal.mjs'
import {mobileAuth} from './mobile-auth.mjs'
import {desktopConfig} from '../src/main/desktop.ts'
import {build} from 'esbuild'
import {createHash, randomUUID} from 'node:crypto'
import {rm, copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'

const settings=desktopConfig(process.env)
const auth=mobileAuth(process.env)??mobileAuth({MOBILE_AUTH_ENABLED:'1',MOBILE_AUTH_URL:settings.url,
  MOBILE_AUTH_KEY:settings.key,MOBILE_AUTH_PROVIDERS:'google,github'})
const {url,key}=auth
const source = 'src/mobile'
const out = 'out/mobile'
const {version} = JSON.parse(await readFile('package.json', 'utf8'))
const commit = process.env.MOBILE_COMMIT
if (commit && !/^[0-9a-f]{40}$/.test(commit)) throw Error('Invalid mobile commit')
const release = version + '+' + (commit?.slice(0,12) ?? 'local.' + randomUUID().slice(0,8))
await rm(out, {recursive:true, force:true})
await mkdir(out, {recursive: true})
await build({
  define:{...legalDefines(commit),MOBILE_RELEASE:JSON.stringify(release),MOBILE_AUTH:JSON.stringify(auth),SERVICE:JSON.stringify(url),PUBLIC_KEY:JSON.stringify(key)},
  entryPoints: [source + '/index.tsx'], jsx: 'automatic',
  outfile: out + '/app.js', bundle: true, minify: true
})
const types = {
  'index.html': 'text/html', 'manifest.webmanifest': 'application/manifest+json',
  '192.png': 'image/png', '512.png': 'image/png', 'maskable.png': 'image/png',
  'app.js': 'text/javascript', 'app.css': 'text/css'
}
const integrity = {}
for (const name of Object.keys(types)) {
  if(name==='index.html')await writeFile(out+'/'+name,(await readFile(source+'/'+name,'utf8')).replace('SERVICE',url))
  else if (!name.startsWith('app.')) await copyFile(source + '/' + name, out + '/' + name)
  integrity[name] = 'sha256-' + createHash('sha256').update(await readFile(out + '/' + name)).digest('base64')
}
const worker = await readFile(source + '/sw.js', 'utf8')
await writeFile(out + '/sw.js', worker.replace('BUILD_ID', release)
  .replace('STATIC_FILES', JSON.stringify(integrity)))
await writeFile(out + '/version.json', JSON.stringify({release}))
await writeFile(out + '/_headers', '/*\n  Cache-Control: no-cache\n')

if (process.argv.includes('--preview')) {
  types['version.json'] = 'application/json'
  types['sw.js'] = 'text/javascript'
  const port = Number(process.env.PORT || 4173)
  createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    const file = path === '/' ? 'index.html' : path.slice(1)
    if (!Object.hasOwn(types, file)) return res.writeHead(404).end()
    try {
      const data = await readFile(out + '/' + file)
      res.writeHead(200, {'Content-Type': types[file], 'Cache-Control': 'no-cache'}).end(data)
    } catch {
      res.writeHead(500).end()
    }
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
}
