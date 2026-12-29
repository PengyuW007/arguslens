// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {routingModels,FREE} from '../src/opencode/policy.js'
import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {displayValue,routingNote,translate} from '../src/shared/i18n.ts'

const recent=[
 {session:'ae92c15f',kind:'prompt',reason:'go',go:68,codex:92,tier:'high',model:'opencode-go/gpt-6-luna#high'},
 {session:'b0e3117a',kind:'child',reason:'codex',go:0,codex:92,tier:'low',model:'openai/gpt-6-luna#low'},
 {session:'ae92c15f',kind:'delegate',reason:'go',go:72,codex:92,tier:'low',model:'opencode-go/deepseek-v4.1-flash#low'},
 {session:'8dc57210',kind:'continue',reason:'go-save',go:8,codex:90,tier:'high',model:'opencode-go/gpt-6-luna#medium'},
 {session:'de2097ac',kind:'retry',reason:'codex-save',go:0,codex:6,tier:'xhigh',model:'openai/gpt-5.6-luna#high'},
 {session:'24dce8b9',kind:'guard',reason:'codex',go:null,codex:84,tier:'medium',model:'openai/gpt-6-luna#medium'},
 {session:'9cb3ff10',kind:'retry',reason:'free',go:0,codex:0,tier:'low',model:'opencode/big-pickle'},
 {session:'73aa1d2c',kind:'guard',reason:'stop',go:0,codex:null,tier:'high',model:null},
 {reason:'refresh-error'},{reason:'loaded'}
]
const unusual={session:'long-session-'.repeat(6),kind:'custom-event',reason:'custom-reason-'.repeat(4),
 model:'example/'+'long-model-'.repeat(10)+'#low',tier:'extended-'.repeat(6)}
const notes=['','Go quota exhausted','','','Go rate limit reached','Go quota unknown',
 'Go quota exhausted / Codex quota exhausted','Go quota exhausted / Codex quota unknown']
const agents=['go-auto','go-dev','explore','go-expert','go-deep','go-auto','go-auto','go-dev']
const sample=recent.map((event,i)=>({...event,agent:agents[i],note:notes[i]}))
sample[4].go=42
const events=[...sample,...sample,...recent,{...unusual,agent:'agent-'.repeat(10),note:'Other reason'}]
 .map((event,i)=>({...event,at:new Date(2026,11,23,9,32,15-i*23).getTime()})).reverse()

const candidates=Object.entries(routingModels).flatMap(([provider,ids])=>ids.map(id=>({ref:provider+'/'+id,free:provider===FREE})))
const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-records-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const params=new URLSearchParams(location.search)
 const state=params.get('state')
 let scans=0
 let installed=['full','error'].includes(state)
 const events=${JSON.stringify(events)}
 contextBridge.exposeInMainWorld('lens',{
   language:async next=>next||params.get('lang'),
   discover:async()=>({configuration:[],plugin:[],history:[],warnings:[]}),
   catalog:async()=>({at:0,providers:{},failed:false}),
   enable:async free=>{
     if(state!=='free'||free!==true)return 'failed'
     installed=true
     return 'enabled'
   },
   restore:async()=>{installed=false;return 'restored'},
   routingCheck:async()=>state==='failure'&&scans++===0?'failed':{
     opencode:!['codex','pair','none','full'].includes(state),
     models:${JSON.stringify(candidates)}.map(m=>({...m,source:state==='multi'&&!m.free?'history':['codex','single'].includes(state)&&m.ref==='openai/gpt-6-luna'?
       'configuration':state==='free'&&m.free?'plugin':undefined})),detected:state!=='none'},
   dashboard:async()=>({rows:[],sessions:[],meters:state==='pair'?[{id:'claude-code',notice:'statusLineWaiting'},{id:'cursor',notice:'cachedAccount'}]:
     [{id:'codex',error:state==='codex'?'codexSignedOut':'codexMissing'}],
     installed,events:state==='empty'?[]:events,error:state==='error'?'dbError':undefined})
 })
