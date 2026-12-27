// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Set MOBILE_BROWSER to Playwright Core's index.mjs. All requests and clipboard writes are local mocks.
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
const now = Date.UTC(2026, 11, 26, 12)
const row = {day:Math.floor(now/86400000), provider:'OpenAI', model:'gpt-6.3-astra', tier:'High',
  calls:654, input:1400000, reads:83000000, output:190000, reasoning:40000, writes:0}
const sample = [row,
  {...row, tier:'Extra-high', calls:121, input:250000, reads:16000000, output:30000, reasoning:1200},
  {...row, model:'gpt-6-luna', tier:'Medium', calls:26, input:55000, reads:2810000, output:4990, reasoning:220}]

function checkLayout() {
  const box = node => node.getBoundingClientRect()
  const [calls, tokens, rate] = [...document.querySelectorAll('.au-totals strong')].map(box)
  const groups = [...document.querySelectorAll('.au-totals > div')]
  const details = [...document.querySelectorAll('.au-overview dd')]
  const wide = innerWidth >= 760
  return {
    aligned: wide ? calls.top === tokens.top && tokens.top === rate.top
      : calls.bottom < tokens.top && tokens.bottom < rate.top && calls.right === tokens.right && tokens.right === rate.right,
    inline: groups.length === 3 && groups.every(group => {
      const label = box(group.querySelector('span'))
      const value = box(group.querySelector('strong'))
      const bounds = box(group)
      return label.right < value.left && label.top >= value.top && label.bottom <= value.bottom &&
        (!wide || Math.abs((label.left - bounds.left) - (bounds.right - value.right)) <= 1)
    }),
    details: details.length === 5 && details.every(item => box(item).top > rate.bottom && getComputedStyle(item).textAlign === 'center'),
    fits: [...document.querySelectorAll('html, .au-overview, .au-totals > div, .au-overview strong, .au-overview dd, .au-models')]
      .every(node => node.scrollWidth <= node.clientWidth + 1)
  }
}

const browser = await chromium.launch({channel:'chrome'})
try {
  for (const locale of ['zh-CN','en-US']) for (const isMobile of [false,true]) {
    const sizes = isMobile ? [[320,640],[390,844]] : [[759,760],[760,760],[940,650],[1250,820],[1920,869]]
    const page = await browser.newPage({locale, timezoneId:'UTC', serviceWorkers:'block', isMobile, hasTouch:isMobile})
    page.setDefaultTimeout(5000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{writeText:async value => {window.copied = value}}})
    })
    let tasks = sample
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      const path = url.pathname
      if (path === '/') return route.fulfill({contentType:'text/html', body:html})
      if (path === '/app.js' || path === '/app.css') return route.fulfill({
        contentType:path.endsWith('js')?'text/javascript':'text/css',
        body:outputFiles.find(file => file.path.endsWith(path.slice(1))).text})
      if (['/192.png','/512.png'].includes(path)) return route.fulfill({path:'src/mobile'+path})
      if (path === '/auth/v1/token') return route.fulfill({json:{user:{id:'sample',email:'sample@example.test'},
        access_token:'mock',refresh_token:'test',expires_in:3600}})
      if (path === '/rest/v1/rpc/read_monitor') return route.fulfill(tasks === null ? {status:503} : {json:{owner:'sample',now,
        devices:[{device:'sample',platform:'Windows',received:now,payload:{collected:now,tasks,meters:[],updates:[]}}]}})
      return route.fulfill({status:404})
    })
    await page.goto(origin+'/#usage')
    await page.fill('#auth-email','sample@example.test')
    await page.fill('#auth-password','mock-password')
    await page.click('button.primary')
    await page.waitForSelector('.au-models')
    async function inspect(name) {
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height})
        const id = [locale,width,name].join('-')
        assert.ok(await page.evaluate(() => innerWidth === document.documentElement.scrollWidth), id)
        if (tasks?.length) {
          assert.deepEqual(await page.evaluate(checkLayout), {aligned:true, inline:true, details:true, fits:true}, id)
        }
        if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+id+'.png'})
      }
    }
    await inspect('summary')
    assert.equal(await page.locator('.au-track').count(),0)
    const rate = page.locator('.au-rate strong')
    assert.equal(await rate.innerText(),'98.35%')
    const activate = locator => isMobile ? locator.tap() : locator.click()
    await activate(rate.locator('.number-detail'))
    await activate(page.locator('.number-copy'))
    assert.equal(await page.evaluate(() => window.copied),String(100*101810000/103515000))
    await page.keyboard.press('Escape')
    for (const [name,values,label] of [
      ['long',{calls:8765432109876543,input:7654321098765432,reads:0,model:'long-name-'.repeat(12)},'0.00%'],
      ['full',{input:0},'100.00%'],
      ['missing',{input:0,reads:0},'—']
    ]) {
      tasks = [{...row,...values}]
      await page.click('.reader-refresh')
      await page.waitForSelector('.reader-refresh[aria-busy=false]')
      assert.equal(await rate.innerText(),label)
      await inspect(name)
    }
    tasks = []
    await page.click('.reader-refresh')
    await page.waitForSelector('.al-usage article[role=status]')
    assert.equal(await page.locator('.au-overview, .au-models').count(),0)
    await inspect('empty')
    tasks = null
    await page.click('.reader-refresh')
    await page.waitForSelector('.reader-notice')
    await inspect('error')
    await page.close()
    console.log(locale, 'mobile usage passed at widths', sizes.map(([width]) => width))
  }
} finally {
  await browser.close()
}
