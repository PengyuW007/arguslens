// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Run with MOBILE_BROWSER pointing to Playwright Core's index.mjs. All requests are intercepted.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {legalDefines} from '../scripts/legal.mjs'

const {chromium} = await import(process.env.MOBILE_BROWSER)
const origin = 'http://127.0.0.1:4173'
const config = {url:origin, key:'sb_publishable_mock', providers:[]}
const {outputFiles} = await build({
  entryPoints:['src/mobile/index.tsx'], bundle:true, jsx:'automatic', outfile:'app.js', write:false,
  define:{...legalDefines(), MOBILE_AUTH:JSON.stringify(config), SERVICE:JSON.stringify(origin),
    PUBLIC_KEY:JSON.stringify(config.key)}
})
const html = (await readFile('src/mobile/index.html','utf8')).replace('SERVICE', origin)
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage({serviceWorkers:'block', locale:'en-US', timezoneId:'Asia/Kathmandu'})
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const owner = 'sample'
  const now = Date.now()
  const desktop = {device:'synthetic-device', platform:'Windows', received:now,
    payload:{collected:now, tasks:[], updates:[], meters:[], failed:[]}}
  let devices = []
  let failed = false
  let hold
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname
    if (path === '/') return route.fulfill({contentType:'text/html', body:html})
    if (path === '/app.js' || path === '/app.css') {
      return route.fulfill({contentType:path.endsWith('js')?'text/javascript':'text/css',
        body:outputFiles.find(file => file.path.endsWith(path.slice(1))).text})
    }
    if (['/192.png','/512.png'].includes(path)) return route.fulfill({path:'src/mobile'+path})
    if (path === '/auth/v1/token') return route.fulfill({json:{
      user:{id:owner,email:'a-long-mobile-account-name-for-layout@example.test'},
      access_token:'mock',refresh_token:'test',expires_in:3600
    }})
    if (path === '/rest/v1/rpc/read_monitor') {
      await hold?.promise
      return route.fulfill(failed ? {status:503} : {json:{owner,now,devices}})
    }
    return route.fulfill({status:404})
  })

  const wait = selector => page.locator(selector).waitFor()
  const link = page.locator('.desktop-hint button, .desktop-empty button')
  const current = id => wait('nav a[aria-current][href="#'+id+'"]')
  async function visit(id) {
    await page.locator('nav a[href="#'+id+'"]').click()
    await current(id)
  }
  async function login() {
    await page.goto(origin+'/')
    await page.fill('#auth-email','mock@example.test')
    await page.fill('#auth-password','mock-password')
    await page.click('button.primary')
    await wait('nav')
  }
  async function capture(name) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  }

  // The first desktop lookup fails. Quotas stays available without inferring a device count.
  failed = true
  await login()
  await wait('.reader-refresh:enabled')
  await wait('.desktop-read strong')
  await current('quota')
  assert.equal(await link.count(), 0)
  failed = false
  await page.click('.reader-refresh')
  await current('quota')
  assert.equal(page.url(), origin+'/')
  await visit('intelligence')
  await wait('.mobile-intelligence')
  assert.equal(await page.locator('.reader-notice').count(), 0)
  for (const [width,height] of [[320,640],[390,844],[940,650],[1250,820]]) {
    await page.setViewportSize({width,height})
    for (const lang of ['zh','en']) {
      await page.click('.brand-trigger')
      await page.click('header .auth-languages [lang^='+lang+']')
      await page.click('.brand-trigger')
      await page.waitForFunction(() => !history.state?.brandMenu)
      await wait('html[lang^='+lang+']')
      for (const id of ['intelligence','quota','usage']) {
        await visit(id)
        if (id==='quota') {
          await wait('.direct')
          assert.equal(await link.count(),0)
          await capture(id+'-'+lang+'-'+width)
          continue
        }
        await link.waitFor()
        const box = await link.boundingBox()
        assert.ok(box.height >= 44 && box.y+box.height <= (await page.locator('nav').boundingBox()).y)
        await capture(id+'-'+lang+'-'+width)
        await link.click()
        await wait('.profile-connection[open]')
        await page.click('.account-close')
        await current(id)
        await wait('.brand-trigger:focus')
      }
      failed = true
      await page.click('.reader-refresh')
      await wait('.reader-notice')
      assert.equal(await link.count(), 0)
      await capture('failed-'+lang+'-'+width)
      failed = false
      devices = [desktop]
      await page.click('.reader-refresh')
      await wait('.sync-status')
      await visit('quota')
      await wait('.desktop-empty')
      assert.equal(await link.count(), 0)
      await capture('accounts-'+lang+'-'+width)
      devices = []
      await page.click('.reader-refresh')
      await page.locator('.desktop-empty').waitFor({state:'detached'})
      assert.equal(await link.count(),0)
    }
  }

  // The first delivery removes the hint in place, preserving the current filter and focus.
  await page.setViewportSize({width:390,height:844})
  await page.goto(origin+'/')
  await visit('intelligence')
  await page.click('.intel-shortcuts button:nth-child(2)')
  devices = [desktop]
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await link.waitFor({state:'detached'})
  await current('intelligence')
  assert.equal(await link.count(), 0)
  await wait('.intel-shortcuts button:nth-child(2)[aria-current]:focus')
  await page.goto(origin+'/')
  await current('quota')
  await page.context().setOffline(true)
  await wait('.reader-refresh:disabled')
  await wait('.reader-notice')
  await capture('offline')
  await page.context().setOffline(false)
  await wait('.reader-refresh:enabled')
  devices = [{...desktop, received:now-300000}]
  await page.reload()
  await current('quota')
  await wait('.desktop-empty')
  assert.equal(await page.locator('.reader-warnings').count(),0)
  await visit('usage')
  await wait('.reader-warnings')
  assert.equal(await link.count(), 0)
  devices = []
  hold = Promise.withResolvers()
  await page.goto(origin+'/')
  await wait('.direct')
  await current('quota')
  await capture('loading')
  await visit('intelligence')
  hold.resolve()
  await wait('.desktop-hint')
  await current('intelligence')
  await page.goBack()
  await current('quota')
  for (const id of ['quota','usage','intelligence']) {
    await page.goto(origin+'/#'+id)
    await page.reload()
    await current(id)
    if (id==='quota') await wait('.direct')
    else await link.waitFor()
  }
  await visit('usage')
  await page.context().setOffline(true)
  await wait('.desktop-read strong')
  await capture('offline-empty')
  assert.equal(await link.count(), 0)
  await page.context().setOffline(false)
  await link.waitFor()
  await link.click()
  await wait('.account-close:focus')
  devices = [desktop]
  const delivery = page.waitForResponse(origin+'/rest/v1/rpc/read_monitor')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await (await delivery).finished()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await wait('.account-close:focus')
  await page.click('.account-close')
  await current('usage')
  await wait('.al-usage .time-trigger')
  assert.equal(await link.count(), 0)

  assert.deepEqual(errors, [])
  console.log('Mobile onboarding passed in both languages at four sizes.')
} finally {
  await browser.close()
}