`)

async function test(win,width,height,lang){
 const run=code=>win.webContents.executeJavaScript(code)
 const t=key=>translate(lang,key)
 const value=key=>displayValue(lang,key)
 async function until(condition){
   for(let i=0;i<100;i++){
     if(await run(condition))return
     await delay(25)
   }
   assert.fail(condition)
 }
 async function checkPreferences(){
   async function press(keyCode){
     win.webContents.sendInputEvent({type:'keyDown',keyCode})
     if(keyCode==='Enter')win.webContents.sendInputEvent({type:'char',keyCode:'\r'})
     win.webContents.sendInputEvent({type:'keyUp',keyCode})
     await delay(50)
   }
   const click=selector=>run(`document.querySelector('${selector}').click()`)
   await click('[data-section=accountSettings]')
   await until("document.querySelector('.provider-row')")
   await run(`(()=>{
     const search=document.querySelector('.connection-tools input')
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'OpenRouter')
     search.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await until("document.querySelectorAll('.provider-row').length===1")
   await click('.provider-row')
   await until("document.querySelector('#monitor-key')")
   await run("document.querySelector('#monitor-key').value='synthetic';document.querySelector('.app-trigger').focus()")
   await press('Space')
   await until("document.activeElement.matches('#app-menu:popover-open .account-entry')")
   assert.equal(await run("document.querySelectorAll('.languages [lang=en]').length"),1)
   await press('Tab')
   await until("document.activeElement.matches('.app-language [lang=zh]')")
   if(lang==='zh')await press('Tab')
   await press('Enter')
   const next=lang==='zh'?'en':'zh'
   await until(`document.documentElement.lang.startsWith('${next}')`)
   await click('.theme-switch [value=dark]')
   await run("document.querySelector('.zone-picker > button').focus()")
   await press('Space')
   await until("document.querySelector('.zone-options input')")
   await press('Tab')
   await press('Escape')
   await until("document.activeElement.matches('#app-menu:popover-open .zone-picker > button[aria-expanded=false]')")
   await press('Space')
   await until("document.querySelector('.zone-results [value=UTC]')")
   await click('.zone-results [value=UTC]')
   await press('Escape')
   await until("document.activeElement.matches('.app-trigger')&&!document.querySelector('#app-menu:popover-open')")
   assert.equal(await run("document.querySelector('.clock-status small').textContent"),'UTC')
   assert.equal(await run("getComputedStyle(document.documentElement).colorScheme"),'dark')
   assert.equal(await run("document.querySelector('.preferences-heading button').innerText"),translate(next,'quota'))
   assert.equal(await run("document.querySelector('.preferences [aria-pressed=true]').dataset.section"),'accountSettings')
   assert.equal(await run("document.querySelector('#monitor-key').value"),'synthetic')
   await click('.connection-tools button')
   await until("document.querySelector('.connection-tools input')?.value==='OpenRouter'")
   await click('.app-trigger')
   await until("document.querySelector('#app-menu:popover-open .zone-picker')")
   await click('.theme-switch [value=system]')
   await click('.zone-picker > button')
   await until("document.querySelector('.zone-results button')")
   await click('.zone-results button')
   await click('.app-language [lang='+lang+']')
   await until(`document.documentElement.lang.startsWith('${lang}')`)
   await press('Escape')
   await until("!document.querySelector('#app-menu:popover-open')")
 }
 async function load(state){
   await win.loadFile('../out/renderer/index.html',{query:{lang,state}})
   await until("document.querySelector('.task-page')")
   assert.equal(await run("document.querySelectorAll('nav button').length"),4)
   await run("document.querySelector('nav button:nth-child(2)').click()")
   await until("document.querySelector('.quota-page')")
   assert.equal(await run("document.querySelector('nav button').textContent"),t('taskAnalysis'))
   if(['full','error','single','multi'].includes(state)){
     await until("document.querySelector('.routing-open')")
     await run("document.querySelector('.quota-actions .primary').click()")
     await until("document.querySelector('#quota-menu:popover-open')")
     if(state==='multi')await capture('quota-multi')
     await run("document.querySelector('.routing-open').click()")
   }else{
     if(state==='pair')await run(`(()=>{
       const search=document.querySelector('.view-search input')
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'Cursor')
       search.dispatchEvent(new Event('input',{bubbles:true}))
     })()`)
     await run("document.querySelector('.preferences-open').click()")
     await until("document.querySelector('.integrations .panel-heading button:enabled')")
     if(['pair','codex'].includes(state)){
       const first=await run("document.querySelector('.integration-row').dataset.tool")
       assert.equal(first,state==='pair'?'claude-code':'codex')
       await capture('integrations-'+state)
       await run("document.querySelector('.integration-row button').click()")
       await until("document.querySelector('.connection-detail')")
       await capture('manage-'+state)
       await run("document.querySelector('[data-section=alertSettings]').click()")
       await until("document.querySelector('.settings-alerts input')")
       await capture('alert-settings')
       await run("document.querySelector('[data-section=aboutApp]').click()")
       await until("document.querySelector('.preferences .legal')")
       await capture('settings-about')
       if(state==='pair')await checkPreferences()
     }
     await run("document.querySelector('.preferences-heading>button').click()")
     await until("document.querySelector('.quota-page')")
     assert.equal(await run("document.querySelector('.routing-open')"),null)
     assert.ok(!(await run("document.querySelector('.quota-page').textContent")).includes(t('quotaNote')))
     if(state==='pair'){
       assert.equal(await run("document.querySelector('.view-search input').value"),'Cursor')
       assert.ok(await run("document.activeElement.matches('.preferences-open')"))
       await run("document.querySelector('.quota-actions .primary').click()")
       await until("document.activeElement.matches('#quota-menu:popover-open button:only-child')")
       for(const keyCode of ['Down','Up']){
         win.webContents.sendInputEvent({type:'keyDown',keyCode})
         win.webContents.sendInputEvent({type:'keyUp',keyCode})
         assert.ok(await run("document.activeElement.matches('#quota-menu button:only-child')"))
       }
       await run("document.querySelector('#quota-menu').hidePopover()")
     }
     await run("document.querySelector('.preferences-open').click()")
     await until("document.querySelector('[data-tool=opencode] button')")
     await run("document.querySelector('[data-tool=opencode] button').click()")
   }
   await until("document.querySelector('.routing-settings')")
   if(!['full','error','empty'].includes(state))return
   await run("document.querySelector('.routing-tools button:last-child').click()")
   await until("document.querySelector('.records-card')")
   assert.deepEqual(await run('[document.documentElement.scrollWidth,document.documentElement.scrollHeight]'),[width,height])
 }
 async function capture(state){
   if(!process.env.ARGUSLENS_PREVIEW)return
   await delay(100)
   const image=await win.webContents.capturePage()
   writeFileSync(join(process.env.ARGUSLENS_PREVIEW,[state,lang,width].join('-')+'.png'),image.toPNG())
 }
 win.setContentSize(width,height)
 for(const state of ['none','failure','free','single','multi','pair','codex','unsupported']){
   await load(state)
   await until("document.querySelector('.routing-check button:enabled')")
   const enable="document.querySelector('.routing-body button.primary')"
   assert.equal(await run(enable+'.disabled'),!['single','multi'].includes(state))
   await capture('setup-'+state)
   if(state==='failure'){
     await run("document.querySelector('.routing-check button').click()")
     await until("document.querySelectorAll('.routing-model').length==="+candidates.length)
   }
   if(state==='free'){
     await run("document.querySelector('.routing-body input').click()")
     await until(enable+'.disabled===false')
     await run("document.querySelector('.routing-tools button:last-child').click()")
     await until("document.querySelector('.records-card')")
     await run("document.querySelector('.routing-tools button:first-child').click()")
     await until(enable+'.disabled===false')
     await run(enable+'.click()')
     await until("document.querySelector('.routing-body .form-actions button').textContent==="+JSON.stringify(t('restore')))
     await run("document.querySelector('.preferences-heading>button').click()")
     await until("document.querySelector('.routing-open')")
     assert.ok((await run("document.querySelector('.routing-open').textContent")).includes(t('manageRouting')))
     await run("document.querySelector('.quota-actions .primary').click()")
     await until("document.querySelector('#quota-menu:popover-open')")
     await run("document.querySelector('.routing-open').click()")
     await until("document.querySelector('.routing-body .form-actions button:enabled')")
     await run("document.querySelector('.routing-body .form-actions button').click()")
     await until("document.querySelector('.routing-check button:enabled')")
     assert.equal(await run(enable+'.disabled'),true)
     await run("document.querySelector('dialog.routing-settings').close()")
     await until("!document.querySelector('dialog.routing-settings')")
     await until("document.querySelector('.quota-page')")
     assert.equal(await run("document.querySelector('.routing-open')"),null)
   }
 }
 await load('full')
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.records-head th'),th=>th.textContent)"),
   [...['time','session','quotaSnapshot','trigger','routingAgent'].map(t),...['decision','fallbackReason','models','variant'].map(t)])
 assert.equal(await run("document.querySelectorAll('.record-row').length"),events.length)
 const rows=await run(`Array.from(document.querySelectorAll('.record-row'),row=>{
   const kind=row.cells[3].querySelector('.record-kind')
   return {kind:kind.textContent,background:getComputedStyle(kind).backgroundColor,
     agent:row.cells[4].textContent,reason:row.cells[5].textContent,note:row.cells[6].textContent,
     model:row.querySelector('.record-model').textContent,tier:row.querySelector('.record-tier').innerText,
     bars:row.querySelectorAll('.tier-bars rect[opacity="1"]').length,
     label:row.querySelector('.tier-bars')?.getAttribute('aria-label')}
 })`)
 const colors=new Set(rows.slice(0,6).map(row=>row.background))
 assert.equal(colors.size,1)
 assert.ok(!colors.has('rgba(0, 0, 0, 0)'))
 for(const [i,event] of events.toReversed().entries()){
   const row=rows[i]
   assert.equal(row.kind,value(event.kind==='prompt'?'new-task':event.kind||'system'))
   assert.equal(row.reason,value(event.reason))
   assert.equal(row.agent,event.agent||'—')
   assert.equal(row.note,event.note?routingNote(lang,event.note):
     ['codex','codex-save','free','stop'].includes(event.reason)?t('reasonMissing'):'—')
   const [name,variant]=event.model?.split('#')??[]
   assert.equal(row.model,name||(event.kind?t('noModel'):'—'))
   assert.equal(row.bars,['low','medium','high','xhigh'].indexOf(variant||event.tier)+1)
   if(row.bars)assert.ok(row.label.includes(value(variant||event.tier)))
   if(variant&&variant!==event.tier)assert.ok(row.label.includes(t('requestedTier')+' '+value(event.tier)))
 }
 assert.ok(await run(`[...document.querySelectorAll('.records-card, .record-row td, .record-kind')]
   .every(el=>el.scrollWidth<=el.clientWidth)`))
 assert.ok(!(await run("document.querySelector('.records-card').textContent.includes('—%')")))
 await capture('decisions')
 await run("document.querySelector('.records-card').scrollTop=10000")
 await capture('routing-long')
 const top="document.querySelector('.records-head th').getBoundingClientRect().top"
 const before=await run(top)
 await run("document.querySelector('.records-card').scrollTop=300")
 assert.equal(await run("document.querySelector('.records-card').scrollTop"),300)
 assert.equal(await run(top),before)
 await run("document.querySelector('.record-session').click()")
 await until("document.querySelectorAll('.record-row').length===6 && document.activeElement.value==='ae92c15f' && document.activeElement.selectionStart===0 && document.activeElement.selectionEnd===8")
 assert.equal(await run("document.querySelector('.records-tools [role=status]').textContent"),'6 / '+events.length)
 await capture('filtered')
 assert.ok(await run("document.querySelector('#app-menu .languages')&&!document.querySelector('.routing-settings .languages')"))
 assert.equal(await run("document.querySelector('.record-kind').textContent"),value('new-task'))
 assert.equal(await run("document.querySelector('.records-search input').value"),'ae92c15f')
 await win.webContents.insertText('  PICKLE  ')
 await until("document.querySelectorAll('.record-row').length===3 && document.querySelector('.record-model').textContent==='opencode/big-pickle'")
 await win.webContents.insertText('missing')
 await until("document.querySelector('.records-card .empty')")
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'})
 win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'})
 await until("document.querySelectorAll('.record-row').length==="+events.length)
 await load('empty')
 assert.equal(await run("document.querySelector('.records-card .empty').textContent"),t('noEvents'))
 await capture('routing-empty')
 await load('error')
 assert.equal(await run("!!document.querySelector('.dashboard-error')"),false)
 assert.equal(await run("document.querySelectorAll('.record-row').length"),events.length)
 await capture('routing-error')
 console.log('Routing records passed',lang,width,height)
}

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,frame:false,enableLargerThanScreen:true,
   webPreferences:{preload,partition:'records-test',offscreen:true,backgroundThrottling:false}})
 try{
   for(const [width,height] of [[940,650],[1250,820],[1920,1000]]){
     for(const lang of ['zh','en'])await test(win,width,height,lang)
   }
 }finally{
   win.destroy()
   rmSync(directory,{recursive:true})
 }
}).then(()=>app.quit(),error=>{
 console.error(error)
 app.exit(1)
})
