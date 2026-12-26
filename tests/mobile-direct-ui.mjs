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
let reject = false, disabled = true, report = 23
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
  if (url.endsWith('/prepaid/balance')) return Response.json({total:{val:'-1488'}})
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
    const page = await browser.newPage({serviceWorkers:'block',locale:lang,timezoneId:'Asia/Kathmandu'})
    const errors = []
    let refresh = 0
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5000)
    await page.route('**/*',async route=>{
      const request = route.request()
      const {origin:site,pathname:path} = new URL(request.url())
      if (site !== origin) { errors.push('External request');return route.abort() }
      if (path === '/') return route.fulfill({contentType:'text/html',body:html})
      if (path === '/app.js' || path === '/app.css') return route.fulfill({
        contentType:path.endsWith('js')?'text/javascript':'text/css',body:outputFiles.find(f=>f.path.endsWith(path)).text})
      if (['/192.png','/512.png'].includes(path)) return route.fulfill({path:'src/mobile'+path})
      if (path === '/auth/v1/token') return route.fulfill({json:{user:{id:owner},access_token:token,refresh_token:'test',expires_in:3600}})
      if (path === '/rest/v1/rpc/read_monitor') return route.fulfill({json:{owner,now:Date.now(),devices:[]}})
      if (path === '/functions/v1/provider-read') {
        if (disabled) return route.fulfill({status:503,json:{}})
        if (request.postDataJSON().action === 'refresh') refresh++
        const response = await handler(new Request(request.url(),{method:'POST',headers:request.headers(),body:request.postData()}))
        return route.fulfill({status:response.status,json:await response.json()})
      }
      return route.fulfill({status:404})
    })
    const click = selector=>page.locator('.direct '+selector).first().click()
    const open = () => click('>.direct-top button')
    const shot = async name=>{
      for (const [width,height] of [[320,568],[390,844],[940,650],[1250,820]]) {
        await page.setViewportSize({width,height})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll('.direct, .direct dialog[open], .direct article')].every(e=>e.scrollWidth<=e.clientWidth+1)))
        if (shots) await page.screenshot({path:shots+'/'+lang+'-'+width+'-'+name+'.png'})
      }
    }
    await page.goto(origin+'/')
    await page.fill('#auth-email','sample@example.test')
    await page.fill('#auth-password','test-password')
    await page.click('button.primary')
    await page.waitForSelector('.desktop-hint button')
    assert.equal(await page.locator('.desktop-hint a').count(),0)
    await page.click('nav a[href="#quota"]')
    await page.waitForSelector('.desktop-empty')
    assert.equal(await page.locator('.direct').count(),0)
    await shot('closed')
    disabled=false
    await page.goto(origin+'/')
    await page.click('.desktop-hint a[href="#quota"]')
    await page.waitForSelector('.desktop-empty')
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
    await page.waitForSelector('.direct article button:enabled')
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
    const copy=labels[lang==='zh-CN'?'zh':'en']
    const card=page.locator('.direct article').nth(2)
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
    assert.equal(await page.locator('.direct article').count(),2)
    report=23
    await click('article button:last-child')
    assert.equal(await page.locator('.direct progress').count(),0)
    await page.reload()
    await page.waitForSelector('.direct-top')
    assert.equal(await page.locator('.direct article').count(),0)
    assert.deepEqual(errors,[])
    disabled = true
    await page.close()
    console.log(lang,'passed at four sizes')
  }
} finally {
  await browser.close()
}
