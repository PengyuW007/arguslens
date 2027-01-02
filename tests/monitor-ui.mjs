// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {translate} from '../src/shared/i18n.ts'
const directory=mkdtempSync(join(app.getPath('temp'),'lens-control-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const diagnostics=location.search.includes('diagnostics')
 const local=location.search.includes('localClients')
 const excluded={}
 const savedKeys={}
 const meters=[{id:'codex',at:Date.now(),rows:[{period:'hours',hours:5,value:45}]},{id:'cursor',notice:'cachedAccount'}]
 const enabledClients={grok:true,'meta-muse':true}
 const installations={codex:{app:true,cli:true},grok:{app:true,cli:false},'meta-muse':{app:true,cli:false},cursor:{app:true},harness:{app:true}}
 const catalog=Object.fromEntries(Array.from({length:11},(_,i)=>['grok-'+i,{id:'grok-'+i,
   name:'Grok sample '+i,limit:{context:128000},cost:{},modalities:{}}]))
 if(diagnostics){
   installations.copilot={cli:true}
   meters.push({id:'copilot',at:Date.now(),rows:[
     {period:'premium_interactions',value:0},{period:'chat',value:100},{period:'completions',value:null}
   ]})
   meters[0].rows[0].reset=Math.floor(Date.now()/1000)+86400
   for(const id of Object.keys(enabledClients))meters.push({id,at:Date.now(),error:'cliMissing'})
   for(const [id,error] of [['tokenhub','tccliProfile'],['kimi-code','kimiRegion'],['kiro','clientSignedOut'],['antigravity','clientSignedOut']]){
     installations[id]={cli:true}
     if(id!=='kimi-code')enabledClients[id]=true
     meters.push({id,at:Date.now(),error})
   }
 }
 if(local){
   delete installations.harness
   delete installations.copilot
   installations['meta-muse']={cli:true}
   installations['muse-app']={app:true}
   for(const id of ['claude-code','antigravity-credits','tokenhub-hunyuan','ark-coding-plan','aihubmix'])installations[id]={cli:true}
   meters.splice(2,meters.length,
     {id:'grok',at:Date.now(),rows:[{period:'subscription',value:87}]},
     {id:'meta-muse',error:'museNoAllowance'},
     {id:'claude-code',error:'clientSignedOut'},{id:'kimi-code',error:'clientSignedOut'})
 }
 let fail=true,cancel
 contextBridge.exposeInMainWorld('lens',{
   accountLogin:async input=>{
     if(input?.id==='meta-muse'&&input.install===false)return 'museKeychain'
     if(input?.id!=='grok'||input.install!==true)return 'failed'
     if(!cancel)return new Promise(resolve=>{cancel=()=>resolve('cancelled')})
     document.documentElement.dataset.grok='installed'
     const meter=meters.find(m=>m.id==='grok')
     delete meter.error
     meter.at=Date.now()
     meter.rows=[{period:'subscription',value:93}]
     return 'synced'
   },
   cancelLogin:async()=>cancel?.(),
   language:async next=>next||new URLSearchParams(location.search).get('lang'),
   save:async({id,workspace,key})=>{
     if(id!=='qwen-cn'||workspace!=='llm-demo'||key!=='synthetic')return 'failed'
     savedKeys[id]=true
     meters.push({id,at:Date.now(),left:null,rows:[{models:['qwen-'+ 'long-'.repeat(38)],limits:[{
       account:[{amount:300,period:60,unit:'requests'}],workspace:[{amount:50000,period:6,unit:'tokens'}]
     }]}]})
     return 'saved'
   },
   openBulletin:async url=>{document.documentElement.dataset.guide=url;return true},
   sync:async id=>{
     const meter=meters.find(m=>m.id===id)
     if(id==='grok'){
       if(!installations.grok.cli)return meter.error
       delete meter.error
       meter.rows=[{period:'subscription',value:87}]
       meter.at=Date.now()
       return 'synced'
     }
     installations[id].cli=true
     if(meter.error==='cliMissing'){
       meter.error='clientSignedOut'
       return meter.error
     }
     if(meter.error==='clientSignedOut'){
       meter.error='museNoAllowance'
       meter.at=Date.now()
       return meter.error
     }
     if(meter.error==='museNoAllowance'||meter.error==='museApiKey'){
       meter.error=meter.error==='museNoAllowance'?'museApiKey':'museNoUsage'
       meter.at=Date.now()
       return meter.error
     }
     delete meter.error
     meter.rows=[{period:'subscription',group:'Session',value:74,reset:Date.now()+3600000},{period:'weekly',value:0}]
     meter.left=0
     meter.at=Date.now()
     return 'synced'
   },
   dashboard:async()=>({rows:[],sessions:[],excluded,savedKeys,enabledClients,meters:meters.filter(m=>!excluded['monitor:'+m.id])}),
   catalog:async()=>({at:0,providers:{...diagnostics?{xai:{id:'xai',models:catalog}}:{},openai:{id:'openai',models:{
     example:{id:'example',name:'Example model',limit:{context:128000,output:8192},cost:{},modalities:{},reasoning:true,tool_call:false}
   }}},failed:false}),
   discover:async()=>{
     installations.grok.cli=local||document.documentElement.dataset.grok==='installed'
     if(document.documentElement.dataset.wizard){
       installations['meta-muse'].release='1.5.5-R11585.1'
       const muse=meters.find(m=>m.id==='meta-muse')
       delete muse.rows
       muse.error='clientSignedOut'
       installations.grok.release='2.0.31'
       installations['kimi-code']={release:'2.12.0'}
       meters.find(m=>m.id==='kimi-code').error='clientSignedOut'
     }
     return {installations:diagnostics?installations:{},configuration:['openai','opencode','cursor','local-'.repeat(28)].map(provider=>({provider,model:'example'})),history:[],plugin:[],warnings:[]}
   },
   clientModels:async id=>id==='meta-muse'?['muse-ember-1.0','muse-spark-1.3']:id==='grok'?['grok-1']:id==='copilot'?['auto']:[],
   monitoring:async({uid,state})=>{
     if(local&&uid==='monitor:muse-app'&&state==='connect'){
       enabledClients['muse-app']=true
       meters.push({id:'muse-app',left:64,at:Date.now(),rows:[{period:'weekly',value:64,reset:Date.now()+604800000}],
         weeklyTokens:'320M',additionalTokens:'1.25B',planName:'Power',billingPeriodEnd:Date.now()+1209600000})
       return 'monitorUpdated'
     }
     if(fail){fail=false;return 'failed'}
     if(state==='restore')delete excluded[uid]
     else excluded[uid]=state
     return 'monitorUpdated'
   }
 })
`)
async function test(win){
 const run=source=>win.webContents.executeJavaScript(source)
 const click=selector=>run(`document.querySelector('${selector}').click()`)
 async function wait(selector){
   for(let i=0;i<120;i++){
     if(await run(`!!document.querySelector('${selector}')`))return
     await delay(30)
   }
   assert.fail(selector)
 }
 for(const [width,height] of [[940,650],[1250,820]])for(const lang of ['zh','en']){
   win.setContentSize(width,height)
   const capture=async name=>{
     await delay(220)
     assert.deepEqual(await run(`[...document.querySelectorAll('.local-clients,.local-client,.local-client button,dialog,.provider-row,.monitor-control,.connection-detail,.connection-filters,.model-summary,.source-status,.model-features')]
       .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`),[])
     if(process.env.ARGUS_UI_CAPTURE)writeFileSync(join(process.env.ARGUS_UI_CAPTURE,width+'-'+lang+'-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
   }
   await win.loadFile('../out/renderer/index.html',{query:{lang}})
   await wait('nav button:nth-child(2)')
   await click('nav button:nth-child(2)')
   await wait('.quota-actions .primary')
   await click('.quota-actions .primary')
   await click('#quota-menu button')
   await wait('.provider-row')
   const filter=key=>run(`[...document.querySelectorAll('.connection-filters button')].find(e=>e.innerText.startsWith('${translate(lang,key)}')).click()`)
   const open=name=>run(`[...document.querySelectorAll('.provider-row')].find(e=>e.innerText.includes('${name}')).click()`)
   await delay(150)
   await filter('localDetection')
   await capture('local')
   const states=()=>run("[...document.querySelectorAll('.provider-row .source-status:has(svg)')].map(e=>e.dataset.state)")
   assert.deepEqual(await states(),['connected','pendingCheck','canConnect','canConnect','detectedOnly'])
   for(const name of ['Codex','Cursor']){
     await open(name)
     await wait('.monitor-control button')
     await wait('.model-summary [data-state=modelUnverified] svg')
     await wait('.model-features [data-state=unknownFeature] svg')
     await capture(name)
     if(name==='Codex'){
       await wait('.model-features [data-state=supported] svg')
       await wait('.model-features [data-state=unsupported] svg')
       await click('.monitor-control button')
       await wait('.dialog-message.quotaEmpty')
       await capture('error')
     }
     await click('.monitor-control button')
     await wait('.connection-detail .dialog-message')
     await click('.connection-tools button')
   }
   await click('.form-actions button')
   await delay(100)
   assert.ok(await run("document.querySelector('.connection-scroll').innerText.includes('OpenAI API')"))
   await filter('excludedMonitors')
   await capture('excluded')
   assert.deepEqual(await states(),['monitorPaused','monitorIgnored'])
   for(const name of ['Codex','Cursor']){
     await open(name)
     await click('.monitor-control button')
     await wait('.form-actions .primary')
     await click('.connection-tools button')
   }
   assert.equal(await run("document.querySelectorAll('.provider-row').length"),0)
   await capture('empty')
   await filter('allProviders')
   await open('Qwen DashScope (Beijing)')
   await wait('#workspace-id')
   await capture('qwen-setup')
   assert.ok(await run("document.querySelector('#workspace-id').required"))
   await run("document.querySelector('#workspace-id').value='llm-demo';document.querySelector('#monitor-key').value='synthetic'")
   await click('.form-actions .primary')
   await wait('.model-rates')
   assert.ok(await run(`document.querySelector('.connection-result').innerText.includes('${translate(lang,'accessVerified')}')`))
   assert.ok(!await run(`document.querySelector('.connection-result').innerText.includes('${translate(lang,'readingReady')}')`))
   assert.ok(await run(`document.querySelector('.model-rates').innerText.includes('300 ${translate(lang,'rateRequests')} / 60 s')`))
   assert.equal(await run("document.querySelector('.model-rates .number-detail').textContent"),'50K')
   assert.equal(await run("document.querySelector('.model-rates .number-detail').ariaLabel"),'50,000')
   assert.equal(await run("document.querySelector('#monitor-key').value"),'')
   await run("document.querySelector('.model-rates').scrollIntoView({block:'center'})")
   await capture('qwen-limits')
   await run("document.querySelector('dialog').close()")
   await wait('.quota-group .model-limits')
   await capture('qwen-list')
   await click('.quota-switch button:last-child')
   await wait('.quota-card .model-limits')
   await capture('qwen-cards')
   await click('.quota-card .model-limits')
   await wait('.model-rates')
   assert.ok(await run(`document.querySelector('.model-rates').innerText.includes('${translate(lang,'rateTokens')} / 6 s')`))
   await run("document.querySelector('dialog').close()")
   await click('.quota-switch button:first-child')
   await win.loadFile('../out/renderer/index.html',{query:{lang,diagnostics:'1',localClients:'1'}})
   await wait('nav button:nth-child(2)')
   await click('nav button:nth-child(2)')
   await wait('.local-clients button[aria-expanded]')
   assert.equal(await run("document.querySelector('.local-clients button[aria-expanded]').textContent"),'+7')
   await click('.local-clients button[aria-expanded]')
   await capture('local-clients')
   assert.deepEqual(await run("[...document.querySelectorAll('.local-client small')].map(e=>e.innerText)"),
     ['App','App','CLI','CLI','CLI','CLI · agy','CLI','CLI','CLI · tccli','CLI'])
   assert.equal(await run("document.querySelectorAll('.local-client button').length"),12)
   assert.doesNotMatch(await run("document.querySelector('.local-clients').innerText"),/Grok|Codex/)
   assert.equal(await run("document.querySelector('.local-clients>b').innerText"),translate(lang,'installedClients'))
   const appButton="[...document.querySelectorAll('.local-client button')].find(e=>e.innerText.includes('Meta Muse App'))"
   await run(appButton+'.click()')
   await wait('.connection-detail')
   const appText=()=>run("document.querySelector('.connection-detail').innerText")
   assert.ok((await appText()).includes(translate(lang,'setupMuseApp')))
   assert.ok(!(await appText()).includes(translate(lang,'privateScope')))
   assert.ok(!(await appText()).includes(translate(lang,'cliFound')))
   await capture('muse-app-setup')
   await click('.form-actions .primary')
   await wait('.client-readings strong')
   for(const label of ['Power','64%','320M','1.25B',translate(lang,'billingPeriodEnd')])assert.ok((await appText()).includes(label))
   assert.equal(await run("document.querySelectorAll('.setup-client,.account-login').length"),0)
   assert.ok((await appText()).includes(translate(lang,'musePauseScope')))
   assert.ok(!(await appText()).includes(translate(lang,'monitorScope')))
   await capture('muse-app-detail')
   await run("document.querySelector('dialog').close()")
   await wait('.quota-page:not(:has(dialog))')
   await capture('muse-app-connected')
   assert.equal(await run('!!'+appButton),false)
   const museButton="[...document.querySelectorAll('.local-client button')].find(e=>e.innerText.includes('Meta Muse Code'))"
   assert.equal(await run(museButton+".querySelector('span').innerText"),translate(lang,'clientResponded')+' · '+translate(lang,'noPlanReading')+' ›')
   await run(museButton+'.click()')
   await wait('.connection-tools [data-state=noPlanReading]')
   await click('.connection-result button')
   assert.equal(await run('document.documentElement.dataset.guide'),'https://dev.meta.ai/docs/muse-code/subscriptions')
   await run("document.querySelector('dialog').close()")
   await wait('.quota-page:not(:has(dialog))')
   for(const [name,guide] of [['Antigravity Model Credits','setupAntigravityCredits'],['Tencent TokenHub Hunyuan','setupTokenhubHunyuan']]){
     await run(`[...document.querySelectorAll('.local-client button')].find(e=>e.innerText.includes('${name}')).click()`)
     await wait('.connection-detail')
     assert.ok((await run("document.querySelector('.connection-detail').textContent")).includes(translate(lang,guide)))
     await run("document.querySelector('dialog').close()")
     await wait('.quota-page:not(:has(dialog))')
   }
   await win.loadFile('../out/renderer/index.html',{query:{lang,diagnostics:'1'}})
   await wait('nav button:nth-child(2)')
   await click('nav button:nth-child(2)')
   await wait('.quota-actions .primary')
   await wait('.local-clients button')
   await capture('installed')
   await click('.local-clients button[aria-expanded]')
   await capture('installed-all')
   await run("[...document.querySelectorAll('.local-clients button')].find(e=>e.innerText.includes('Grok Build')).click()")
   await wait('.connection-detail')
   const detail=()=>run("document.querySelector('.connection-detail').innerText")
   const both=async name=>{
     for(const theme of ['light','dark']){
       await run(`document.documentElement.dataset.theme='${theme}'`)
       await capture(name+'-'+theme)
     }
   }
   await wait('[data-state=modelUnverified]')
   await click('.form-actions .primary')
   await both('grok')
   await click('.connection-detail>button')
   assert.ok((await run('document.documentElement.dataset.guide')).startsWith('https://docs.grok.com/'))
   assert.equal(await run("document.querySelectorAll('[data-state=modelUnverified]').length"),11)
   assert.equal((await run("document.querySelector('dialog').innerText")).split(translate(lang,'cliMissing')).length,2)
   assert.ok((await detail()).includes(translate(lang,'setupGrok')))
   const install=async state=>{
     await run(`document.documentElement.dataset.grok='${state}';window.dispatchEvent(new Event('focus'))`)
     await delay(100)
   }
   await install('installed')
   assert.ok((await detail()).includes(translate(lang,'cliFound')))
   assert.ok(!(await detail()).includes(translate(lang,'cliMissing')))
   await click('.form-actions .primary')
   await wait('.connection-tools [data-state=connected]')
   await both('grok-connected')
   assert.ok((await detail()).includes(translate(lang,'clientListing')))
   assert.equal(await run("document.querySelectorAll('[data-state=modelUnverified]').length"),11)
   assert.equal(await run("document.querySelector('.client-readings strong').innerText"),'87%')
   await install('removed')
   assert.ok((await detail()).includes(translate(lang,'cliMissing')))
   assert.ok(!(await detail()).includes(translate(lang,'cliFound')))
   assert.ok(!(await detail()).includes(translate(lang,'readingReady')))
   await click('.connection-tools button')
   await open('Meta Muse Code')
   await wait('.connection-result')
   await both('muse')
   await click('.connection-detail>button')
   assert.equal(await run('document.documentElement.dataset.guide'),'https://dev.meta.ai/docs/muse-code')
   for(const key of ['appHint','emptyDirectory','cliMissing','setupMetaMuse'])assert.ok((await detail()).includes(translate(lang,key)))
   assert.ok(!(await detail()).includes(translate(lang,'noModels')))
   await click('.form-actions .primary')
   await wait('[data-state=signInNeeded]')
   assert.ok((await detail()).includes(translate(lang,'clientSignedOut')))
   await both('signed-out')
   assert.ok((await detail()).includes(translate(lang,'cliFound')))
   await click('.form-actions .primary')
   await wait('.connection-tools [data-state=noPlanReading]')
   assert.ok((await detail()).includes(translate(lang,'museNoAllowance')))
   assert.ok((await detail()).includes('muse usage --json · no_allowance'))
   assert.ok(!(await detail()).includes(translate(lang,'museReady')))
   assert.ok(!(await detail()).includes(translate(lang,'loginUnknown')))
   assert.equal(await run("document.querySelectorAll('.client-readings strong').length"),0)
   await both('no-allowance')
   assert.equal(await run("document.querySelectorAll('[data-state=modelUnverified]').length"),2)
   assert.ok((await detail()).includes(translate(lang,'clientListing')))
   for(const [error,badge] of [['museApiKey','apiKey'],['museNoUsage','noReadings']]){
     await click('.form-actions .primary')
     await wait('.connection-tools [data-state='+badge+']')
     assert.ok((await detail()).includes(translate(lang,error)))
     assert.ok((await detail()).includes(translate(lang,'clientResponded')))
     for(const key of ['loginVerified','readingReady','clientListing','museReady'])assert.ok(!(await detail()).includes(translate(lang,key)))
     assert.equal(await run("document.querySelectorAll('.client-readings,.setup-client').length"),0)
     await both(error)
   }
   await click('.form-actions .primary')
   await wait('.connection-tools [data-state=connected]')
   assert.ok((await detail()).includes(translate(lang,'readingReady')))
   assert.ok(!(await detail()).includes(translate(lang,'cliMissing')))
   assert.deepEqual(await run("[...document.querySelectorAll('.client-readings strong')].map(e=>e.innerText)"),['74%','0%'])
   await both('verified')
   await click('.connection-tools button')
   await open('GitHub Copilot')
   await wait('.copilot-auto')
   assert.ok(!(await detail()).includes(translate(lang,'copilotHelp')))
   assert.deepEqual(await run("[...document.querySelectorAll('.client-readings strong')].map(e=>e.innerText)"),['0%','100%',translate(lang,'unlimitedWindow')])
   assert.ok(!(await detail()).includes(translate(lang,'clientListing')))
   await both('copilot-auto')
   await click('.connection-tools button')
   await open('Codex')
   await wait('.client-readings strong')
   assert.equal(await run("document.querySelector('.client-readings strong').innerText"),'45%')
   assert.doesNotMatch(await detail(),/1970/)
   await both('codex-usage')
   for(const [name,code,help] of [
     ['Tencent TokenHub Personal','tccliProfile','setupTokenhub'],
     ['Kimi Code','kimiRegion','kimiLogin'],
     ['Kiro','clientSignedOut','builderLogin'],
     ['Google Antigravity','clientSignedOut','setupAntigravity']
   ]){
     await click('.connection-tools button')
     await open(name)
     await wait('.connection-result')
     for(const key of name==='Kiro'?['cliFound',help]:['cliFound',code,help])assert.ok((await detail()).includes(translate(lang,key)),name+' '+key)
     assert.ok(!(await detail()).includes(translate(lang,'cliMissing')))
     await both('cli-'+code+'-'+help)
   }
   await click('.connection-tools button')
   await run("document.documentElement.dataset.wizard='1';window.dispatchEvent(new Event('focus'))")
   await delay(100)
   await open('Kimi Code')
   await wait('.setup-client:disabled')
   await both('region')
   await run("const s=document.querySelector('.client-onboarding select');s.value='global';s.dispatchEvent(new Event('change',{bubbles:true}))")
   await wait('.setup-client:enabled')
   await click('.connection-tools button')
   await open('Meta Muse Code')
   await wait('.setup-client:enabled')
   await click('.setup-client')
   await wait('.client-onboarding [role=alert]')
   assert.equal((await detail()).split(translate(lang,'museKeychain')).length,2)
   await both('muse-keychain')
   await click('.connection-tools button')
   await open('Grok Build')
   await wait('.setup-client')
   assert.ok((await detail()).includes('2.0.31'))
   await both('install')
   await click('.setup-client')
   await wait('.client-onboarding[role=status] button')
   await both('install-progress')
   await click('.client-onboarding button')
   await wait('.setup-client:enabled')
   await click('.setup-client')
   await wait('.client-readings strong')
   assert.equal(await run("document.querySelector('.client-readings strong').innerText"),'93%')
   await both('setup-complete')
   assert.ok((await detail()).includes(translate(lang,'clientListing')))
 }
}
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1250,height:820,frame:false,enableLargerThanScreen:true,
   webPreferences:{preload,partition:'quota-test',offscreen:true,backgroundThrottling:false}})
 try{
   await test(win)
 }finally{
   win.destroy()
   rmSync(directory,{recursive:true})
 }
}).then(()=>app.quit(),error=>{
 console.error(error)
 app.exit(1)
})
