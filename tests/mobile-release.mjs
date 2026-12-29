// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Run with MOBILE_BROWSER pointing to Playwright's module and Chrome installed.
import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'

const {chromium} = await import(process.env.MOBILE_BROWSER)
function build() {
  execFileSync(process.execPath, ['scripts/mobile.mjs'], {env:{
    MOBILE_AUTH_ENABLED:'1',
    MOBILE_AUTH_URL:'https://mock.example.test', MOBILE_AUTH_KEY:'sb_publishable_mock'
  }})
  return Object.fromEntries(readdirSync('out/mobile').map(name => [name,readFileSync('out/mobile/'+name)]))
}
const first = build()
const second = build()
let site = first
const server = createServer((req,res) => {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1)
  const type = {js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',
    json:'application/json',webmanifest:'application/manifest+json'}[name.split('.').pop()]
  if (!type || !site[name]) return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'}).end(site[name])
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel:'chrome'})
try {
  // The preceding generation did not handle activation messages. Closing its
  // last client must let the browser activate the new shell without user data.
  const legacy = await browser.newContext()
  const old = await legacy.newPage()
  old.setDefaultTimeout(10000)
  site = {...first, 'sw.js':Buffer.from(`
    self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
    self.addEventListener('fetch', () => {})
  `)}
  await old.goto(origin)
  await old.waitForFunction(() => !!navigator.serviceWorker.controller)
  site = first
  await old.evaluate(async () => (await navigator.serviceWorker.ready).update())
  await old.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
  await old.close()
  const reopened = await legacy.newPage()
  await reopened.goto(origin)
  // A worker can leave the waiting slot before it controls the reopened page.
  // Check the live controller, then take the browser offline.
  await reopened.waitForFunction(expected => {
    const worker = navigator.serviceWorker.controller
    if (!worker || worker.state !== 'activated') return false
    return new Promise(resolve => {
      const channel = new MessageChannel()
      const finish = matched => {
        clearTimeout(timer)
        channel.port1.close()
        resolve(matched)
      }
      const timer = setTimeout(() => finish(false), 500)
      channel.port1.onmessage = event => finish(event.data === expected)
      worker.postMessage('version', [channel.port2])
    })
  }, JSON.parse(first['version.json']).release)
  await legacy.setOffline(true)
  // Chrome can report a failed speculative network request before the worker
  // supplies the navigation. Assert the actual offline response and rendered UI.
  await Promise.all([
    reopened.waitForResponse(response => response.url() === origin + '/' &&
      response.fromServiceWorker() && response.ok()),
    reopened.waitForEvent('load'),
    reopened.evaluate(() => location.reload())
  ])
  await reopened.locator('#auth-email').waitFor()
  await legacy.close()

  const context = await browser.newContext({locale:'en-US'})
  await context.route('https://mock.example.test/**', route => route.fulfill({json:{
    owner:'test',now:Date.now(),devices:[],
    user:{id:'test',email:'a-long-mobile-account-name-for-layout@example.test'},
    access_token:'mock',refresh_token:'test',expires_in:3600
  }}))
  async function login() {
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    await page.goto(origin)
    await page.locator('#auth-email').fill('mock@example.test')
    await page.locator('#auth-password').fill('mock-password')
    await page.locator('button.primary').click()
    await page.locator('nav').waitFor()
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    return page
  }
  const page = await login()
  const other = await login()
  // Simulate a partial rollout. The advertised build cannot activate with stale JS.
  site = {...second,'app.js':first['app.js']}
  for (const tab of [page,other]) {
    await tab.evaluate(() => window.dispatchEvent(new Event('online')))
    await tab.getByText('New version available').waitFor()
  }
  // Keep the tab under test active while Chrome checks layout across viewports.
  await page.bringToFront()
  for (const [width,height] of [[320,640],[940,650],[1250,820]]) {
    await page.setViewportSize({width,height})
    for (const lang of ['zh','en']) {
      await page.locator('.brand-trigger').click()
      await page.locator('header .auth-languages [lang^='+lang+']').click()
      await page.locator('.brand-trigger').click()
      await page.getByText(lang === 'en' ? 'Later' : '\u7a0d\u540e\u66f4\u65b0',{exact:true}).waitFor()
      for (const route of ['usage','intelligence','quota']) {
        await page.locator('nav a[href="#'+route+'"]').click()
        await page.locator('nav a[href="#'+route+'"][aria-current]').waitFor()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/prompt-'+width+'-'+lang+'.png'})
    }
  }
  await page.getByText('Later',{exact:true}).click()
  await page.locator('.release').waitFor({state:'hidden'})
  await page.locator('.brand-trigger').click()
  await page.locator('.account-open').click()
  await page.locator('.profile-version').filter({hasText:JSON.parse(first['version.json']).release}).waitFor()
  for (const [width,height] of [[320,640],[390,844],[940,650],[1250,820]]) {
    await page.setViewportSize({width,height})
    for (const lang of ['zh','en']) {
      await page.locator('.account-close').click()
      await page.locator('.brand-trigger').click()
      await page.locator('header .auth-languages [lang^='+lang+']').click()
      await page.locator('.account-open').click()
      await page.getByText(lang === 'en' ? 'Update now' : '\u7acb\u5373\u66f4\u65b0').waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+lang+'.png',fullPage:true})
    }
  }
  await page.getByText('Update now').click()
  await page.getByText(/Update failed/).waitFor({timeout:20000})
  site = second
  await Promise.all([page.waitForEvent('load'), page.getByText('Update now').click()])
  await page.locator('.brand-trigger').click()
  await page.locator('.account-open').click()
  await page.locator('.profile-version').filter({hasText:JSON.parse(second['version.json']).release}).waitFor()
  await other.bringToFront()
  await other.locator('.brand-trigger').click()
  await other.locator('.account-open').click()
  await other.locator('.profile-version').filter({hasText:JSON.parse(first['version.json']).release}).waitFor()
  await context.unroute('https://mock.example.test/**')
  await context.route('https://mock.example.test/**', route => route.abort('internetdisconnected'))
  await context.setOffline(true)
  await Promise.all([other.waitForEvent('load'), other.getByText('Update now').click()])
  await other.locator('#auth-email').waitFor()
  assert.equal(await other.evaluate(async () => (await caches.keys()).length),1)
  console.log('Two releases, defer, bilingual profile, independent tabs and offline reload passed')
} finally {
  await browser.close()
  server.close()
}
