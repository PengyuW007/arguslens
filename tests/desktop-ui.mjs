// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {legalDefines} from '../scripts/legal.mjs'
import {translate,desktopMessage} from '../src/shared/i18n.ts'
import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const {url}=JSON.parse(legalDefines().ARGUS_LEGAL)
const {version}=JSON.parse(readFileSync('package.json','utf8'))
const dir=mkdtempSync(join(app.getPath('temp'),'desktop-ui-'))
app.setPath('userData',dir)
const preload=join(dir,'mock.cjs')
writeFileSync(preload,`
 const through=Date.parse('2026-12-25T01:00Z')
 const shared={at:Date.parse('2026-12-24T16:00Z'),provider:'openai',calls:2,tokens:1234467,usd:66.3559872}
 const current={...shared,at:through-900000,calls:1,tokens:100,usd:0.5}
 const payload={day:Math.floor(through/86400000),usage:[],usageSlotsV1:{through,groups:[shared]},
 meters:[{id:'go',at:through-600000,rows:[{period:'weekly',value:25,reset:through+60000}]}]}
 const devices=['Mac','Windows'].map((platform,i)=>({platform,device:i?'2ed43a':'91c7fa',payload}))
 devices[0].payload={...payload,meters:[{id:'codex',at:through,account:'a'.repeat(64),rows:[{period:'hours',hours:5,value:82},{period:'monthly',value:40}]}],usage:[{hour:0,provider:'openai',calls:1,tokens:100,usd:0.5}],
   usageSlotsV1:{through,groups:[{...shared,at:shared.at-900000},shared,current]}}
 const legacy={...devices[0],payload:{...devices[0].payload,usageSlotsV1:undefined}}
 // Keep Windows beyond the first screen of options without changing usage totals.
 devices.splice(1,0,...Array.from({length:12},(_,i)=>({
   platform:'Mac',device:String(100000+i),payload:{...payload,meters:[],usageSlotsV1:{through,groups:[]}}
 })))
 let cancel,firstBrowser=true,firstLogin=true
 let state={reviewRequired:location.search.includes('review'),syncMode:'mac',configured:true,enabled:false,devices:[],device:'91c7fa'}
 require('electron').contextBridge.exposeInMainWorld('lens',{
 language:async next=>next||'en',dashboard:async()=>({installed:innerWidth===1101,rows:[],sessions:[],events:[],meters:[],accounts:[],models:[],providers:[]}),intelligence:async()=>[],
 desktop:async({action,sync})=>{
   if(action==='github'&&firstBrowser){
     firstBrowser=false
     return new Promise(resolve=>{cancel=()=>resolve({...state,message:'Sign-in canceled.'})})
   }
   if(action==='cancel'){cancel();return {...state,message:'Sign-in canceled.'}}
   if(action==='login'&&firstLogin){firstLogin=false;return {...state,message:'Check your email, password and email confirmation.'}}
   if(action==='signup')return {...state,confirmationSent:true,message:'Check your email for a confirmation link, then sign in.'}
   if(['login','github','google'].includes(action)){
     const email=innerWidth===1101?'taylor.chen@example.org':'abc'.repeat(65)+'@example.org'
     Object.assign(state,{initial:'T',email,message:''})
   }
   if(['login','github','google'].includes(action)){
     state.syncMode=sync?'mac':'read-only'
     if(sync)Object.assign(state,{enabled:true,devices,last:through})
   }
   if(action==='start')Object.assign(state,{enabled:true,reviewRequired:false})
   if(action==='refresh'){
     const retry=state.devices.length===devices.length
     Object.assign(state,{devices:retry?[legacy]:devices,last:through,
       message:retry?'':'Snapshot download · Offline or local storage unavailable. Check your connection and retry.'})
   }
   if(action==='stop')Object.assign(state,{enabled:false,devices:[],last:undefined,message:''})
   if(action==='logout')Object.assign(state,{syncMode:'mac',email:'',enabled:false,devices:[],last:undefined,message:''})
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
   for (const choice of ['dark','light','system']) {
     const result=await run(`(() => {
       const search=document.querySelector('.zone-options input')
       document.querySelector('.theme-switch button[value="${choice}"]').click()
       return {
         saved:localStorage.getItem('arguslens.appearance'),
         scheme:getComputedStyle(document.documentElement).colorScheme,
         system:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light',
         retained:search===document.querySelector('.zone-options input')
       }
     })()`)
     assert.equal(result.saved,choice==='system'?null:choice)
     assert.equal(result.scheme,choice==='system'?result.system:choice)
     assert.ok(result.retained)
   }
   await run(`document.querySelector('.zone-results button[value="Asia/Shanghai"]').click()`)
   await delay(80)
   assert.equal(await run("document.querySelector('.clock-status small').textContent"),'Asia/Shanghai')
   assert.equal(await run("document.querySelector('.clock-status small').title"),'UTC+8')
   assert.equal(await run("document.querySelectorAll('#app-menu > button').length"),1)
   assert.ok(!await run("document.querySelector('#app-menu').textContent.includes('About ArgusLens')"))
   await run("document.querySelector('#app-menu').hidePopover()")
   await run("document.querySelector('.preferences-open').click()")
   await delay(80)
   assert.equal(await run("document.querySelectorAll('.preferences .languages').length"),0)
   await run("document.querySelector('[data-section=aboutApp]').click()")
   await delay(80)
   assert.equal(await run("document.querySelector('.preferences .app-about h3 small').textContent"),'v'+version)
   assert.ok(await run(`['.app-trigger img','.app-about img'].every(selector=>{
     const image=document.querySelector(selector)
     return image.naturalWidth>0 && image.width===image.height
   })`))
   assert.ok(await run(`(() => {
     const panel=document.querySelector('.app-about')
     const details=panel.querySelectorAll('.legal details')
     for(const item of details) {
       item.open=true
       if(panel.scrollWidth>panel.clientWidth || !item.innerText.trim()) return false
     }
     return details.length===3 && panel.textContent.includes('Copyright 2026 PengyuW007') &&
       details[0].textContent.includes('Mozilla Public License Version 2.0') &&
       details[0].textContent.includes('SPDX-License-Identifier: MPL-2.0') &&
       details[1].querySelector('pre').textContent.includes('react ')
   })()`))
   if(url){
     // Offscreen windows can change the active element without firing focus events.
     win.webContents.debugger.attach()
     try{
       await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true})
       assert.equal(await run(`(()=>{
         const input=document.querySelector('.legal input[readonly]')
         input.focus()
         return input.value.slice(input.selectionStart,input.selectionEnd)
       })()`),url)
     }finally{win.webContents.debugger.detach()}
   }else{
     assert.ok(await run("document.querySelector('.legal details:last-child').textContent.includes('Local build.')"))
   }
   await run("document.querySelector('.preferences-heading>button').click()")
   await delay(80)
   assert.ok(await run("document.activeElement.matches('.preferences-open')"))
   for(const lang of ['zh','en']){
     await run("document.querySelector('.app-trigger').click()")
     await delay(80)
     await run(`document.querySelector('#app-menu:popover-open .languages [lang="${lang}"]').click()`)
     await delay(60)
     await run("document.querySelector('#app-menu').hidePopover()")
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
   await accountFlow('en')
   await accountFlow('zh')
   async function accountFlow(initial){
     let lang=initial
     const t=key=>translate(lang,key)
     const provider=name=>t('continueWith').replace('{name}',name)
     async function changeLanguage(next){
       lang=next
       assert.equal(await run("document.querySelectorAll('.languages [lang=en]').length"),1)
       await run(`document.querySelector('#app-menu:popover-open .languages [lang="${lang}"]').click()`)
       await delay(80)
     }
     if(initial==='zh'){
       await win.loadFile(join(process.cwd(),'out/renderer/index.html'))
     await run("Date.now=()=>Date.parse('2026-12-25T01:00Z'); void 0")
       await delay(300)
       await run("document.querySelector('.app-trigger').click()")
       await delay(100)
       await changeLanguage('zh')
     }
     await run("document.querySelector('.account-entry').click()")
     await delay(120)
     async function click(label,expected){
       await run(`[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click()`)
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
     assert.equal(await run("document.querySelector('.desktop').ariaLabel"),t('desktopAccount'))
     assert.ok(await run("document.querySelector('.access-scope').innerText.includes("+JSON.stringify(t('desktopSharing'))+")"))
     assert.ok(await run("document.querySelector('.access-body').scrollHeight<=document.querySelector('.access-body').clientHeight+1"))
     if(process.env.ARGUS_UI_CAPTURE){
       await delay(250)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-consent-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     }
     await click(t('loginSync'),provider('GitHub'))
     await click(provider('GitHub'),t('browserWaiting').replace('{name}','GitHub'))
     await click(t('cancel'),desktopMessage(lang,'Sign-in canceled.'))
     await click(t('createAccount'),t('createYourAccount'))
     await click(t('continueEmail'),t('backToLogin'))
     await click(t('createAccount'),t('validEmail'))
     await credentials()
     await click(t('show'),t('hide'))
     assert.ok(await run("document.querySelector('#app-menu .languages')&&!document.querySelector('dialog .languages')"))
     assert.equal(await run("document.querySelector('.access-password button').ariaLabel"),t('hidePassword'))
     assert.equal(await run("document.querySelector('.access-password input').value"),'synthetic-test')
     await click(t('backToLogin'),t('emailLogin'))
     assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
     await click(t('createAccount'),t('passwordLength'))
     await credentials()
     await click(t('createAccount'),t('inboxHelp'))
     assert.equal(await run("document.querySelectorAll('.access input').length"),0)
     await click(t('backToLogin'),t('emailLogin'))
     assert.equal(await run("document.querySelector('.access input[type=email]').value"),'demo@example.org')
     await click(t('signIn'),t('requiredPassword'))
     await credentials()
     await click(t('signIn'),desktopMessage(lang,'Check your email, password and email confirmation.'))
     assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
     await credentials()
     await click(t('signIn'),t('stopSync'))
     assert.ok(await run("document.querySelector('.desk-logout svg[aria-hidden=true]') && document.querySelector('.desk-avatar').textContent==='T'"))
     async function checkLayout(enabled,issue=false){
       const layout=await run(`(()=>{
         const footer=document.querySelector('.desktop footer')
         const panel=document.querySelector('.desk-sync'),status=panel?.querySelector('[role=status]')
         const rect=el=>el.getBoundingClientRect()
         const buttons=[...footer.querySelectorAll('button')]
         const first=rect(buttons[0]),last=rect(buttons.at(-1)),box=rect(footer)
         const left=rect(buttons[0].querySelector('svg')).left
         return {
           closeOnly:document.querySelectorAll('.desk-head button').length===1,
           oneSelector:document.querySelectorAll('.languages [lang=en]').length===1&&!!document.querySelector('#app-menu .languages [lang=en]'),
           exitLeft:buttons[0].matches('.desk-logout')&&left===rect(document.querySelector('.desk-avatar')).left,
           rightAligned:box.right-last.right===left-box.left,
           aligned:buttons.every(button=>rect(button).top===first.top),
           visible:box.bottom<=innerHeight&&footer.scrollWidth<=footer.clientWidth,
           controls:buttons.length,status:!!status,issue:!!status?.matches('.issue'),
           actionsOnly:[...footer.children].every(el=>el.matches('button')),
           above:!panel||rect(panel).top>=rect(document.querySelector('.desk-head')).bottom&&
             rect(panel).bottom<=rect(document.querySelector('.desk-scroll')).top+1,
           compact:!panel||panel.scrollWidth<=panel.clientWidth&&
             rect(panel.querySelector('.desk-source')).bottom<=rect(status.querySelector('small')).top&&
             rect(panel.querySelector('.desk-source')).right<=rect(status.firstElementChild).left
         }
       })()`)
       assert.deepEqual(layout,{closeOnly:true,oneSelector:true,exitLeft:true,rightAligned:true,aligned:true,visible:true,
         controls:enabled?3:2,status:enabled,issue,actionsOnly:true,above:true,compact:true})
     }
     await checkLayout(true)
     assert.ok(await run("document.querySelector('.desk-source option:checked').textContent.includes('(14)')"))
     assert.ok(await run("document.querySelector('.desk-status').matches('.success')"))
     assert.ok((await run("document.querySelector('.desk-status').textContent")).includes(t('thisDevice')))
     await run("document.querySelector('.desk-logout').focus()")
     assert.ok(await run("document.activeElement.matches('.desk-logout')"))
     win.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'})
     win.webContents.sendInputEvent({type:'char',keyCode:'\r'})
     win.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'})
     await delay(100)
     assert.equal(await run("document.querySelector('.desktop footer button:last-child').textContent"),t('confirmLogout'))
     assert.equal(await run("document.activeElement.textContent"),t('cancel'))
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-confirm-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     await click(t('cancel'),t('stopSync'))
     assert.ok(await run("document.activeElement.matches('.desk-logout')"))
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-dialog-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     await run("document.querySelector('.desk-head [aria-label]').click()")
     await delay(100)
     await run("document.querySelector('.app-trigger').click()")
     await delay(150)
     assert.equal(await run("document.querySelector('.account-entry i').textContent"),'T')
     assert.equal(await run("document.querySelector('.account-entry small').textContent"),
       width===1101?'ta•••n@example.org':'ab•••c@example.org')
     assert.equal(await run("document.querySelectorAll('.account-entry small').length"),1)
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-menu-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     await run("document.querySelector('.account-entry').click()")
     await delay(150)
     assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
     await click(t('stopSync'),t('confirmStop'))
     await click(t('confirmStop'),t('enableSync'))
     await checkLayout(false)
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-local-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     assert.ok((await run("document.querySelector('.desktop').innerText")).includes(t('macSigning')))
     await click(t('enableSync'),t('noReadings'))
     await checkLayout(true)
     assert.ok((await run("document.querySelector('.desktop').innerText")).includes(t('noDailyUsage')))
     assert.equal(await run("document.querySelector('.desk-source select')"),null)
     assert.ok((await run("document.querySelector('.desk-status').textContent")).includes(t('syncPending')))
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-pending-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     await click(t('refresh'),t('staleReading'))
     await checkLayout(true,true)
     async function checkReadings(){
       const body=await run("document.querySelector('.desktop').textContent")
       assert.equal(await run("document.querySelector('.desktop').ariaLabel"),t('accountDevices'))
       assert.equal(await run("document.querySelector('.desk-head [aria-label]').ariaLabel"),t('close'))
       assert.equal(await run("document.querySelector('.desktop table').ariaLabel"),t('usageZone').replace('{zone}','Asia/Shanghai'))
       for(const label of ['providerReadings','todayUsage','usageProvider','usageCalls','usageTokens','usageCost',
         'usageTotal','usageCalculation','desktopTotals','sourceScope','weekly','monthly','unverifiedIdentity','lastSync','stopSync']){
         assert.ok(body.includes(t(label)),label+' '+body)
       }
       for(const text of ['openai','aaaaaaaa','5 '+t('hours'),t('quotaLeft').replace('{value}','82'),t('moreReadings').replace('{count}','1')]){
         assert.ok(body.includes(text),text+' '+body)
       }
       if(lang==='zh')assert.doesNotMatch(body,/left|more|weekly|monthly|Last sync|Offline|Reset|Unverified|Stale|\b[AP]M\b/i)
     }
     await checkReadings()
     assert.equal(await run("document.querySelector('.desk-source select').matches(':open')"),false)
     assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
     assert.equal(await run("document.querySelector('.desktop tfoot td:nth-child(2)').textContent"),'3')
     const totals=()=>run("[...document.querySelectorAll('.desktop tfoot td')].slice(1).map(td=>td.textContent)")
     assert.deepEqual(await totals(),['3','1.23M','66.86'])
     async function capture(label){
       assert.ok(await run("document.querySelector('.desk-scroll').scrollWidth<=document.querySelector('.desk-scroll').clientWidth"))
       if(process.env.ARGUS_UI_CAPTURE){
         await run("document.querySelector('.desk-scroll').scrollTop=10000")
         await delay(100)
         writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-account-'+label+'.png'),(await win.webContents.capturePage()).toPNG())
       }
     }
     assert.equal(await run("document.querySelector('.desktop tfoot td:last-child button').ariaLabel"),'66.86')
     await capture('shanghai')
     assert.ok(await run("!document.querySelector('.desktop').innerText.includes('Asia/Shanghai')"))
     assert.ok(await run("document.querySelector('.desk-status time').title.includes('Asia/Shanghai')"))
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
         foot.getBoundingClientRect().bottom<=innerHeight,document.querySelector('.desk-status').innerText.includes(${JSON.stringify(desktopMessage(lang,'Snapshot download · Offline or local storage unavailable. Check your connection and retry.'))})]
     })()`)
     assert.deepEqual(bounds,[true,true,true,true])
     async function selectWindows(){
       const picker="document.querySelector('.desk-source select')"
       async function press(keyCode,focus){
         win.webContents.sendInputEvent({type:'keyDown',keyCode})
         if(keyCode==='Space'||keyCode==='Enter')win.webContents.sendInputEvent({type:'char',keyCode:keyCode==='Space'?' ':'\r'})
         win.webContents.sendInputEvent({type:'keyUp',keyCode})
         for(let i=0;i<40;i++){
           await delay(25)
           if(await run(`document.activeElement.matches('.desktop[open] .desk-source ${focus}')`))return
         }
         assert.fail(keyCode+' did not focus '+focus)
       }
       await run(`${picker}.focus()`)
       assert.equal(await run(`getComputedStyle(${picker}).appearance`),'base-select')
       assert.ok((await run(`${picker}.options[1].text`)).includes(t('thisDevice')))
       await press('Space','option:checked')
       await press('Down','option:nth-child(2)')
       await press('Escape','select:not(:open)')
       assert.equal(await run(`${picker}.value`),'')
       await press('Space','option:checked')
       await press('End','option:last-child')
       await delay(100)
       assert.ok(await run(`(()=>{
         const box=${picker}.getBoundingClientRect(),last=document.activeElement.getBoundingClientRect()
         return ${picker}.options[0].getBoundingClientRect().top<box.bottom &&
           last.top>box.bottom && last.bottom<=innerHeight && last.left>=box.left && last.right<=document.querySelector('.desk-sync').getBoundingClientRect().right
       })()`))
       if(process.env.ARGUS_UI_CAPTURE)
         writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-source-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
       await press('Enter','select:not(:open)')
       assert.equal(await run(`${picker}.value`),'2ed43a')
     }
     await selectWindows()
     assert.ok(await run("document.querySelector('.desk-source option:checked').innerText.includes('Windows')"))
     assert.equal(await run("document.querySelectorAll('.desk-meter').length"),1)
     assert.equal(await run("document.querySelector('.desktop tfoot td:nth-child(2)').textContent"),'2')
     assert.ok(await run("!document.querySelector('#source-scope').textContent.includes('Asia/Shanghai')"))
     assert.equal(await run("document.querySelector('.desk-source select').value"),'2ed43a')
     assert.ok((await run("document.querySelector('.desk-meter').textContent")).includes(t('weekly')))
     await run("document.querySelector('.desk-head [aria-label]').click()")
     await delay(60)
     assert.ok(await run("document.activeElement.matches('.app-trigger')"))
     await run("document.querySelector('.app-trigger').click()")
     await delay(100)
     assert.ok((await run("document.querySelector('.account-entry').innerText")).includes(t('syncIssue')))
     await changeLanguage(initial==='en'?'zh':'en')
     async function chooseZone(zone){
       await run("document.querySelector('.zone-picker > button').click()")
       await delay(100)
       await run(`document.querySelector('.zone-results button[value="${zone}"]').click()`)
       await delay(100)
       await run("document.querySelector('.account-entry').click()")
       await delay(120)
     }
     await chooseZone('UTC')
     assert.deepEqual(await totals(),['1','100','0.50'])
     await capture('utc')
     await run("document.querySelector('.desk-head [aria-label]').click()")
     await delay(60)
     await run("document.querySelector('.app-trigger').click()")
     await delay(100)
     await chooseZone('Asia/Shanghai')
     assert.deepEqual(await totals(),['3','1.23M','66.86'])
     await capture(lang)
     assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
     assert.equal(await run("document.querySelector('.desk-source select').value"),'')
     assert.equal(await run("document.querySelector('.desk-source select').ariaLabel"),t('readingSource'))
     await checkReadings()
     await selectWindows()
     await click(t('retry'),'Mac')
     const legacyText=await run("document.querySelector('.desk-scroll').textContent")
     assert.ok(legacyText.includes(t('partialCoverage'))&&legacyText.includes(t('usageSubtotal')))
     assert.deepEqual(await totals(),['1','100','0.50'])
     await capture('legacy')
     await checkLayout(true)
     assert.ok(await run("document.querySelector('.desk-source').innerText.includes('Mac')"))
     if(process.env.ARGUS_UI_CAPTURE)
       writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-single-'+lang+'.png'),(await win.webContents.capturePage()).toPNG())
     assert.equal(await run("document.querySelectorAll('.desk-source select').length"),0)
     assert.ok(await run("document.querySelector('.desk-meter').innerText.includes('Mac')"))
     await click(t('stopSync'),t('confirmStop'))
     await click(t('cancel'),t('refresh'))
     assert.equal(await run("document.activeElement.textContent"),t('stopSync'))
     await click(t('stopSync'),t('confirmStop'))
     await click(t('confirmStop'),t('localOnly'))
     await click(t('signOut'),t('confirmLogout'))
     await click(t('confirmLogout'),t('loginSync'))
     await click(t('loginSync'),provider('GitHub'))
     await click(provider('GitHub'),t('stopSync'))
     await click(t('stopSync'),t('confirmStop'))
     await click(t('confirmStop'),t('localOnly'))
     for(const method of ['GitHub','Google']){
       await click(t('signOut'),t('confirmLogout'))
       await click(t('confirmLogout'),t('loginSync'))
       await click(t('signInToView'),provider(method))
       await click(provider(method),t('localOnly'))
       await click(t('manageAccount'),t('viewSynced'))
     }
     await click(t('viewSynced'),t('readOnlyRefresh'))
     await checkLayout(true)
     assert.ok((await run("document.querySelector('.desk-status').textContent")).includes(t('readerMode')))
   }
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
}finally{
 win.destroy()
 try{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
 catch(error){
   if(process.platform!=='win32'||error.code!=='EPERM')throw error
   console.warn('Temporary profile still locked by Electron:',dir)
 }
}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
