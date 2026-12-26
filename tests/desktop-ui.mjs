// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const dir=mkdtempSync(join(app.getPath('temp'),'desktop-ui-'))
const preload=join(dir,'mock.cjs')
writeFileSync(preload,`
 const through=Date.parse('2026-12-25T01:00Z')
 const shared={at:Date.parse('2026-12-24T16:00Z'),provider:'openai',calls:2,tokens:300,usd:1}
 const current={...shared,at:through-900000,calls:1,tokens:100,usd:0.5}
 const payload={day:Math.floor(through/86400000),usage:[],usageSlotsV1:{through,groups:[shared]},
 meters:[{id:'go',at:through-600000,rows:[{period:'weekly',value:25,reset:through+60000}]}]}
 const devices=['Mac','Windows'].map((platform,i)=>({platform,device:i?'2ed43a':'91c7fa',payload}))
 devices[0].payload={...payload,usage:[{hour:0,provider:'openai',calls:1,tokens:100,usd:0.5}],
   usageSlotsV1:{through,groups:[{...shared,at:shared.at-900000},shared,current]}}
 const legacy={...devices[0],payload:{...devices[0].payload,usageSlotsV1:undefined}}
 let cancel,firstBrowser=true,firstLogin=true
 let state={reviewRequired:location.search.includes('review'),syncMode:'mac',configured:true,enabled:false,devices:[],device:'91c7fa'}
 require('electron').contextBridge.exposeInMainWorld('lens',{
 language:async next=>next||'en',dashboard:async()=>({installed:innerWidth===1101,rows:[],sessions:[],events:[],meters:[],accounts:[],models:[],providers:[]}),intelligence:async()=>[],
 desktop:async({action})=>{
   if(action==='github'&&firstBrowser){
     firstBrowser=false
     return new Promise(resolve=>{cancel=()=>resolve({...state,message:'Sign-in canceled.'})})
   }
   if(action==='cancel'){cancel();return {...state,message:'Sign-in canceled.'}}
   if(action==='login'&&firstLogin){firstLogin=false;return {...state,message:'Check your password.'}}
   if(action==='signup')return {...state,confirmationSent:true,message:'Check your email for a confirmation link, then sign in.'}
   if(['login','github','google'].includes(action))Object.assign(state,{email:'abc'.repeat(65)+'@example.org',message:''})
   if(action==='google')state.syncMode='read-only'
   if(action==='start')Object.assign(state,{enabled:true,reviewRequired:false})
   if(action==='refresh')Object.assign(state,{devices:state.devices.length===2?[legacy]:devices,message:'Offline. Retry later.',last:through})
   if(action==='stop')Object.assign(state,{enabled:false,devices:[],message:''})
   if(action==='logout')state.email=''
   return state
 }})
`)
app.disableHardwareAcceleration()
app.whenReady().then(async()=>{
const win=new BrowserWindow({show:false,frame:false,webPreferences:{preload,partition:'desktop-test',offscreen:true,backgroundThrottling:false}})
const run=code=>win.webContents.executeJavaScript(code)
try{
 for(const [width,height] of [[940,650],[1101,720],[1250,820]]){
   win.setContentSize(width,height)
   await win.loadFile(join(process.cwd(),'out/renderer/index.html'))
   await run("Date.now=()=>Date.parse('2026-12-25T01:00Z'); void 0")
   await delay(300)
   await run("document.querySelector('.app-trigger').click()")
   await delay(100)
   assert.ok(await run("document.querySelector('#app-menu').innerText.includes('Sign in to ArgusLens')"))
   await run("document.querySelector('.zone-picker > button').click()")
   await delay(150)
   assert.ok(await run("document.querySelector('#app-menu').getBoundingClientRect().bottom<=innerHeight"))
   if(process.env.ARGUS_UI_CAPTURE){
     writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-desktop-zone.png'),(await win.webContents.capturePage()).toPNG())
   }
   await run(`document.querySelector('.zone-results button[value="Asia/Shanghai"]').click()`)
   await delay(80)
   assert.equal(await run("document.querySelector('.clock-status small').textContent"),'Asia/Shanghai')
   assert.equal(await run("document.querySelector('.clock-status small').title"),'UTC+8')
   await run("document.querySelector('#app-menu > button:last-child').click()")
   await delay(80)
   assert.ok(await run("document.querySelector('.app-about').open"))
   assert.ok(await run(`['.app-trigger img','.app-about img'].every(selector=>{
     const image=document.querySelector(selector)
     return image.naturalWidth>0 && image.width===image.height
   })`))
   assert.ok(await run(`(() => {
     const dialog=document.querySelector('.app-about')
     const details=dialog.querySelectorAll('.legal details')
     for(const item of details) {
       item.open=true
       if(dialog.scrollWidth>dialog.clientWidth || !item.innerText.trim()) return false
       item.open=false
     }
     return details.length===3 && dialog.textContent.includes('Copyright 2026 PengyuW007')
   })()`))
   await run("document.querySelector('.app-about button').click()")
   await delay(80)
   for(const lang of ['zh','en']){
     await run(`document.querySelector('.languages [lang="${lang}"]').click()`)
     await delay(60)
     for(const page of [1,2,3,0]){
       await run(`document.querySelectorAll('header nav button')[${page}].click()`)
       await delay(80)
       assert.ok(await run(`(()=>{
         const rect=s=>document.querySelector(s).getBoundingClientRect()
         const entry=rect('.app-trigger'),nav=rect('header nav'),tools=rect('.header-tools')
         return !document.querySelector('.header-tools .languages')&&
           entry.left<=rect('header strong').left&&rect('header strong').right<=entry.right&&
           entry.right<nav.left&&nav.right<tools.left&&
           document.querySelector('.header-tools > button:last-of-type').matches('.bell')&&tools.right<=rect('header').right&&
           [...document.querySelectorAll('nav button')].every(b=>b.scrollWidth<=b.clientWidth)
       })()`),lang+' '+page)
     }
   }
   await run("document.querySelector('.app-trigger').focus()")
   assert.ok(await run("document.activeElement.matches('.app-trigger')"))
   for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode:'Space'})
   await delay(120)
   assert.ok(await run("document.querySelector('#app-menu').matches(':popover-open')"))
   await run("document.querySelector('.account-entry').click()")
   await delay(120)
   async function click(label,expected){
     await run(`[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='${label}').click()`)
     await delay(100)
     assert.ok(await run("Array.from(document.querySelectorAll('.access-body,.access-step')).every(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1)"),label)
     const content=await run("document.querySelector('dialog').innerText")
     assert.ok(content.includes(expected),content)
     assert.ok(await run("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth && document.querySelector('dialog').getBoundingClientRect().bottom<=innerHeight"))
   }
   async function credentials(){
     await run(`[...document.querySelectorAll('.access input')].forEach(i=>{
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,i.type==='email'?'demo@example.org':'synthetic-test')
       i.dispatchEvent(new Event('input',{bubbles:true}))
     })`)
     await delay(60)
   }
   assert.equal(await run("document.querySelectorAll('.access input').length"),0)
   await click('Continue with GitHub','Waiting for GitHub')
   await click('Cancel','Sign-in canceled.')
   await click('Create account','Create your account')
   await click('Continue with email','Back to sign in')
   await credentials()
   await click('Show','Hide')
   await click('Back to sign in','Sign in with email')
   assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
   await click('Create account','eight characters')
   await credentials()
   await click('Create account','confirmation link')
   assert.equal(await run("document.querySelectorAll('.access input').length"),0)
   await click('Back to sign in','Sign in with email')
   assert.equal(await run("document.querySelector('.access input[type=email]').value"),'demo@example.org')
   await credentials()
   await click('Sign in','Check your password.')
   assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
   await credentials()
   await click('Sign in','You’re signed in')
   await click('Manage account','Enable sync')
   assert.ok(await run("document.querySelector('.desktop').innerText.includes('This Mac signs each upload automatically. The first sync links its key to this account.')"))
   await click('Enable sync','No readings')
   assert.equal(await run("document.querySelector('.desk-source')"),null)
   await click('Refresh','Stale')
   assert.equal(await run("document.querySelector('details.desk-source').open"),false)
   assert.ok(await run("document.querySelector('.desk-scroll').textContent.includes('Asia/Shanghai')"))
   assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
   const totals=()=>run("[...document.querySelectorAll('.desktop tfoot td')].slice(1).map(td=>td.textContent)")
   assert.deepEqual(await totals(),['3','400','1.5000'])
   async function capture(label){
     assert.ok(await run("document.querySelector('.desk-scroll').scrollWidth<=document.querySelector('.desk-scroll').clientWidth"))
     if(process.env.ARGUS_UI_CAPTURE){
       await run("document.querySelector('.desk-scroll').scrollTop=10000")
       await delay(100)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-account-'+label+'.png'),(await win.webContents.capturePage()).toPNG())
     }
   }
   await capture('shanghai')
   assert.ok(await run("!document.querySelector('.desktop').innerText.includes('Asia/Shanghai')"))
   assert.ok(await run("document.querySelector('.desktop footer time').title.includes('Asia/Shanghai')"))
   await run("document.querySelector('.desk-period summary').click()")
   assert.ok(await run("document.querySelector('.desk-period').innerText.includes('Asia/Shanghai')"))
   await capture('period')
   await run("document.querySelector('.desk-period summary').click()")
   await run("document.querySelectorAll('.desk-meter summary').forEach(el=>el.click())")
   await delay(60)
   const bounds=await run(`(()=>{
     const foot=document.querySelector('.desktop footer'),body=document.querySelector('.desk-scroll')
     const top=foot.getBoundingClientRect().top
     body.scrollTop=body.scrollHeight
     return [top===foot.getBoundingClientRect().top,body.getBoundingClientRect().bottom<=top+1,
       foot.getBoundingClientRect().bottom<=innerHeight,foot.innerText.includes('Offline')]
   })()`)
   assert.deepEqual(bounds,[true,true,true,true])
   async function selectWindows(){
     await run(`(()=>{
       document.querySelector('.desk-source summary').click()
       const picker=document.querySelector('.desk-source select')
       picker.value='2ed43a'
       picker.dispatchEvent(new Event('change',{bubbles:true}))
     })()`)
     await delay(80)
   }
   await selectWindows()
   assert.ok(await run("document.querySelector('.desk-source summary').innerText.includes('Windows')"))
   assert.ok(await run("!document.querySelector('#source-scope').textContent.includes('Asia/Shanghai')"))
   assert.equal(await run("document.querySelectorAll('.desk-meter').length"),1)
   assert.equal(await run("document.querySelector('.desktop tfoot td:nth-child(2)').textContent"),'2')
   await run("document.querySelector('.desk-head [aria-label=Close]').click()")
   await delay(60)
   assert.ok(await run("document.activeElement.matches('.app-trigger')"))
   await run("document.querySelector('.app-trigger').click()")
   await delay(100)
   assert.ok(await run("document.querySelector('.account-entry').innerText.includes('Check sync status')"))
   async function chooseZone(zone){
     await run("document.querySelector('.zone-picker > button').click()")
     await delay(100)
     await run(`document.querySelector('.zone-results button[value="${zone}"]').click()`)
     await delay(100)
     await run("document.querySelector('.account-entry').click()")
     await delay(120)
   }
   await chooseZone('UTC')
   assert.deepEqual(await totals(),['1','100','0.5000'])
   await capture('utc')
   await run("document.querySelector('.desk-head [aria-label=Close]').click()")
   await delay(60)
   await run("document.querySelector('.app-trigger').click()")
   await delay(100)
   await run("document.querySelector('.languages [lang=zh]').click()")
   await delay(60)
   await chooseZone('Asia/Shanghai')
   assert.deepEqual(await totals(),['3','400','1.5000'])
   await capture('zh')
   await delay(120)
   assert.ok(await run("document.querySelector('.desk-scroll').textContent.includes('Asia/Shanghai')"))
   assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
   assert.equal(await run("document.querySelector('.desk-source select').value"),'')
   // Verify the localized source label after switching to Chinese.
   assert.equal(await run("document.querySelector('.desk-source select').getAttribute('aria-label')"),'\u6570\u636e\u6765\u6e90')
   await selectWindows()
   await click('Retry','Mac')
   assert.ok(await run("document.querySelector('.desk-scroll').textContent.includes('Partial coverage')"))
   assert.deepEqual(await totals(),['1','100','0.5000'])
   await capture('legacy')
   assert.equal(await run("document.querySelectorAll('.desk-source select').length"),0)
   assert.ok(await run("document.querySelector('.desk-meter').innerText.includes('Mac')"))
   await click('Stop sync','Confirm stop')
   await click('Cancel','Retry')
   await click('Stop sync','Confirm stop')
   await click('Confirm stop','Local only')
   for(const method of ['GitHub','Google']){
     await click('Sign out','Confirm sign out')
     await click('Confirm sign out','Continue with '+method)
     await click('Continue with '+method,'Local only')
     await click('Manage account',method==='Google'?'View synced data':'Enable sync')
   }
   await click('View synced data','Read only · Refreshes every minute')
   await win.loadFile(join(process.cwd(),'out/renderer/index.html'),{query:{review:'1'}})
   await delay(300)
   assert.ok(await run("document.querySelector('.sync-review').textContent.includes('Sync paused')"))
   await run("document.querySelector('.app-trigger').click()")
   await delay(100)
   await run("document.querySelector('.languages [lang=zh]').click()")
   await delay(100)
   assert.ok(await run("document.querySelector('.sync-review').textContent.includes('\\u540c\\u6b65')"))
   assert.ok(await run("document.documentElement.scrollWidth<=innerWidth"))
   // The choice survives both a reload and a language change.
   assert.equal(await run("document.querySelector('.clock-status small').textContent"),'Asia/Shanghai')
   assert.equal(await run("document.querySelector('.clock-status small').title"),'UTC+8')
   await run("document.querySelector('.zone-picker > button').click()")
   await delay(120)
   await run(`document.querySelector('.zone-results button[value=""]').click()`)
   await delay(80)
   assert.ok(await run("document.querySelector('.clock-status small').textContent===new Intl.DateTimeFormat().resolvedOptions().timeZone"))
   console.log('Desktop layout passed',width,height)
 }
}finally{win.destroy();rmSync(dir,{recursive:true,force:true})}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
