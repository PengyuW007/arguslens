// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// The real mobile bundle talks to the Edge handler. All upstreams are synthetic.
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {readFile,mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {legalDefines} from '../scripts/legal.mjs'
import {labels} from '../src/mobile/direct/labels.ts'
import {providerRead} from '../supabase/functions/provider-read/handler.ts'

const {chromium} = await import(process.env.MOBILE_BROWSER)
const origin = 'http://127.0.0.1:4173'
const config = {url:origin,key:'sb_publishable_mock',providers:[]}
const {outputFiles} = await build({
  entryPoints:['src/mobile/index.tsx'], bundle:true, jsx:'automatic', outfile:'app.js', write:false,
  define:{...legalDefines(), MOBILE_AUTH:JSON.stringify(config), SERVICE:JSON.stringify(origin),
    PUBLIC_KEY:JSON.stringify(config.key)}
})
const html = (await readFile('src/mobile/index.html','utf8')).replace('SERVICE',origin)
const browser = await chromium.launch({channel:'chrome'})
const shots = process.env.SHOTS
if (shots) await mkdir(shots,{recursive:true})
const owner = randomUUID(), team = randomUUID(), session_id = randomUUID()
const token = 'mock.'+Buffer.from(JSON.stringify({session_id,sub:owner})).toString('base64url')+'.sample'
const key = 'oc_sk_'+'t'.repeat(32)
function device(platform,age,id='go') {
  const at=Date.now()-age
  return {platform,device:platform+'-fixture',received:at,payload:{
    collected:at,tasks:[],updates:[],failed:[],meters:[{id,account:platform+'-account',at,
      rows:[{hours:5,value:37,reset:Date.now()+7200000}]}]}}
}
let spent = 25, reject = false, disabled = true, report = 23, cents = 1488, expireGo=false
const proxy={url:origin,origin,enabled:'go,xai,copilot',anon:config.key,secret:randomBytes(32).toString('base64'),
  app:{client:'example',slug:'sample'}}
const handler = providerRead(proxy,async url=>{
  if (url === origin+'/auth/v1/user') return Response.json({id:owner})
  if (url.endsWith('/v2/me')) return Response.json({credential:{kind:'personal_key'},permissions:'restricted',
    scopes:reject ? ['models:request'] : ['usage:read']})
  if (url.endsWith('/v1/usage')) {
    const meter = percent=>({status:'ok',percent,resetsAt:new Date(Date.now()+7200000).toISOString()})
    return Response.json({usage:{rolling:meter(spent),weekly:meter(38),monthly:meter(90)}})
  }
  if (url.endsWith('/validation')) return Response.json({teamId:team,scopeId:team,scope:'SCOPE_TEAM',
    acls:['team-token:endpoint:ListPrepaidBalanceChanges']})
  if (url.endsWith('/prepaid/balance')) return Response.json({total:{val:String(-cents)}})
  if (url.endsWith('/apps/sample')) return Response.json({client_id:'example',permissions:{plan:'read'}})
  if (url.endsWith('/login/device/code')) return Response.json({user_code:'TEST-ABCD',device_code:'a'.repeat(40),interval:1,expires_in:900})
  if (url.endsWith('/access_token')) return Response.json({access_token:'ghu_'+'h'.repeat(40)})
  if (url.endsWith('/user')) return Response.json({id:123,login:'sample'})
  if (url.includes('ai_credit/usage') && typeof report==='string') return new Response(null,{status:Number(report)})
  if (url.includes('ai_credit/usage')) return Response.json({user:'sample',timePeriod:{year:new Date().getUTCFullYear()},
    usageItems:report===null?[]:[{product:'Copilot AI Credits',unitType:'ai-credits',grossQuantity:report}]})
  throw Error('Unexpected upstream')
})

try {
  for (const lang of ['zh-CN','en-US']) {
    spent=25
    cents=1488
    const page = await browser.newPage({serviceWorkers:'block',locale:lang,timezoneId:'Asia/Kathmandu'})
    const errors = []
    let discovery=0
    let refresh = 0, devices = [], syncError = false, discoveryError = false
    let hold, delayed, setup, refreshGate, olderGo=false
    const initialList=Promise.withResolvers()
    const copy=labels[lang==='zh-CN'?'zh':'en']
    const header=page.locator('.reader-refresh')
    const top=page.locator('.direct > .direct-top')
    const help=page.locator('.direct-help')
    const cards=page.locator('.direct article')
    const balance=cards.nth(1).locator('strong')
    const tap=async()=>{
      // Fast mock responses can finish before Playwright sees the busy state.
      // Hold this refresh until it starts so the old idle button cannot satisfy the wait.
      await page.waitForSelector('.reader-refresh[aria-busy=false]')
      refreshGate=Promise.withResolvers()
      try {
        await header.click()
        await page.waitForSelector('.reader-refresh[aria-busy=true]')
      } finally {
        refreshGate.resolve()
        refreshGate=undefined
      }
      await page.waitForSelector('.reader-refresh[aria-busy=false]')
    }
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5000)
    await page.route('**/*',async route=>{
      const request = route.request()
      const {origin:site,pathname:path} = new URL(request.url())
      if (site !== origin) { errors.push('External request');return route.abort() }
      if (path === '/') return route.fulfill({contentType:'text/html',body:html})
      if (path === '/app.js' || path === '/app.css') return route.fulfill({
        contentType:path.endsWith('js')?'text/javascript':'text/css',body:outputFiles.find(f=>f.path.endsWith(path.slice(1))).text})
      if (['/192.png','/512.png'].includes(path)) return route.fulfill({path:'src/mobile'+path})
      if (path === '/auth/v1/token') return route.fulfill({json:{user:{id:owner,email:'sample@example.test'},access_token:token,refresh_token:'test',expires_in:3600}})
      if (path === '/rest/v1/rpc/read_monitor') {
        await refreshGate?.promise
        await hold?.promise
        return route.fulfill(syncError ? {status:503} : {json:{owner,now:Date.now(),devices}})
      }
      if (path === '/functions/v1/provider-read') {
        await refreshGate?.promise
        const body=request.postDataJSON()
        if (body.action==='available') {
          discovery++
          await initialList.promise
        }
        if (setup) {
          const response=await setup(new Request(request.url(),{method:'POST',headers:request.headers(),body:request.postData()}))
          return route.fulfill({status:response.status,json:await response.json()})
        }
        if (disabled || discoveryError && body.action==='available') return route.fulfill({status:503,json:{}})
        if (body.action === 'refresh') {
          assert.deepEqual(Object.keys(body).sort(),['action','ticket'])
          refresh++
        }
        const response = await handler(new Request(request.url(),{method:'POST',headers:request.headers(),body:request.postData()}))
        const json=await response.json()
        // A tab that has just returned from suspension can hold an older observation.
        if (json.reading?.provider==='go') {
          json.until-=120000
          if (olderGo && body.action==='connect') json.at-=61000
        }
        if (json.reading?.provider==='go' && body.action==='refresh') {
          if (expireGo) return route.fulfill({status:410,json:{}})
          await delayed?.promise
        }
        return route.fulfill({status:response.status,json})
      }
      return route.fulfill({status:404})
    })
    const profile=async()=>{
      await page.click('.brand-trigger')
      await page.click('.account-open')
      await page.waitForSelector('.profile-providers button')
    }
    const manage=async()=>{
      await profile()
      await page.click('.profile-providers button')
      await page.waitForSelector('.direct')
      assert.equal(await page.locator('nav,.aq,.desktop-empty').count(),0)
    }
    const leave=async()=>{
      await page.click('.account-back')
      await page.click('.account-close')
      await page.waitForSelector('nav')
      assert.equal(await page.locator('.direct').count(),0)
    }
    const click = selector=>page.locator('.direct '+selector).first().click()
    const open = () => click('>.direct-top button')
    const shot = async name=>{
      for (const [width,height] of [[320,568],[390,844],[940,650],[1250,820]]) {
        await page.setViewportSize({width,height})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          (document.querySelector('.profile') || document.querySelector('.al-shell > header').offsetHeight<=70) &&
          [...document.querySelectorAll('.direct, .direct dialog[open], .direct article')].every(e=>e.scrollWidth<=e.clientWidth+1)))
        if (!await page.locator('dialog[open]').count()) await page.evaluate(()=>window.scrollTo(0,0))
        if (shots) await page.screenshot({path:shots+'/'+lang+'-'+width+'-'+name+'.png'})
      }
    }
    await page.goto(origin+'/')
    await page.fill('#auth-email','sample@example.test')
    await page.fill('#auth-password','test-password')
    await page.click('button.primary')
    await page.waitForSelector('nav a[href="#quota"][aria-current]')
    await page.waitForSelector('.aq .desktop-empty button')
    assert.equal(await page.locator('.direct').count(),0)
    await tap()
    await profile()
    assert.equal(discovery,0)
    assert.equal(refresh,0)
    assert.equal(await page.locator('.profile-connection').evaluate(e=>e.open),false)
    await shot('manage-accounts')
    await page.click('.profile-providers button')
    await top.getByText(copy.checking).waitFor()
    assert.equal(await top.locator('button').count(),0)
    assert.equal(await header.isDisabled(),true)
    initialList.resolve()
    await page.waitForSelector('.direct-top button:enabled')
    assert.equal(await page.locator('.desktop-empty').count(),0)
    await page.getByText(copy.unavailable).waitFor()
    assert.equal(await page.locator('.direct input').count(),0)
    await shot('closed')
    assert.equal(await help.count(),0)
    assert.equal(await page.locator('.direct a, .direct input, .direct-option').count(),0)
    disabled=false
    for (const [enabled,reason] of [['go','setup_incomplete'],['','providers_disabled']]) {
      setup=providerRead({url:origin,origin,enabled,anon:config.key,secret:'',app:{client:'',slug:''}},async url=>{
        assert.equal(url,origin+'/auth/v1/user')
        return Response.json({id:owner})
      })
      await page.getByRole('button',{name:copy.check,exact:true}).click()
      await top.getByText(copy.errors[reason]).waitFor()
      assert.equal(await page.locator('.direct input, .direct-option').count(),0)
      assert.equal(await top.locator('button').count(),reason==='providers_disabled'?0:1)
      await shot(reason)
    }
    // Desktop-only Codex stays historical even when mobile discovery has no matches.
    await leave()
    const beforeDesktop=discovery
    devices=[device('Mac',600000,'codex')]
    await tap()
    const codex=page.locator('.aq-grid article[data-provider=Codex]')
    await codex.locator('meter[value="37"]').waitFor()
    await page.locator('.aq > .aq-history').waitFor()
    await shot('codex-history')
    assert.equal(discovery,beforeDesktop)
    await manage()
    await top.getByText(copy.errors.providers_disabled).waitFor()
    assert.equal(await help.count(),0)
    await shot('desktop-only')
    setup=()=>Response.json({owner,providers:[]})
    await tap()
    await top.getByText(copy.empty).waitFor()
    assert.equal(await help.count(),0)
    assert.equal(await top.locator('button').count(),0)
    assert.equal(await codex.count(),0)
    setup=()=>Response.json({},{status:401})
    await tap()
    await top.getByText(copy.errors[401]).waitFor()
    assert.equal(await top.locator('button').count(),0)
    await page.context().setOffline(true)
    await top.getByText(copy.offline).waitFor()
    assert.equal(await top.locator('button').count(),0)
    setup=()=>Response.json({owner,providers:['xai','other']})
    await page.context().setOffline(false)
    await help.locator('summary').click()
    await help.getByText(copy.enabled).waitFor()
    assert.deepEqual(await help.locator('bdi').allTextContents(),['xAI'])
    assert.equal(await page.locator('.direct-first button').count(),1)
    await shot('one-provider')
    await page.click('.direct summary')
    // The authorization dialog independently checks for a changed list.
    setup=()=>Response.json({owner,providers:[]})
    await click('.direct-first button')
    await page.locator('dialog').getByText(copy.empty).waitFor()
    assert.equal(await page.locator('dialog .direct-option, dialog input, dialog > button').count(),0)
    await page.keyboard.press('Escape')
    await top.getByText(copy.empty).waitFor()
    assert.equal(await help.count(),0)
    setup=undefined
    await tap()
    await page.waitForSelector('.direct-first button:enabled')
    await page.click('.direct summary')
    await page.getByText(copy.scope).waitFor()
    assert.deepEqual(await help.locator('bdi').allTextContents(),['OpenCode Go','xAI','GitHub Copilot'])
    assert.doesNotMatch(await help.textContent(),/Codex|Gemini|Google AI/)
    await shot('available-providers')
    assert.match(await page.locator('.direct-first').textContent(),/OpenCode Go.*xAI.*GitHub Copilot/)
    await page.click('.direct summary')
    await shot('start')
    await leave()
    await page.click('nav a[href="#usage"]')
    await manage()
    await page.waitForSelector('.direct-first button:enabled')
    assert.equal(new URL(page.url()).hash,'#usage')
    assert.equal(refresh,0)
    disabled=true
    await click('.direct-first button')
    await page.waitForSelector('.direct [role=alert]')
    assert.equal(await page.locator('dialog .direct-option, .direct input').count(),0)
    await shot('unavailable')
    disabled = false
    await click('dialog > button')
    await page.waitForSelector('dialog .direct-option')
    await shot('choose')
    await click('dialog .direct-option')
    await shot('review')
    await page.locator('dialog').getByText(copy.automatic).waitFor()
    await page.fill('.direct input','invalid')
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct [role=alert]')
    assert.equal(await page.inputValue('.direct input'),'')
    reject = true
    await page.fill('.direct input',key)
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct [role=alert]')
    assert.equal(await page.inputValue('.direct input'),'')
    await shot('denied')
    reject = false
    await page.fill('.direct input',key)
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct progress')
    assert.deepEqual(await cards.first().locator('progress').evaluateAll(meters =>
      meters.map(meter=>meter.getAttribute('aria-valuetext'))), ['75%','62%','10%'])
    await click('article button')
    await page.waitForSelector('.direct article[aria-busy=false]')
    assert.equal(refresh,1)
    await leave()
    await page.waitForSelector('nav a[href="#usage"][aria-current]')
    const checks=discovery
    await page.click('nav a[href="#quota"]')
    await codex.waitFor()
    devices=[]
    await tap()
    await page.waitForSelector('.desktop-empty button')
    assert.equal(discovery,checks)
    assert.equal(refresh,1)
    await manage()
    await page.waitForSelector('.direct article[aria-busy=false] progress')
    await page.waitForSelector('.direct > .direct-top button:enabled')
    assert.equal(refresh,1)
    // A hidden connection waits for the account screen even after network recovery.
    await leave()
    const beforeRecovery=discovery
    await page.context().setOffline(true)
    await page.waitForSelector('.desktop-read')
    await page.context().setOffline(false)
    await page.waitForSelector('.desktop-empty button')
    assert.equal(discovery,beforeRecovery)
    assert.equal(refresh,1)
    spent=31
    await manage()
    await page.waitForSelector('.direct article[aria-busy=false] progress[value="69"]')
    assert.equal(refresh,2)
    spent=25
    await open()
    await click('dialog .direct-option')
    await page.fill('.direct input','xai-'+'s'.repeat(32))
    await click('dialog .direct-actions button:last-child')
    await page.getByText(/14\.88/).waitFor()
    await open()
    await click('dialog .direct-option')
    await click('dialog .direct-actions button:last-child')
    await page.getByText('TEST-ABCD').waitFor()
    await page.locator('.direct article').nth(2).waitFor()
    assert.equal(await cards.getByText(copy.expires,{exact:false}).count(),3)
    await shot('accounts')
    await page.setViewportSize({width:390,height:844})
    await page.locator('.direct article').last().scrollIntoViewIfNeeded()
    if (shots) await page.screenshot({path:shots+'/'+lang+'-390-billing.png'})
    await page.click('.account-back')
    await page.waitForSelector('.profile')
    assert.equal(await page.locator('.direct').count(),0)
    await page.click('.profile-providers button')
    await page.waitForSelector('.direct article:nth-child(3)')
    assert.equal(await page.locator('.direct article').count(),3)
    assert.ok(await page.evaluate(()=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage)]
      .some(s=>/oc_sk_|ticket|xai-|ghu_|TEST-ABCD/.test(s))))
    const card=cards.nth(2)
    // A recently checked account needs no additional foreground read.
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await page.waitForSelector('.reader-refresh[aria-busy=false]')
    assert.equal(refresh,2)
    cents=2255
    await tap()
    assert.equal(refresh,5)
    assert.match(await balance.innerText(),/22\.55/)
    assert.equal(await page.locator('.sync-status').count(),0)

    // Desktop refreshes leave the three phone readings alone.
    await leave()
    const beforeNavigation=discovery
    devices=[device('Mac',600000),device('Windows',400000)]
    await tap()
    await page.waitForSelector('.aq-grid article:nth-child(2)')
    assert.equal(await page.locator('.sync-status, .reader-warnings').count(),0)
    const desktop=page.locator('.aq-grid meter')
    assert.deepEqual(await desktop.evaluateAll(list=>list.map(m=>m.value)),[37,37])
    assert.equal(await cards.count(),0)
    const history=await page.locator('.aq > .aq-history').innerText()
    await page.locator('.aq-grid').scrollIntoViewIfNeeded()
    await shot('old')
    await page.click('.brand-trigger')
    await page.click('.account-open')
    await page.waitForSelector('.dg-device:nth-child(2)')
    assert.match(await page.locator('.profile-providers').innerText(),/OpenCode Go.*xAI.*GitHub Copilot/)
    await shot('profile')
    await page.click('.account-close')
    await page.click('nav a[href="#usage"]')
    await page.waitForSelector('.sync-status[data-stale=true]')
    const receipt=await page.getAttribute('.sync-status','aria-label')
    assert.equal(await page.locator('.reader-warnings div').count(),2)
    await page.click('.reader-warnings summary')
    await shot('tasks')
    await page.click('nav a[href="#quota"]')
    await page.waitForSelector('.reader-refresh[aria-busy=false]')
    assert.equal(refresh,5)
    assert.equal(discovery,beforeNavigation)
    await manage()
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'75')
    spent=43
    cents=3355
    await tap()
    assert.match(await balance.innerText(),/33\.55/)
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'57')
    await leave()
    assert.deepEqual(await desktop.evaluateAll(list=>list.map(m=>m.value)),[37,37])
    assert.equal(await page.locator('.aq > .aq-history').innerText(),history)
    await page.click('nav a[href="#usage"]')
    assert.equal(await page.getAttribute('.sync-status','aria-label'),receipt)
    devices[1]=device('Windows',0)
    await tap()
    // Verify the new desktop receipt before counting the remaining warnings.
    await page.locator(`.sync-status time[datetime="${new Date(devices[1].received).toISOString()}"]`).waitFor()
    assert.equal(await page.locator('.reader-warnings div').count(),1)
    assert.equal(await page.locator('.sync-status time').count(),1)
    await page.click('nav a[href="#quota"]')
    await page.waitForSelector('.reader-refresh[aria-busy=false]')
    await page.locator('.aq-grid').scrollIntoViewIfNeeded()
    await shot('mixed')
    await manage()

    // A slow read must not serialize the other providers or depend on desktop RPC.
    delayed=Promise.withResolvers()
    hold=Promise.withResolvers()
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    cents=4455
    await header.click()
    await page.getByText(/44\.55/).waitFor()
    assert.equal(await header.isEnabled(),true)
    cents=4477
    await header.click()
    await page.getByText(/44\.77/).waitFor()
    assert.equal(await cards.first().getAttribute('aria-busy'),'true')
    delayed.resolve()
    await page.waitForSelector('.direct article:first-child[aria-busy=false]')
    assert.equal(await header.getAttribute('aria-busy'),'false')
    cents=4599
    await tap()
    await page.getByText(/45\.99/).waitFor()
    syncError=true
    hold.resolve()
    await leave()
    await page.waitForSelector('.reader-notice')
    await page.locator('.reader-notice').scrollIntoViewIfNeeded()
    await shot('sync-error')
    await manage()
    report='502'
    cents=5555
    await tap()
    assert.match(await balance.innerText(),/55\.55/)
    await card.getByText(copy.errors[502]).waitFor()
    assert.ok((await card.innerText()).includes(copy.stale))
    report=23
    syncError=false
    devices[0]=device('Mac',0)
    await leave()
    await page.click('nav a[href="#usage"]')
    await page.waitForSelector('.al-usage')
    cents=6688
    const beforeUsage=refresh
    await tap()
    await page.locator(`.sync-status time[datetime="${new Date(devices[0].received).toISOString()}"]`).waitFor()
    assert.equal(refresh,beforeUsage)
    await page.click('nav a[href="#quota"]')
    assert.equal(await page.locator('.reader-warnings').count(),0)
    await manage()
    await tap()
    await page.getByText(/66\.88/).waitFor()

    // Failed rediscovery on reconnect cannot drop or gate authorized reads.
    discoveryError=true
    const beforeOffline=refresh
    await page.context().setOffline(true)
    await page.waitForSelector('.reader-refresh:disabled')
    await cards.nth(1).getByText(copy.stale,{exact:false}).waitFor()
    await shot('offline')
    hold=Promise.withResolvers()
    delayed=Promise.withResolvers()
    cents=7788
    await page.context().setOffline(false)
    await page.getByText(/77\.88/).waitFor()
    await page.getByRole('button',{name:copy.check,exact:true}).waitFor()
    assert.equal(refresh,beforeOffline+3)
    assert.equal(await cards.first().getAttribute('data-historical'),'true')
    assert.equal(await cards.first().getAttribute('aria-busy'),'true')
    assert.equal(await cards.nth(1).getAttribute('data-historical'),'false')
    await page.locator('.direct-top').getByText(copy.active).waitFor()
    assert.equal(await page.locator('.reader-notice').count(),0)
    delayed.resolve()
    await page.waitForSelector('.direct article:first-child[data-historical=false]')
    assert.equal(await page.locator('.reader-refresh').getAttribute('aria-busy'),'false')
    hold.resolve()
    discoveryError=false
    await page.getByRole('button',{name:copy.check,exact:true}).click()
    await page.getByRole('button',{name:copy.check,exact:true}).waitFor({state:'hidden'})
    disabled=true
    await tap()
    assert.equal(await cards.locator('[role=alert]').count(),3)
    assert.match(await balance.innerText(),/77\.88/)
    disabled=false
    cents=7799
    await tap()
    assert.match(await balance.innerText(),/77\.99/)
    assert.equal(await cards.locator('[role=alert]').count(),0)
    const refreshCopilot=async value=>{
      report=value
      await card.locator('button').first().click()
    }
    await refreshCopilot(null)
    await card.getByText(copy.noUsage,{exact:true}).waitFor()
    assert.equal(await card.locator('strong').innerText(),copy.noUsage)
    await shot('empty')
    await refreshCopilot(0)
    await card.getByText('0',{exact:true}).waitFor()
    await refreshCopilot('502')
    await page.getByText(copy.errors[502],{exact:true}).waitFor()
    await refreshCopilot('403')
    await page.getByText(copy.errors[403],{exact:true}).waitFor()
    assert.equal(await card.locator('strong').count(),0)
    assert.equal(await card.getByText(copy.source).count(),0)
    await card.getByText(copy.reconnect).waitFor()
    expireGo=true
    cents=8899
    await tap()
    await cards.first().getByText(copy.errors[410]).waitFor()
    assert.equal(await cards.first().getByRole('button',{name:copy.reconnect,exact:true}).isEnabled(),true)
    assert.equal(await top.locator('button').count(),0)
    assert.equal(await page.locator('.direct progress').count(),0)
    assert.match(await balance.innerText(),/88\.99/)
    await shot('reauthorize')
    expireGo=false
    await cards.first().getByRole('button',{name:copy.reconnect,exact:true}).click()
    await page.fill('.direct input',key)
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct progress')
    report=23
    delayed=Promise.withResolvers()
    await click('article button')
    await page.waitForSelector('.direct article[aria-busy=true]')
    await click('article button:last-child')
    delayed.resolve()
    assert.equal(await page.locator('.direct progress').count(),0)
    // The very first desktop request hangs. No provider grants survive a reload.
    hold=Promise.withResolvers()
    syncError=true
    await page.goto(origin+'/')
    await page.waitForSelector('.desktop-read')
    await manage()
    await page.waitForSelector('.direct-first button:enabled')
    await shot('initial-pending')
    assert.equal(await page.locator('.reader-notice,.desktop-empty').count(),0)
    assert.equal(await page.locator('.direct article').count(),0)
    olderGo=true
    await click('.direct-first button')
    await page.fill('.direct input',key)
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct progress')
    olderGo=false
    assert.equal(await cards.first().getAttribute('data-historical'),'true')
    const beforeResume=refresh
    spent=54
    await page.evaluate(()=>{
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('pageshow'))
    })
    await page.waitForSelector('.direct article[data-historical=false] progress[value="46"]')
    assert.equal(refresh,beforeResume+1)
    const before=refresh
    spent=59
    await tap()
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'41')
    await shot('independent')
    await leave()
    spent=63
    assert.equal(refresh,before+1)
    hold.resolve()
    await page.waitForSelector('.desktop-read')
    await page.waitForSelector('.reader-refresh:enabled')
    await shot('initial-error')
    await manage()
    await tap()
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'37')
    assert.equal(refresh,before+2)
    spent=66
    await tap()
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'34')
    await leave()
    syncError=false
    devices=[{platform:'Mac',device:'broken',received:Date.now(),payload:{}}]
    await tap()
    await page.waitForSelector('.reader-notice')
    assert.equal(await page.locator('.aq-grid').count(),0)
    // Desktop setup and failed checks remain visible even with a phone grant.
    devices=[device('Mac',0)]
    devices[0].payload.meters=[]
    await tap()
    await page.waitForSelector('.aq .desktop-empty')
    assert.equal(await page.locator('.desktop-empty button').count(),0)
    // A failed Go check on a different account cannot invalidate phone data.
    // Keep the desktop-only provider visible with its actual last reading.
    devices=[device('Mac',600000),device('Windows',600000,'codex')]
    devices[0].payload.failed=['go']
    spent=18
    await tap()
    await page.waitForSelector('.aq-grid article[data-provider=Codex]')
    assert.equal(await cards.count(),0)
    assert.equal(await page.locator('.direct [role=alert], .sync-status').count(),0)
    assert.deepEqual(await desktop.evaluateAll(list=>list.map(m=>m.value)),[37,37])
    await page.locator('.aq .reader-warnings summary').click()
    assert.match(await page.locator('.aq .reader-warnings').innerText(),/OpenCode Go/)
    assert.doesNotMatch(await page.locator('body').innerText(),/Refresh this account on the desktop|not synced|may be off|\u672a\u540c\u6b65|\u5f00\u673a/i)
    await page.evaluate(()=>window.scrollTo(0,0))
    await shot('independent-mixed')
    await manage()
    await tap()
    await cards.first().locator('progress[value="82"]').waitFor()
    assert.equal(await cards.first().getAttribute('data-historical'),'false')
    await leave()
    spent=71
    devices=[device('Mac',0),device('Windows',600000)]
    await tap()
    await page.waitForSelector('.aq-grid article:nth-child(2)')
    await page.locator('.aq-grid article[data-provider=Codex]').waitFor({state:'detached'})
    assert.equal(await page.locator('.aq-grid .aq-history').count(),1)
    await shot('restored')
    await manage()
    await tap()
    assert.equal(await cards.first().locator('progress').first().getAttribute('value'),'29')
    // A confirmed withdrawal clears access. A generic outage above kept history.
    setup=providerRead({...proxy,enabled:''},url=>{
      assert.equal(url,origin+'/auth/v1/user')
      return Response.json({id:owner})
    })
    await tap()
    await top.getByText(copy.errors.providers_disabled).waitFor()
    await cards.first().getByText(copy.errors.provider_unavailable).waitFor()
    assert.equal(await top.locator('button').count(),0)
    assert.equal(await cards.first().locator('progress').count(),0)
    assert.equal(await cards.first().getByText(copy.source).count(),0)
    assert.equal(await cards.first().getByText(copy.refresh).count(),0)
    await shot('withdrawn')
    setup=undefined
    await cards.first().getByRole('button',{name:copy.check,exact:true}).click()
    await cards.first().getByRole('button',{name:copy.reconnect,exact:true}).click()
    await page.waitForSelector('.direct input')
    assert.equal(await page.locator('.direct input').inputValue(),'')
    assert.equal(await page.locator('.direct progress').count(),0)
    await page.keyboard.press('Escape')
    await page.click('.account-back')
    await page.click('.profile-exit')
    await page.click('.profile-actions button:last-child')
    await page.waitForSelector('#auth-email')
    assert.equal(await cards.count(),0)
    assert.deepEqual(errors,[])
    disabled = true
    await page.close()
    console.log(lang,'passed at four sizes')
  }
} finally {
  await browser.close()
}
