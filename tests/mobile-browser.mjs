// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash} from 'node:crypto'
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {basename} from 'node:path'
// Run from desktop-local with a disposable service pair and the local preview.
import assert from 'node:assert/strict'

async function checkCustomRanges(page, year) {
  const trigger=page.locator('.time-trigger')
  const pair=trigger.locator('.time-pair')
  const dates=pair.locator('time')
  async function apply(start,end) {
    await trigger.click()
    const fields=page.locator('.time-custom input')
    await fields.first().fill(start)
    await fields.last().fill(end)
    await page.locator('.time-dialog [type=submit]').click()
  }
  await apply((year-1)+'-12-31',year+'-01-01')
  await pair.waitFor()
  assert.deepEqual(await dates.allTextContents(),[(year-1)+'/12/31',year+'/01/01'])
  assert.ok(await dates.evaluateAll(([start,end])=>start.offsetTop<end.offsetTop))
  assert.ok(await trigger.evaluate(button=>{
    const bar=button.closest('.monitor-toolbar')
    const text=button.querySelector('.time-dates')
    return text.scrollWidth<=text.clientWidth && bar.scrollWidth<=bar.clientWidth &&
      button.offsetTop===bar.querySelector('h1').offsetTop && button.offsetHeight>=44
  }),'Cross-year dates must fit inside the calendar button')

  // The same selection should reflow in both directions without reopening the picker.
  await apply((year-1)+'-10-20',(year-1)+'-12-31')
  const original=page.viewportSize()
  await page.setViewportSize({width:320,height:640})
  await pair.waitFor()
  await page.setViewportSize({width:940,height:650})
  await trigger.locator('.time-inline').waitFor()
  assert.equal(await trigger.innerText(),(year-1)+'/10/20–'+(year-1)+'/12/31')
  await page.setViewportSize({width:320,height:640})
  await pair.waitFor()
  assert.deepEqual(await dates.allTextContents(),[(year-1)+'/10/20',(year-1)+'/12/31'])
  await page.setViewportSize(original)
}

async function checkTimeDismissal(page) {
  const trigger = page.locator('.time-trigger')
  const current = await trigger.innerText()
  const dialog = page.locator('.time-dialog')
  const start = dialog.locator('input').first()
  const custom = dialog.locator('[aria-expanded]')
  assert.equal(await page.locator('.au-dates, .intel-summary time').count(),0)
  await trigger.click()
  assert.equal(await dialog.locator('.time-context bdi').innerText(),'UTC')
  await custom.click()
  const bounds = await dialog.boundingBox()
  for (const input of await dialog.locator('input').all()) {
    const box = await input.boundingBox()
    assert.ok(box.x >= bounds.x + 16 && box.x + box.width <= bounds.x + bounds.width - 16)
    assert.ok(await input.evaluate(node => node.scrollWidth <= node.clientWidth))
  }
  const original = await start.inputValue()
  await start.fill('')
  assert.ok(await dialog.locator('[type=submit]').isDisabled())
  await dialog.getByRole('button', {name:'Close', exact:true}).click()
  assert.ok(await trigger.evaluate(node => node === document.activeElement))
  assert.equal(await trigger.innerText(), current)
  await trigger.click()
  await custom.click()
  assert.equal(await start.inputValue(), original)
  await page.goBack()
  await dialog.waitFor({state:'hidden'})
  assert.equal(await trigger.innerText(), current)
}

