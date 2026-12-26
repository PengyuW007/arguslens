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
let reject = false, disabled = true, report = 23, cents = 1488
const handler = providerRead({url:origin,origin,enabled:'go,xai,copilot',anon:config.key,secret:randomBytes(32).toString('base64'),
  app:{client:'example',slug:'sample'}},async url=>{
  if (url === origin+'/auth/v1/user') return Response.json({id:owner})
  if (url.endsWith('/v2/me')) return Response.json({credential:{kind:'personal_key'},permissions:'restricted',
    scopes:reject ? ['models:request'] : ['usage:read']})
  if (url.endsWith('/v1/usage')) {
    const meter = percent=>({status:'ok',percent,resetsAt:new Date(Date.now()+7200000).toISOString()})
    return Response.json({usage:{rolling:meter(25),weekly:meter(38),monthly:meter(90)}})
  }
  if (url.endsWith('/validation')) return Response.json({teamId:team,scopeId:team,scope:'SCOPE_TEAM',
    acls:['team-token:endpoint:ListPrepaidBalanceChanges']})
  if (url.endsWith('/prepaid/balance')) return Response.json({total:{val:String(-cents)}})
  if (url.endsWith('/apps/sample')) return Response.json({client_id:'example',permissions:{plan:'read'}})
  if (url.endsWith('/login/device/code')) return Response.json({user_code:'TEST-ABCD',device_code:'a'.repeat(40),interval:1,expires_in:900})
  if (url.endsWith('/access_token')) return Response.json({access_token:'ghu_'+'h'.repeat(40)})
  if (url.endsWith('/user')) return Response.json({login:'sample'})
  if (url.includes('ai_credit/usage') && typeof report==='string') return new Response(null,{status:Number(report)})
  if (url.includes('ai_credit/usage')) return Response.json({user:'sample',timePeriod:{year:new Date().getUTCFullYear()},
    usageItems:report===null?[]:[{product:'Copilot AI Credits',unitType:'ai-credits',grossQuantity:report}]})
  throw Error('Unexpected upstream')
})

