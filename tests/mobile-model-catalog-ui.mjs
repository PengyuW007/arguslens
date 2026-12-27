// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Like mobile-release.mjs, this replaces out/mobile with a synthetic build.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {catalogHandler} from '../supabase/functions/model-catalog/handler.ts'

const {chromium} = await import(process.env.MOBILE_BROWSER)
const service = 'https://mock.example.test'
const site = 'https://mobile.example.test'
execFileSync(process.execPath, ['scripts/mobile.mjs'], {env:{
  MOBILE_AUTH_ENABLED:'1', MOBILE_AUTH_URL:service, MOBILE_AUTH_KEY:'sb_publishable_mock'
}})
const models = Object.fromEntries(Array.from({length:24}, (_,index) => {
  const id = 'lab/atlas-' + index
  return [id, {id, name:'Atlas ' + index, limit:{context:128000, output:8192},
    cost:{input:0, output:3.75, cache_read:0.00004}}]
}))
const source = {
  lab:{id:'lab', name:'Example Lab', models},
  ...Object.fromEntries(['West','East','North'].map((name,i)=>[name,{id:name,name,models:{
    'lab/atlas-0':{id:'lab/atlas-0',name:'Atlas 0',cost:[{input:10,output:1},{input:2,output:0},{input:1}][i]}
  }}])),
  ...Object.fromEntries(['relay','openrouter','deepseek'].map((id,i)=>[id,{id,models:{
    'deepseek-demo':{id:'deepseek-demo',cost:{input:i+1,output:4-i}}
  }}])),
  other:{id:'other', name:'LongName'.repeat(50), models:{partial:{
    id:'partial', name:'LongModel'.repeat(50), limit:{context:1048576,output:131072},
    cost:{input:0.141953125,output:1.31106228,cache_read:0.023057694,cache_write:0.138125}
  }}}
}
const now = Date.UTC(2020,10,1,1,0)
const handler = catalogHandler(async()=>Response.json(source), ()=>now)
const browser = await chromium.launch({channel:'chrome'})
try {
  for (const [width,height] of [[320,640],[390,844],[940,650],[1250,820]]) {
    for (const language of ['en','zh']) {
      const page = await browser.newPage({viewport:{width,height}, locale:language, timezoneId:'America/New_York',
        isMobile:true, hasTouch:true, serviceWorkers:'block'})
      page.setDefaultTimeout(5000)
      const errors = []
      let calls = 0
      page.on('pageerror', error => errors.push(String(error)))
      page.on('console', msg => {if (msg.text().includes('Content Security Policy')) errors.push(msg.text())})
      const profiles = {example:{},another:{}}
      let failNext
      const mock = (owner,token)=>async route => {
        const req = route.request()
        const url = new URL(req.url())
        const file = 'out/mobile' + (url.pathname === '/' ? '/index.html' : url.pathname)
        if (url.origin === site && existsSync(file)) return route.fulfill({path:file})
        if (url.origin !== service) {
          errors.push(url.origin)
          return route.abort()
        }
        if (url.pathname === '/functions/v1/model-catalog') {
          assert.equal(req.method(), 'GET')
          assert.equal(url.search, '')
          for (const name of ['authorization','apikey','referer','cookie']) assert.equal(req.headers()[name], undefined)
          if (++calls === 1) return route.fulfill({status:502, headers:{'Access-Control-Allow-Origin':'*'}})
          const response = await handler(new Request(req.url()))
          return route.fulfill({body:await response.text(), headers:Object.fromEntries(response.headers)})
        }
        if (url.pathname === '/auth/v1/user') {
          assert.equal(req.headers().authorization,'Bearer '+token)
          assert.equal(req.headers().apikey,'sb_publishable_mock')
          if (req.method() === failNext) {
            failNext = undefined
            return route.fulfill({status:503})
          }
          if (req.method() === 'PUT') {
            const {data} = req.postDataJSON()
            assert.deepEqual(Object.keys(data),['arguslens_catalog_pins_v1'])
            Object.assign(profiles[owner],data)
          }
          return route.fulfill({json:{id:owner,user_metadata:profiles[owner]}})
        }
        return route.fulfill({json:{owner,now:Date.now(),devices:[],
          user:{id:owner,email:owner+'@example.test'}, access_token:token,refresh_token:'mock',expires_in:3600}})
      }
      await page.route('**/*',mock('example','mock'))
      const synced = async ()=>{
        await page.locator('.mc-pin:enabled').first().waitFor()
        assert.equal(await page.locator('.mc-sync').count(),0)
      }
      const shot = async name => {
        assert.ok(await page.evaluate(() => {
          const elements = document.querySelectorAll('html, #brand-menu:popover-open, #model-catalog[open], .mc-controls, .mc-units, .mc-scroll, .mc-grid, .mc-offer th')
          return [...elements].every(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1)
        }), name + ' overflow')
        if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+name+'-'+width+'-'+language+'.png'})
      }
      const menu = page.locator('.brand-trigger')
      const entry = page.locator('[aria-controls="model-catalog"]')
      const dialog = page.locator('#model-catalog[open]')
      const open = async () => {
        await menu.click()
        await entry.click()
        await dialog.waitFor()
        await page.locator('#brand-menu:popover-open').waitFor({state:'detached'})
      }
      const closed = async () => {
        await dialog.waitFor({state:'detached'})
        await page.waitForFunction(()=>!history.state?.brandMenu)
        assert.equal(page.url(), site + '/#usage')
        assert.equal(await menu.evaluate(node=>node === document.activeElement), true)
      }
      await page.goto(site + '/#usage')
      await menu.click()
      assert.equal(await entry.count(), 0)
      await menu.click()
      await page.locator('#auth-email').fill('example@example.test')
      await page.locator('#auth-password').fill('mock-password')
      await page.locator('button.primary').click()
      await page.locator('.desktop-empty, .desktop-hint').waitFor()
      await menu.click()
      await entry.waitFor()
      assert.equal(calls, 0)
      await shot('menu')
      await entry.click()
      await dialog.locator('[role=alert]').waitFor()
      assert.ok(await dialog.locator('.mc-heading button').evaluate(button=>button===document.activeElement))
      await shot('error')
      await dialog.locator('[role=alert] button').click()
      const groups = dialog.locator('tbody')
      await groups.first().waitFor()
      await synced()
      assert.ok(await groups.count() >= 4)
      assert.equal(await dialog.locator('select').count(),0)
      const search = dialog.locator('input')
      const scope = dialog.locator('.mc-scope button')
      const prices = dialog.locator('.mc-sort button')
      const top = groups.first()
      const rows = top.locator('.mc-offer')
      const toggle = top.locator('header button')
      await dialog.locator('summary').click()
      await shot('details')
      assert.match(await dialog.locator('.mc-source').innerText(), /OpenRouter/)
      assert.match(await dialog.locator('.mc-source').innerText(), /America\/New_York/)
      assert.match(await dialog.locator('time').innerText(), /31/)
      await dialog.locator('summary').click()
      // The preview and expanded rows share one fixed header and show all six fields.
      assert.equal(await rows.count(),2)
      assert.equal(await toggle.getAttribute('aria-expanded'),'false')
      assert.equal(await dialog.locator('.mc-offer button:not(.mc-pin,.number-detail), tbody details').count(),0)
      assert.equal(await dialog.locator('thead').count(),1)
      assert.equal(await dialog.locator('th[scope=col]').count(),7)
      const viewport = dialog.locator('.mc-scroll')
      const header = dialog.locator('thead')
      const before = await header.boundingBox()
      const fields = await rows.first().locator('td').allTextContents()
      assert.deepEqual(fields,['0','3.75','128K','8.19K','0.00004','—'])
      assert.equal(await rows.first().locator('code').isVisible(),false)
      const ids = dialog.locator('.mc-ids')
      await shot('catalog')
      const context = rows.first().locator('td').nth(2)
      await context.locator('.number-detail').click()
      assert.equal(await context.locator(':popover-open bdi').innerText(),'128,000')
      await context.locator('.number-detail').press('Escape')
      assert.equal(await context.locator(':popover-open').count(),0)
      await ids.click()
      assert.equal(await rows.first().locator('code').innerText(),'lab / lab/atlas-0')
      await shot('ids')
      await ids.click()
      await toggle.click()
      assert.equal(await rows.count(),4)
      assert.equal(await toggle.getAttribute('aria-expanded'),'true')
      assert.equal(await rows.locator('th[scope=row]').count(),4)
      for (const row of await rows.all()) assert.ok((await row.boundingBox()).height <= (width < 710 ? 60 : 40))
      await viewport.evaluate(el=>el.scrollTo(144,50))
      assert.equal(await viewport.evaluate(el=>el.scrollLeft),0)
      assert.equal((await header.boundingBox()).y,before.y)
      assert.ok(await rows.last().evaluate(row=>[...row.cells].slice(1).every((cell,index)=>{
        const column = row.closest('table').tHead.rows[0].cells[index+1]
        return Math.abs(cell.getBoundingClientRect().left-column.getBoundingClientRect().left)<1 &&
          cell.getBoundingClientRect().right <= innerWidth + 1
      })))
      await shot('expanded')
      await toggle.click()
      assert.equal(await rows.count(),2)
      assert.equal(await viewport.evaluate(el=>el.scrollTop),0)
      await prices.first().click()
      assert.deepEqual(await rows.locator('td:nth-child(2)').allTextContents(),['0','1'])
      await prices.first().click()
      await prices.first().click()
      await toggle.click()
      await viewport.evaluate(el=>el.scrollTop=110)
      await prices.first().click()
      assert.ok(await top.evaluate(el=>
        Math.abs(el.getBoundingClientRect().top - document.querySelector('.mc-sort').getBoundingClientRect().bottom) < 2))
      assert.deepEqual(await rows.locator('td:nth-child(2)').allTextContents(),['0','1','2','10'])
      await shot('compare')
      await prices.last().click()
      assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(),['0','1','3.75','—'])
      await prices.last().click()
      assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(),['3.75','1','0','—'])
      await prices.last().click()
      for (let n=4;n<26;n+=4) {
        await groups.nth(n-1).scrollIntoViewIfNeeded()
        await groups.nth(n).waitFor()
      }
      assert.equal(await groups.count(),26)
      assert.ok(await search.evaluate(input=>input.getBoundingClientRect().top < 150))
      await search.fill('deepseek-demo')
      const providers = ()=>rows.locator('th > bdi').allTextContents()
      assert.deepEqual(await providers(),['deepseek','openrouter','relay'])
      await toggle.click()
      assert.deepEqual(await providers(),['deepseek','openrouter'])
      await prices.first().click()
      assert.deepEqual(await providers(),['relay','openrouter'])
      await prices.first().click()
      await prices.first().click()
      assert.deepEqual(await providers(),['deepseek','openrouter'])
      await shot('preferred')
      // Pin from beyond the first two rows. The order persists across searches and panel dismissal.
      await toggle.click()
      const pin = id=>rows.locator('button.mc-pin').and(dialog.getByRole('button',{name:new RegExp(' · '+id+'$')}))
      await pin('relay').click()
      await synced()
      assert.equal(await pin('relay').getAttribute('aria-pressed'),'true')
      await toggle.click()
      assert.deepEqual(await providers(),['relay','deepseek'])
      await pin('deepseek').click()
      await synced()
      assert.deepEqual(await providers(),['deepseek','relay'])
      await shot('pinned')
      await prices.first().click()
      assert.deepEqual(await providers(),['relay','openrouter'])
      await prices.first().click()
      await prices.first().click()
      assert.deepEqual(await providers(),['deepseek','relay'])
      await dialog.locator('.mc-manage').click()
      const pinned = dialog.locator('.mc-pins button')
      assert.deepEqual(await pinned.locator('bdi').allTextContents(),['deepseek','relay'])
      await shot('manage')
      await pinned.first().click()
      await synced()
      assert.deepEqual(await providers(),['relay','deepseek'])
      await dialog.locator('.mc-manage').click()
      await search.fill('nonsense')
      await shot('empty')
      assert.equal(await groups.count(),0)
      await search.fill('Ex')
      assert.equal(await scope.count(),1)
      await shot('suggestion')
      await scope.click()
      assert.equal(await search.inputValue(),'')
      await search.fill('atlas-11')
      assert.equal(await groups.count(),1)
      assert.equal(await rows.count(),1)
      await shot('provider')
      await search.fill('partial')
      assert.equal(await groups.count(),0)
      await dialog.locator('.mc-empty button').click()
      assert.equal(await search.inputValue(),'partial')
      assert.equal(await groups.count(),1)
      assert.equal(await rows.first().locator('th').innerText(),source.other.name)
      assert.ok(await rows.first().locator('th').evaluate(el=>
        el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight))
      assert.deepEqual(await rows.first().locator('td').allTextContents(),
        ['0.141953','1.311062','1.05M','131.07K','0.023058','0.138125'])
      const rate = rows.first().locator('td').first()
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>window.copied=value}}))
      await rate.locator('.number-detail').focus()
      assert.equal(await rate.locator(':popover-open bdi').innerText(),'0.14195313')
      await rate.locator('.number-copy').tap()
      assert.equal(await page.evaluate(()=>window.copied),'0.141953125')
      await rate.locator('.number-copy').press('Escape')
      assert.equal(await rate.locator(':popover-open').count(),0)
      assert.ok(await rows.first().evaluate(row=>[...row.querySelectorAll('td')].every(cell=>{
        const range = document.createRange()
        range.selectNodeContents(cell)
        const text = range.getBoundingClientRect(), bounds = cell.getBoundingClientRect()
        return text.left >= bounds.left - 1 && text.right <= bounds.right + 1 && text.height < 21
      })))
      await shot('long')
      await search.fill('other')
      await scope.click()
      await shot('long-chip')
      assert.equal(await groups.count(),1)
      await scope.click()
      assert.equal(await scope.count(),0)
      await search.fill('atlas-0')
      assert.equal(await groups.count(),1)
      assert.equal(await rows.count(),4)
      await search.fill('atlas-0 West')
      assert.equal(await rows.count(),1)
      assert.equal(await rows.first().locator('th').innerText(),'West')
      assert.deepEqual((await rows.first().locator('td').allTextContents()).slice(2,6),['—','—','—','—'])
      await dialog.locator('.mc-clear').click()
      assert.equal(await rows.count(),2)
      assert.equal(calls, 2)
      await page.evaluate(()=>history.back())
      await closed()
      await open()
      await groups.first().waitFor()
      await synced()
      assert.deepEqual(await providers(),['Example Lab','West'])
      await search.fill('deepseek-demo')
      assert.deepEqual(await providers(),['relay','deepseek','openrouter'])
      if (width === 390) {
        // Fresh browser contexts have independent storage and distinct access tokens.
        const visit = async (owner,token)=>{
          const device = await browser.newPage({viewport:{width,height}, locale:language,
            isMobile:true, hasTouch:true, serviceWorkers:'block'})
          device.setDefaultTimeout(5000)
          device.on('pageerror',error=>errors.push(String(error)))
          await device.route('**/*',mock(owner,token))
          await device.goto(site + '/#usage')
          await device.locator('#auth-email').fill(owner+'@example.test')
          await device.locator('#auth-password').fill('mock-password')
          await device.locator('button.primary').click()
          await device.locator('.desktop-empty, .desktop-hint').waitFor()
          await device.locator('.brand-trigger').click()
          await device.locator('[aria-controls="model-catalog"]').click()
          await device.locator('.mc-pin:enabled').first().waitFor()
          return device
        }
        const same = await visit('example','other-browser')
        await same.locator('.mc-search input').fill('deepseek-demo')
        assert.deepEqual(await same.locator('tbody th > bdi').allTextContents(),['relay','deepseek','openrouter'])
        await same.locator('.mc-pin').nth(1).click()
        await same.locator('.mc-pin[aria-pressed=true]').nth(1).waitFor()
        await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
        await rows.locator('.mc-pin[aria-pressed=true]').nth(1).waitFor()
        assert.deepEqual(await providers(),['deepseek','relay','openrouter'])
        const different = await visit('another','another-browser')
        assert.equal(await different.locator('.mc-manage').count(),0)
        await different.close()
        await same.close()
        failNext = 'PUT'
        await pin('deepseek').click()
        await dialog.locator('.mc-sync').waitFor()
        assert.equal(await pin('deepseek').getAttribute('aria-pressed'),'true')
        await shot('sync-error')
        await dialog.locator('.mc-sync button').click()
        await synced()
        assert.deepEqual(await providers(),['relay','deepseek','openrouter'])
        assert.equal(await page.evaluate(()=>localStorage.getItem('arguslens.mobile.catalog.pins')),null)
      }
      await pin('relay').click()
      await synced()
      assert.deepEqual(await providers(),['deepseek','openrouter','relay'])
      assert.equal(await dialog.locator('.mc-manage').count(),0)
      await page.keyboard.press('Escape')
      await closed()
      await open()
      await dialog.locator('.mc-heading button').click()
      await closed()
      if (width === 320) {
        await page.evaluate(()=>localStorage.setItem('arguslens.mobile.catalog.pins','["relay","obsolete"]'))
        failNext = 'GET'
        await open()
        await dialog.locator('.mc-sync').waitFor()
        assert.equal(await dialog.locator('.mc-pin:enabled').count(),0)
        await dialog.locator('.mc-sync button').click()
        await synced()
        assert.equal(await dialog.locator('.mc-manage').count(),0)
        await dialog.locator('summary').click()
        const legacy = dialog.locator('.mc-import')
        assert.match(await legacy.innerText(),/relay/)
        assert.doesNotMatch(await legacy.innerText(),/obsolete/)
        assert.deepEqual(profiles.example.arguslens_catalog_pins_v1,[])
        await legacy.locator('button').click()
        await synced()
        await legacy.waitFor({state:'detached'})
        assert.deepEqual(profiles.example.arguslens_catalog_pins_v1,['relay'])
        await dialog.locator('.mc-heading button').click()
        await closed()
      }
      assert.deepEqual(errors, [])
      await page.close()
      console.log(width, height, language, 'passed')
    }
  }
} finally {
  await browser.close()
}