export async function check(first,other,empty,email,password){
 const {chromium}=await import(process.env.MOBILE_BROWSER)
 const origin='http://127.0.0.1:49371'
 const bundle=await build({entryPoints:['tests/mobile-reader.tsx'],bundle:true,write:false,
   outfile:'app.js',jsx:'automatic',define:{SERVICE:JSON.stringify(origin),PUBLIC_KEY:'"sb_publishable_local"'}})
 let integrated=true
 const requests=[]
 // This fixture changes the origin and substitutes a reader bundle. Match its actual bytes.
 async function asset(file){
   const data=integrated?await readFile('out/mobile/'+file):bundle.outputFiles.find(f=>basename(f.path)===file)?.text??await readFile('out/mobile/'+file)
   if(file.endsWith('png'))return data
   let body=data.toString().replaceAll('https://local.supabase.co',origin)
   if(file==='sw.js'){
     const digest=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64')
     for(const name of ['index.html','app.js','app.css']){
       body=body.replace(digest(await readFile('out/mobile/'+name)),digest(await asset(name)))
     }
   }
   return body
 }
 const server=createServer(async(req,res)=>{
   const path=req.url.split('?')[0]
   if(integrated&&path.startsWith('/auth/v1/')&&req.method==='POST'){
     const parts=[]
     for await(const part of req)parts.push(part)
     const result=await fetch('http://127.0.0.1:48926'+req.url.slice(8),{
       method:'POST',headers:{'Content-Type':'application/json',authorization:req.headers.authorization??''},
       body:Buffer.concat(parts)})
     res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(await result.text())
     return
   }
   // Public news is a separate, anonymous GET even when a desktop session has expired.
   if(path==='/rest/v1/rpc/read_public_intelligence'){
     assert.equal(req.method,'GET')
     assert.equal(req.headers.authorization,undefined)
     assert.equal(req.headers.cookie,undefined)
     return res.writeHead(503).end()
   }
   if(path.startsWith('/auth/')||path.startsWith('/rest/')||path.startsWith('/functions/')){
     requests.push([req.method,req.url])
     if(req.method!=='GET'||path!=='/rest/v1/rpc/read_monitor')return res.writeHead(405).end()
     const result=await fetch('http://127.0.0.1:48927/rpc/read_monitor',{
       headers:{authorization:req.headers.authorization??''}})
     res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(await result.text())
     return
   }
   const file=path==='/'?'index.html':path.slice(1)
   const type=({'version.json':'application/json','app.js':'text/javascript','sw.js':'text/javascript','index.html':'text/html','app.css':'text/css',
     '192.png':'image/png','512.png':'image/png','maskable.png':'image/png','manifest.webmanifest':'application/manifest+json'})[file]
   if(!type)return res.writeHead(404).end()
   res.writeHead(200,{'Content-Type':type}).end(await asset(file))
 })
 assert.ok((await readFile('out/mobile/index.html','utf8')).includes("connect-src 'self' https://local.supabase.co;"))
 await new Promise(resolve=>server.listen(49371,'127.0.0.1',resolve))
 const browser=await chromium.launch({channel:'chrome'})
 try{
   const live=await browser.newContext({locale:'en-US',timezoneId:'UTC',viewport:{width:390,height:844}})
   const ui=await live.newPage()
   ui.setDefaultTimeout(7000)
   await ui.goto(origin)
   await ui.locator('#auth-email').fill(email)
   await ui.locator('#auth-password').fill(password)
   await ui.locator('button.primary').click()
   await ui.locator('.aq-grid').waitFor()
   await ui.reload()
   await ui.locator('.aq-grid').waitFor()
   for(const width of [320,390,940,1250]){
     await ui.setViewportSize({width,height:820})
     for(const [link,selector] of [['Usage','tbody'],['Intelligence','.intel-grid'],['Quotas','.aq-grid']]){
       await ui.getByRole('link',{name:link}).click()
       await ui.locator(selector).first().waitFor()
       assert.ok(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),link+' '+width)
     }
   }
   await ui.locator('.brand-trigger').click()
   await ui.locator('.account-open').click()
   await ui.locator('.profile-exit').click()
   await ui.locator('.profile-actions button:last-child').click()
   await ui.locator('#auth-email').waitFor()
   assert.equal(await ui.evaluate(()=>sessionStorage.length),0)
   await live.close()
   console.log('Integrated sign-in, restore, three pages and logout passed')
   integrated=false
   requests.length=0
   const context=await browser.newContext({locale:'en-US',timezoneId:'UTC',viewport:{width:375,height:812}})
   const page=await context.newPage()
   page.setDefaultTimeout(6000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto('http://127.0.0.1:49371/')
   await page.evaluate(async()=>{await navigator.serviceWorker.ready})
   const inject=async session=>page.evaluate(value=>window.inject(value),session)
   await page.getByText('Signed out').waitFor()
   assert.deepEqual(requests,[])
   await inject({...first,expires:0})
   await page.waitForFunction(()=>window.refreshes===1)
   assert.deepEqual(requests,[])
   await inject(first)
   await page.locator('.aq-grid h2').filter({hasText:'OpenCode Go'}).first().waitFor()
   await page.reload()
   await page.getByText('Signed out').waitFor()
   await inject(first)
   await page.locator('.aq-grid').waitFor()
   for(const [width,height] of [[320,640],[390,844],[940,650],[1250,820]]){
     await page.setViewportSize({width,height})
     for(const [label,selector] of [['Usage','tbody'],['Intelligence','.intel-grid'],['Quotas','.aq-grid']]){
       await page.getByRole('link',{name:label}).click()
       await page.locator(selector).first().waitFor()
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+width)
       const bar=page.locator('.monitor-toolbar')
       assert.equal(await bar.evaluate(el=>getComputedStyle(el).position),'sticky')
       assert.ok(await bar.evaluate(el=>{
         const controls=Array.from(el.querySelectorAll('.monitor-tools > :is(label,button)'))
         return controls.length===2 && controls.every(c=>c.offsetHeight>=44 &&
           c.getBoundingClientRect().top===controls[0].getBoundingClientRect().top) &&
           el.scrollWidth<=el.clientWidth
       }),label+' '+width)
       if(label!=='Quotas') await checkTimeDismissal(page)
       if(label==='Intelligence'){
         const range=bar.locator('.time-trigger')
         const options=page.locator('.time-ranges')
         await range.click()
         await options.getByText('Last 7 days').click()
         await range.click()
         await options.getByText('Custom').click()
         await page.locator('.time-custom input').first().waitFor()
         await page.keyboard.press('Escape')
         assert.equal(await range.innerText(),'Last 7 days')
         assert.equal(await page.locator('.intel-chips').count(),0)
         assert.ok(await range.locator('span').evaluate(node=>node.scrollWidth<=node.clientWidth))
         await bar.locator('.intel-open').click()
         const filters=page.locator('.intel-dialog')
         assert.equal(await filters.locator('fieldset').count(),2)
         assert.equal(await filters.locator('input[type=date], .time-ranges').count(),0)
         await filters.getByText('Reset filters').click()
         await filters.locator('.intel-apply').click()
         assert.equal(await range.innerText(),'Last 7 days')
         await range.click()
         await options.getByText('Last 30 days').click()
         assert.equal(await range.innerText(),'Last 30 days')
         // Check both sides of the toolbar font change and the return to full padding.
         const widths=width===390?[360,389,393,419,420,width]:[width]
         for(const w of widths){
           await page.setViewportSize({width:w,height})
           assert.ok(await bar.evaluate(el=>{
             const text=el.querySelector('.time-trigger span')
             const filters=el.querySelector('.intel-open')
             return text.clientWidth>0 && text.scrollWidth<=text.clientWidth &&
               filters.offsetWidth>=44 && filters.offsetHeight>=44 &&
               filters.offsetTop===el.querySelector('h1').offsetTop &&
               el.scrollWidth<=el.clientWidth
           }),'Intelligence date range at '+w+'px')
         }
         await range.click()
         await options.getByText('Custom').click()
         const fields=page.locator('.time-custom input')
         const year=(await fields.last().getAttribute('max')).slice(0,4)
         await fields.first().fill(year+'-01-01')
         await fields.last().fill(year+'-01-01')
         await page.locator('.time-dialog [type=submit]').click()
         assert.equal(await range.innerText(),'1/1')
         await checkCustomRanges(page,Number(year))
         await range.click()
         await options.getByText('All time').click()
       }
       console.log(width,label,'passed')
     }
   }
   await page.getByRole('link',{name:'Usage'}).click()
   await page.locator('.au-device select').first().waitFor()
   assert.equal(await page.locator('.au-device select').first().locator('option').count(),3)
   const time=page.locator('.al-usage .time-trigger')
   assert.equal(await page.locator('.al-usage > .time-ranges').count(),0)
   assert.equal(await time.innerText(),'Today')
   for(const name of ['Yesterday','3 days','7 days','14 days','30 days','All time','Today']){
     await time.click()
     await page.getByRole('dialog').getByRole('button',{name,exact:true}).click()
     assert.equal(await page.locator('dialog[open]').count(),0)
     assert.equal(await time.innerText(),name)
     assert.equal(await page.locator('tbody').count(),name==='Yesterday'?0:1)
   }
   await time.click()
   await page.locator('.time-ranges [aria-expanded]').click()
   await page.locator('.time-custom input').first().waitFor()
   await page.keyboard.press('Escape')
   assert.equal(await time.innerText(),'Today')
   const picker=page.locator('.au-device select')
   assert.equal(await picker.inputValue(),'')
   assert.deepEqual(await page.locator('tfoot td').allTextContents(),['3','126'])
   await picker.selectOption({index:1})
   assert.deepEqual(await page.locator('tfoot td').allTextContents(),['2','84'])
   await picker.selectOption('')
   assert.deepEqual(await page.locator('tfoot td').allTextContents(),['3','126'])
   await page.getByRole('link',{name:'Quotas'}).click()
   await page.locator('.aq-grid').waitFor()
   const resumed=page.waitForResponse(r=>r.url().endsWith('/rpc/read_monitor'),{timeout:5000})
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
   assert.ok((await resumed).ok())
   await page.clock.install()
   await context.setOffline(true)
   await page.getByText('Offline',{exact:true}).waitFor()
   await page.clock.fastForward(3700000)
   await page.getByText(/Session expired/).waitFor()
   assert.equal(await page.locator('.aq-grid').count(),0)
   await page.goto('http://127.0.0.1:49371/index.html')
   await page.getByText('Signed out').waitFor()
   await inject(first)
   await page.getByText(/Session expired|Offline/).first().waitFor()
   assert.equal(await page.locator('.aq-grid').count(),0)
   const expires=await page.evaluate(()=>Date.now()+3600000)
   await inject({...first,expires})
   await context.setOffline(false)
   await page.locator('.aq-grid').waitFor()
   const urls=await page.evaluate(async()=>Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).map(r=>r.url))))
   assert.ok(urls.flat().length>0&&urls.flat().every(u=>u.startsWith('http://127.0.0.1:49371/')&&!u.includes('?')))
   assert.equal(await page.locator('.aq-grid').innerText().then(t=>t.includes('Windows')),true)
   await context.setOffline(true)
   await inject({...other,expires})
   await page.locator('.aq-grid').waitFor({state:'detached'})
   await page.getByText('Offline',{exact:true}).waitFor()
   await context.setOffline(false)
   await page.locator('.aq-grid').waitFor()
   assert.equal(await page.locator('.aq-grid').innerText().then(t=>t.includes('10%')||t.includes('Mac')),false)
   await page.getByRole('link',{name:'Usage'}).click()
   await page.locator('tbody').waitFor()
   assert.equal(await page.locator('.au-device select').count(),0)
   await inject(null)
   await page.getByText('Signed out').waitFor()
   assert.equal(await page.locator('tbody').count(),0)
   assert.equal(await page.evaluate(()=>sessionStorage.length+localStorage.length),0)
   await inject({...empty,expires})
   await page.getByText('No desktop task history yet').waitFor()
   await page.getByText('No calls in this time range.').waitFor()
   await page.getByRole('link',{name:'Quotas'}).click()
   await page.locator('.al-usage').waitFor({state:'detached'})
   assert.equal(await page.locator('.aq-grid,.desktop-empty').count(),0)
   await page.getByRole('link',{name:'Intelligence'}).click()
   await page.locator('.intel-empty').getByText('Official news unavailable').waitFor()
   await inject({...first,owner:other.owner,expires})
   await page.getByText('Invalid desktop response').waitFor()
   assert.equal(await page.locator('.intel-grid').count(),0)
   await inject(null)
   assert.ok(requests.length>0)
   for(const request of requests)assert.deepEqual(request,['GET','/rest/v1/rpc/read_monitor'])
   assert.deepEqual(errors,[])
   console.log('Mobile browser integration passed')
 }finally{server.close();await browser.close()}
}
