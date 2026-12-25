import {mobileAuth} from './mobile-auth.mjs'
import {desktopConfig} from '../src/main/desktop.ts'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'

const settings=desktopConfig(process.env)
const auth=mobileAuth(process.env)??mobileAuth({MOBILE_AUTH_ENABLED:'1',MOBILE_AUTH_URL:settings.url,
  MOBILE_AUTH_KEY:settings.key,MOBILE_AUTH_PROVIDERS:'google,github'})
const {url,key}=auth
const source = 'src/mobile'
const out = 'out/mobile'
await mkdir(out, {recursive: true})
await build({
  define:{MOBILE_AUTH:JSON.stringify(auth),SERVICE:JSON.stringify(url),PUBLIC_KEY:JSON.stringify(key)},
  entryPoints: [source + '/index.tsx'], jsx: 'automatic',
  outfile: out + '/app.js', bundle: true, minify: true
})
const types = {
  'index.html': 'text/html', 'manifest.webmanifest': 'application/manifest+json',
  '192.png': 'image/png', '512.png': 'image/png',
  'app.js': 'text/javascript', 'app.css': 'text/css'
}
const hash = createHash('sha256')
for (const name of Object.keys(types)) {
  if(name==='index.html')await writeFile(out+'/'+name,(await readFile(source+'/'+name,'utf8')).replace('SERVICE',url))
  else if (!name.startsWith('app.')) await copyFile(source + '/' + name, out + '/' + name)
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
