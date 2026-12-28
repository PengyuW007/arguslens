// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {isDashScope,monitors} from '../src/shared/connections.ts'
import {providerGroups, searchProviders} from '../src/mobile/account-prototype/flow.ts'
import {brandFiles} from '../src/mobile/account-prototype/brands.ts'
import {labels} from '../src/mobile/account-prototype/labels.ts'

const {chromium} = await import(process.env.MOBILE_BROWSER)
const pages = providerGroups('', new Map())
const cards = pages.flatMap(g => g.items)
const shots = process.env.SHOTS
if (shots) await mkdir(shots, {recursive:true})
const browser = await chromium.launch({channel:'chrome'})
const server = spawn(process.execPath, ['scripts/preview-account-prototype.mjs', '--preview'], {
  env:{...process.env, PORT:'0'}, stdio:['ignore','pipe','inherit']
})
try {
  const [line] = await once(server.stdout, 'data')
  const origin = line.toString().trim()
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/$/)
  const files = new Set(['', 'preview.js', 'preview.css', 'logo.svg', ...Array.from(brandFiles.values(), f => 'brands/' + f)])
  for (const path of ['brands/unknown.png','ASSETS.md','?code=example','callback','app.js','sw.js','RESEARCH.md','../package.json']) {
    assert.equal((await fetch(origin + path)).status, 404)
  }
  assert.equal((await fetch(origin, {method:'POST'})).status, 404)
  for (const [width,height] of [[320,568],[390,844],[940,650],[1250,820]]) {
    for (const lang of ['en','zh']) {
      const locale = lang === 'en' ? 'en-US' : 'zh-CN'
      const t = labels[lang]
      const page = await browser.newPage({viewport:{width,height}, locale,
        timezoneId:'America/North_Dakota/New_Salem', isMobile:width < 500, hasTouch:width < 500})
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', msg => {if (msg.type() === 'error') errors.push(msg.text())})
      await page.route('**/*', route => {
        const request = route.request()
        if (request.method() === 'GET' && request.url().startsWith(origin) && files.has(request.url().slice(origin.length))) {
          return route.continue()
        }
        errors.push(request.url())
        return route.abort()
      })
      const click = action => page.locator('[data-action="' + action + '"]').click({timeout:3000})
      async function check(step, name, focused = true) {
        const icons = page.locator('main img.brand')
        assert.equal(await icons.count(), step === 'choose' ? await page.locator('.provider').count() : 1)
        await icons.evaluateAll(images => Promise.all(images.map(img => img.decode())))
        const rows = await page.locator('.provider, h2').evaluateAll(nodes =>
          nodes.map(el => [(el.querySelector('span') ?? el).textContent.split(' · ')[0], el.querySelector('img').getAttribute('src')]))
        for (const [label, src] of rows) {
          const entry = searchProviders('', new Map()).find(e => e.name === label)
          const card = cards.find(c => c.name === label)
          if (step === 'choose' || step === 'options') {
            assert.equal(src, './brands/' + brandFiles.get(card.id))
            continue
          }
          assert.ok(entry, label)
          assert.equal(src, './brands/' + brandFiles.get(entry.monitor?.id ?? entry.provider))
        }
        assert.ok(await icons.evaluateAll(images => images.every(img =>
          img.naturalWidth > 0 && img.alt === '' && !img.draggable && img.offsetWidth >= 24)))
        assert.equal(await page.locator('html').getAttribute('lang'), locale)
        assert.equal(await page.locator('h1').innerText(), t[step])
        if (focused) assert.ok(await page.locator('h1').evaluate(el => el === document.activeElement))
        assert.equal(await page.locator('input:not([type=search]), textarea, form, [contenteditable], a, iframe').count(), 0)
        assert.equal(await page.getByRole('searchbox').count(), step === 'choose' ? 1 : 0)
        assert.deepEqual(await page.evaluate(() => {
          const overflow = [...document.querySelectorAll('body, main, button, p, dd, h1, h2, footer')]
            .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1)
          return overflow.map(el => el.outerHTML)
        }), [])
        assert.deepEqual(errors, [])
        if (shots && name) await page.screenshot({path:shots + '/' + width + '-' + lang + '-' + name + '.png',
          fullPage:step !== 'choose'})
      }
      await page.goto(origin)
      await check('choose', 'choose', false)
      const search = page.getByRole('searchbox')
      const names = () => page.locator('.provider span').evaluateAll(nodes => nodes.map(n => n.firstChild.textContent))
      const pager = page.getByRole('navigation')
      const groups = pager.getByRole('button')
      const selected = page.locator('nav [aria-current=page]')
      const hint = page.locator('.swipe-hint')
      const settled = () => page.waitForFunction(() => !document.getAnimations().length)
      const jump = async i => {
        await groups.nth(i).click()
        await settled()
      }
      assert.equal(await hint.innerText(), t.swipe)
      assert.ok(await hint.isVisible())
      assert.ok(await hint.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
      const ranges = [t.results + ' · 12', t.results + ' · 1', t.directory + ' · 3']
      assert.deepEqual(await groups.allTextContents(), ranges)
      assert.equal(await page.locator('.provider [aria-selected], .provider[aria-current], .active').count(), 0)
      assert.equal(await page.locator('.connect').first().innerText(), '2 ' + t.choices)
      async function pick(id, shot = '') {
        const card = cards.find(c => c.options.some(o => o.id === id))
        await click('provider:' + card.id)
        if (card.options.length > 1) {
          await check('options', shot)
          assert.equal(await page.locator('.options button').count(), card.options.filter(o => o.entry.monitor).length)
          await click(id)
        }
      }
      async function swipe(dx, dy, expected, capture = false) {
        const row = page.locator('.provider').first()
        // Reproduce the implicit capture that touch browsers give the pressed button.
        if (capture) await row.evaluate(node => node.addEventListener('pointerdown',
          e => node.setPointerCapture(e.pointerId), {once:true}))
        const box = await row.boundingBox()
        const x = width / 2 - 25
        const y = box.y + box.height / 2
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(x + dx, y + dy, {steps:6})
        await page.mouse.up()
        await page.waitForFunction(() => !document.getAnimations().length)
        assert.equal(await page.locator('h1').innerText(), t.choose)
        assert.equal(await selected.innerText(), ranges[expected - 1])
      }
      assert.equal(await selected.innerText(), ranges[0])
      if (width === 390) {
        await swipe(110,0,1)
        await swipe(-30,0,1)
        await swipe(-10,22,1)
        await swipe(-120,6,2,true)
        await swipe(120,0,1)
        await page.emulateMedia({reducedMotion:'reduce'})
        await swipe(-120,0,2)
        await swipe(120,0,1)
        await page.emulateMedia({reducedMotion:'no-preference'})
      }
      assert.ok((await names()).includes('OpenRouter'))
      const gridHeight = (await page.locator('.list').boundingBox()).height
      const seen = []
      let actionable = 0
      for (let i = 0; i < ranges.length; i++) {
        if (i) await jump(i)
        assert.equal(await selected.innerText(), ranges[i])
        assert.ok((await names()).length <= 12)
        seen.push(...await names())
        actionable += await page.locator('button.provider').count()
        assert.ok(await pager.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
        assert.ok((await groups.nth(i).boundingBox()).height >= 44)
        assert.ok(await page.locator('.list').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight),
          'Provider choices should fit on screen for ' + width + ' ' + locale + ' ' + i)
        const currentHeight = (await page.locator('.list').boundingBox()).height
        assert.ok(Math.abs(currentHeight - gridHeight) < 2, 'Stable height for ' + width + ' ' + locale + ' ' + i)
        if (i === 1) {
          await page.locator('[aria-pressed=false]').click()
          assert.equal(await hint.innerText(), labels[lang === 'zh' ? 'en' : 'zh'].swipe)
          await page.locator('[aria-pressed=false]').click()
          assert.equal(await selected.innerText(), ranges[i])
        }
      }
      assert.deepEqual(seen, cards.map(card => card.name))
      assert.equal(actionable, 13)
      assert.equal(await page.locator('main > p').innerText(), t.unsupported)
      assert.equal(await page.locator('button.provider').count(), 0)
      await check('choose', 'last-page', false)
      if (width === 390) await swipe(-120,0,ranges.length)
      await search.fill('mini')
      assert.deepEqual(await names(), ['MiniMax','Google Gemini'])
      await search.fill(' OpEnAi ')
      await check('choose', 'search', false)
      assert.ok(await pager.isHidden())
      assert.ok(await hint.isHidden())
      assert.deepEqual(await names(), ['OpenAI'])
      await page.locator('[aria-pressed=false]').click()
      assert.equal(await search.inputValue(), ' OpEnAi ')
      await page.locator('[aria-pressed=false]').click()
      await search.fill('mistral')
      assert.equal(await page.locator('button.provider').count(), 0)
      assert.deepEqual(await names(), ['Mistral'])
      await search.fill('MiniMax M Plan (Global)')
      assert.deepEqual(await names(), ['MiniMax'])
      await click('provider:minimax-cn')
      await check('options', 'minimax-options')
      assert.equal(await page.locator('.options button').first().getAttribute('data-action'), 'minimax-coding-plan')
      await click('back')
      assert.equal(await search.inputValue(), 'MiniMax M Plan (Global)')
      await search.fill('Unknown provider name')
      await check('choose', 'empty', false)
      assert.equal(await page.locator('.empty').innerText(), t.empty)
      assert.ok(await pager.isHidden())
      assert.ok(await hint.isHidden())
      await page.getByRole('button', {name:t.clear}).click()
      assert.equal(await search.inputValue(), '')
      assert.ok(await hint.isVisible())
      await search.fill('sk-example')
      assert.equal(await search.inputValue(), '')
      assert.ok(await search.evaluate(el => !el.dispatchEvent(new Event('paste', {cancelable:true}))))
      await search.fill('open router')
      await search.press('Enter')
      assert.deepEqual(await names(), ['OpenRouter'])
      await pick('openrouter-key', 'openrouter-options')
      assert.ok((await page.locator('h2').innerText()).includes(t.key))
      await click('succeed')
      await click('back')
      assert.ok(await page.locator('[data-action=openrouter]').isDisabled())
      await click('openrouter-key')
      await click('disconnect')
      assert.equal(await search.inputValue(), 'open router')
      await page.getByRole('button', {name:t.clear}).click()
      assert.equal(await selected.innerText(), ranges[0])
      await click('provider:openai-api')
      await check('options', 'openai-options')
      await page.locator('[aria-pressed=false]').click()
      assert.equal(await page.locator('.options button').count(), 2)
      await page.locator('[aria-pressed=false]').click()
      await click('codex')
      await click('back')
      await check('options', '')
      await click('codex')
      await click('succeed')
      await click('back')
      await check('options', 'one-connected')
      await click('openai-api')
      await click('succeed')
      assert.equal(await page.locator('.amount dd').innerText(), t.modelNames)
      await click('back')
      await check('options', 'multiple')
      assert.equal(await page.locator('.active').count(), 2)
      await click('back')
      await check('choose', 'connected-card')
      assert.equal(await page.locator('.count').innerText(), t.active + ' · 2')
      assert.equal((await page.locator('.list').boundingBox()).height, gridHeight)
      assert.equal((await names())[0], 'OpenAI')
      assert.equal(await page.locator('.active').count(), 1)
      await pick('codex')
      await click('disconnect')
      assert.equal(await page.locator('.active').count(), 1)
      await pick('openai-api')
      await click('disconnect')
      const cases = width === 390 ? monitors : monitors.filter(m => ['deepseek','openrouter','minimax-coding-plan'].includes(m.id))
      for (const {id, name, metric} of cases) {
        const shot = step => ['deepseek','openrouter','minimax-coding-plan'].includes(id) ? id + '-' + step : ''
        await search.fill(name)
        await pick(id, id === 'openrouter' ? '' : shot('options'))
        await check('review', shot('review'))
        assert.ok((await page.locator('h2').innerText()).includes(name))
        await click('fail')
        await check('failed', shot('failed'))
        assert.ok(await page.locator('[role=alert]').textContent())
        await click('retry')
        assert.equal(await page.locator('h1').innerText(), t.review)
        await click('succeed')
        await check('connected', shot('connected'))
        const amount = await page.locator('.amount dd').innerText()
        assert.equal(await page.locator('.amount dt').innerText(), isDashScope(id) ? 'Model rate limits' : t[metric])
        assert.ok(amount)
        if (id === 'deepseek') assert.equal(amount, 'CNY 128.40')
        if (id === 'openrouter') assert.equal(amount, 'USD 12.75')
        assert.match(await page.locator('dl').innerText(), /26\.97M/)
        assert.match(await page.locator('dl').innerText(), /America\/North_Dakota\/New_Salem/)
        await page.locator('[aria-pressed=false]').click()
        const other = labels[lang === 'zh' ? 'en' : 'zh']
        assert.equal(await page.locator('h1').innerText(), other.connected)
        assert.equal(await page.locator('.amount dd').innerText(), !isDashScope(id) && metric === 'connectionOnly' ? other.modelNames : amount)
        await page.locator('[aria-pressed=false]').click()
        await click('disconnect')
        await check('choose', shot('removed'))
        assert.equal(await page.locator('dl').count(), 0)
        assert.ok((await page.locator('.notice').innerText()).includes(t.removed))
      }
      await search.fill('DeepSeek API')
      await pick('deepseek')
      await click('succeed')
      await page.reload()
      assert.equal(await page.locator('h1').innerText(), t.choose)
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0,0,''])
      assert.deepEqual(errors, [])
      await page.close()
      console.log(width, height, locale, 'passed')
    }
  }
} finally {
  server.kill()
  await browser.close()
}
