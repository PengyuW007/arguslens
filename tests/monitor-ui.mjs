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
 const excluded={}
 const savedKeys={}
 const meters=[{id:'codex',at:Date.now(),rows:[{period:'hours',hours:5,value:45}]},{id:'cursor',notice:'cachedAccount'}]
 let fail=true
 contextBridge.exposeInMainWorld('lens',{
   language:async next=>next||new URLSearchParams(location.search).get('lang'),
   save:async({id,workspace,key})=>{
     if(id!=='qwen-cn'||workspace!=='llm-demo'||key!=='synthetic')return 'failed'
     savedKeys[id]=true
     meters.push({id,at:Date.now(),left:null,rows:[{models:['qwen-'+ 'long-'.repeat(38)],limits:[{
       account:[{amount:300,period:60,unit:'requests'}],workspace:[{amount:50000,period:6,unit:'tokens'}]
     }]}]})
     return 'saved'
   },
   dashboard:async()=>({rows:[],sessions:[],excluded,savedKeys,meters:meters.filter(m=>!excluded['monitor:'+m.id])}),
   catalog:async()=>({at:0,providers:{openai:{id:'openai',models:{
     example:{id:'example',name:'Example model',limit:{context:128000,output:8192},cost:{},modalities:{},reasoning:true,tool_call:false}
   }}},failed:false}),
   discover:async()=>({configuration:['openai','opencode','cursor','local-'.repeat(28)].map(provider=>({provider,model:'example'})),history:[],plugin:[],warnings:[]}),
   monitoring:async({uid,state})=>{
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
     assert.deepEqual(await run(`[...document.querySelectorAll('dialog,.provider-row,.monitor-control,.connection-detail,.connection-filters,.model-summary,.source-status,.model-features')]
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
   assert.ok(await run("document.querySelector('.model-rates').innerText.includes('300 requests / 60 s')"))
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
   assert.ok(await run("document.querySelector('.model-rates').innerText.includes('tokens / 6 s')"))
   await run("document.querySelector('dialog').close()")
   await click('.quota-switch button:first-child')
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