try {
  for (const lang of ['zh-CN','en-US']) {
    cents=1488
    const page = await browser.newPage({serviceWorkers:'block',locale:lang,timezoneId:'Asia/Kathmandu'})
    const errors = []
    let refresh = 0, devices = [], syncError = false, discoveryError = false, expired = false
    let hold, delayed, setup
    const copy=labels[lang==='zh-CN'?'zh':'en']
    const header=page.locator('.reader-refresh')
    const cards=page.locator('.direct article')
    const balance=cards.nth(1).locator('strong')
    const tap=async()=>{
      await header.click()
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
      if (path === '/auth/v1/token') return route.fulfill({json:{user:{id:owner},access_token:token,refresh_token:'test',expires_in:3600}})
      if (path === '/rest/v1/rpc/read_monitor') {
        await hold?.promise
        return route.fulfill(syncError ? {status:503} : {json:{owner,now:Date.now(),devices}})
      }
      if (path === '/functions/v1/provider-read') {
        const body=request.postDataJSON()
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
        if (json.reading?.provider==='go' && body.action==='refresh') {
          if (expired) return route.fulfill({status:410,json:{}})
          await delayed?.promise
        }
        return route.fulfill({status:response.status,json})
      }
      return route.fulfill({status:404})
    })
    const click = selector=>page.locator('.direct '+selector).first().click()
    const open = () => click('>.direct-top button')
    const shot = async name=>{
      for (const [width,height] of [[320,568],[390,844],[940,650],[1250,820]]) {
        await page.setViewportSize({width,height})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          document.querySelector('.al-shell > header').offsetHeight<=70 &&
          [...document.querySelectorAll('.direct, .direct dialog[open], .direct article')].every(e=>e.scrollWidth<=e.clientWidth+1)))
        if (shots) await page.screenshot({path:shots+'/'+lang+'-'+width+'-'+name+'.png'})
      }
    }
    await page.goto(origin+'/')
    await page.fill('#auth-email','sample@example.test')
    await page.fill('#auth-password','test-password')
    await page.click('button.primary')
    await page.waitForSelector('.desktop-hint button')
    assert.equal(await page.locator('.desktop-hint a').count(),1)
    await page.click('nav a[href="#quota"]')
    await page.waitForSelector('.desktop-empty')
    await page.getByText(copy.unavailable).waitFor()
    assert.equal(await page.locator('.direct input').count(),0)
    await shot('closed')
    disabled=false
    for (const [enabled,reason] of [['','providers_disabled'],['go','setup_incomplete']]) {
      setup=providerRead({url:origin,origin,enabled,anon:config.key,secret:'',app:{client:'',slug:''}},async url=>{
        assert.equal(url,origin+'/auth/v1/user')
        return Response.json({id:owner})
      })
      await page.getByRole('button',{name:copy.check,exact:true}).click()
      await page.getByText(copy.errors[reason]).waitFor()
      assert.equal(await page.locator('.direct input, .direct-option').count(),0)
      await shot(reason)
    }
    setup=undefined
    await page.getByRole('button',{name:copy.check,exact:true}).click()
    await page.getByText(copy.add).waitFor()
    await shot('start')
    disabled=true
    await open()
    await page.waitForSelector('.direct [role=alert]')
    assert.equal(await page.locator('.direct-option, .direct input').count(),0)
    await shot('unavailable')
    disabled = false
    await click('dialog > button')
    await page.waitForSelector('.direct-option')
    await shot('choose')
    await click('.direct-option')
    await shot('review')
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
    await click('article button')
    await page.waitForSelector('.direct article[aria-busy=false]')
    assert.equal(refresh,1)
    await page.click('nav a[href="#usage"]')
    await page.waitForSelector('.al-usage')
    await page.click('nav a[href="#quota"]')
    await page.waitForSelector('.direct progress')
    await open()
    await click('.direct-option')
    await page.fill('.direct input','xai-'+'s'.repeat(32))
    await click('dialog .direct-actions button:last-child')
    await page.getByText(/14\.88/).waitFor()
    await open()
    await click('.direct-option')
    await click('dialog .direct-actions button:last-child')
    await page.getByText('TEST-ABCD').waitFor()
    await page.locator('.direct article').nth(2).waitFor()
    await shot('accounts')
    await page.setViewportSize({width:390,height:844})
    await page.locator('.direct article').last().scrollIntoViewIfNeeded()
    if (shots) await page.screenshot({path:shots+'/'+lang+'-390-billing.png'})
    await page.click('.brand-trigger')
    await page.click('.account-open')
    await page.waitForSelector('.profile')
    assert.equal(await page.locator('.direct').count(),0)
    await page.click('.account-close')
    assert.equal(await page.locator('.direct article').count(),3)
    assert.ok(await page.evaluate(()=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage)]
      .some(s=>/oc_sk_|ticket|xai-|ghu_|TEST-ABCD/.test(s))))
    const card=cards.nth(2)
    // No uploads. Automatic desktop checks must never consume provider grants.
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await page.waitForSelector('.reader-refresh[aria-busy=false]')
    assert.equal(refresh,1)
    cents=2255
    await tap()
    assert.equal(refresh,4)
    assert.match(await balance.innerText(),/22\.55/)
    assert.equal(await page.locator('.sync-status').count(),0)

    // Two old snapshots, including the same provider with a different account.
    const device=(platform,age)=>{
      const at=Date.now()-age
      return {platform,device:platform+'-fixture',received:at,payload:{
        collected:at,tasks:[],updates:[],failed:[],meters:[{id:'go',account:platform+'-account',at,
          rows:[{hours:5,value:37,reset:Date.now()+7200000}]}]}}
    }
    devices=[device('Mac',600000),device('Windows',400000)]
    await tap()
    await page.waitForSelector('.sync-status[data-stale=true]')
    const receipt=await page.getAttribute('.sync-status','aria-label')
    assert.equal(await page.locator('.aq-grid article').count(),2)
    assert.equal(await page.locator('.reader-warnings div').count(),2)
    await page.click('.reader-warnings summary')
    await shot('old')
    cents=3355
    await tap()
    assert.match(await balance.innerText(),/33\.55/)
    assert.equal(await page.getAttribute('.sync-status','aria-label'),receipt)
    devices[1]=device('Windows',0)
    await tap()
    assert.equal(await page.locator('.reader-warnings div').count(),1)
    assert.equal(await page.locator('.sync-status time').count(),1)
    await shot('mixed')

    // A slow read must not serialize the other providers or depend on desktop RPC.
    delayed=Promise.withResolvers()
    hold=Promise.withResolvers()
    cents=4455
    await header.click()
    await page.getByText(/44\.55/).waitFor()
    assert.equal(await cards.first().getAttribute('aria-busy'),'true')
    delayed.resolve()
    await page.waitForSelector('.direct article:first-child[aria-busy=false]')
    syncError=true
    hold.resolve()
    await page.waitForSelector('.reader-notice')
    await shot('sync-error')
    report='502'
    cents=5555
    await tap()
    assert.match(await balance.innerText(),/55\.55/)
    await card.getByText(copy.errors[502]).waitFor()
    assert.ok((await card.innerText()).includes(copy.stale))
    report=23
    syncError=false
    devices[0]=device('Mac',0)
    await page.click('nav a[href="#usage"]')
    await page.waitForSelector('.al-usage')
    cents=6688
    await tap()
    await page.click('nav a[href="#quota"]')
    await page.getByText(/66\.88/).waitFor()
    assert.equal(await page.locator('.reader-warnings').count(),0)

    // Failed rediscovery on reconnect cannot drop or gate authorized reads.
    discoveryError=true
    await page.context().setOffline(true)
    await page.waitForSelector('.reader-refresh:disabled')
    await page.context().setOffline(false)
    await page.waitForSelector('.reader-refresh:enabled')
    await page.getByRole('button',{name:copy.check,exact:true}).waitFor()
    cents=7788
    await tap()
    await page.getByText(/77\.88/).waitFor()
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
    await card.getByText(copy.reconnect).waitFor()
    expired=true
    cents=8899
    await tap()
    await cards.first().getByText(copy.errors[410]).waitFor()
    assert.equal(await page.locator('.direct progress').count(),0)
    assert.match(await balance.innerText(),/88\.99/)
    await shot('reauthorize')
    expired=false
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
    syncError=true
    await page.goto(origin+'/')
    await page.waitForSelector('.desktop-read')
    await page.getByText(copy.add).waitFor()
    await shot('initial-error')
    assert.equal(await page.locator('.direct article').count(),0)
    await open()
    await click('.direct-option')
    await page.fill('.direct input',key)
    await click('dialog .direct-actions button:last-child')
    await page.waitForSelector('.direct progress')
    const before=refresh
    await tap()
    assert.equal(refresh,before+1)
    await page.waitForSelector('.desktop-read')
    await page.click('.brand-trigger')
    await page.click('.account-open')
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
