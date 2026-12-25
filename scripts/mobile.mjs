import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'

import {mobileAuth} from './mobile-auth.mjs'

const auth = mobileAuth(process.env)
const source = 'src/mobile'
const out = 'out/mobile'
await mkdir(out, {recursive: true})
const aliases = {}
for (const page of ['usage', 'intelligence']) {
  const path = `./${source}/${page}/index.tsx`
  aliases[`mobile-${page}`] = existsSync(path) ? path : './src/mobile/Placeholder.tsx'
}
await build({
  define: {MOBILE_AUTH: JSON.stringify(auth)},
  entryPoints: [source + '/index.tsx'], alias: aliases, jsx: 'automatic',
  outfile: out + '/app.js', bundle: true, minify: true
})
const types = {
  'index.html': 'text/html', 'manifest.webmanifest': 'application/manifest+json',
  '192.png': 'image/png', '512.png': 'image/png',
  'app.js': 'text/javascript', 'app.css': 'text/css'
}
const hash = createHash('sha256')
for (const name of Object.keys(types)) {
  if (auth && name === 'index.html') {
    const html = await readFile(source + '/' + name, 'utf8')
    await writeFile(out + '/' + name, html.replace("connect-src 'self'", "connect-src " + auth.url + "/auth/v1/"))
  } else if (!name.startsWith('app.')) await copyFile(source + '/' + name, out + '/' + name)
  hash.update(await readFile(out + '/' + name))
}
const worker = await readFile(source + '/sw.js', 'utf8')
await writeFile(out + '/sw.js', worker.replace('BUILD_ID', hash.update(worker).digest('hex'))
  .replace('STATIC_FILES', JSON.stringify(Object.keys(types))))

if (process.argv.includes('--preview')) {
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
