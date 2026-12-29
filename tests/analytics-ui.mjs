// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {translate} from '../src/shared/i18n.ts'


const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-analytics-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const params=new URLSearchParams(location.search)
 const state=params.get('state')
 const now=Date.now()
 const meters=[{id:'codex',left:67,at:now,rows:[{period:'hours',hours:5,value:67,reset:now+7200000},{value:85}]},
   {id:'go',left:9,at:now,rows:[{period:'hours',hours:5,value:9,reset:now+3600000}]}]
 function dashboard(view){
   const interval=view?.interval
   if(!interval||interval==='tasks')return {sessions:[],rows:[],meters}
   if(state==='error')throw Error()
   if(typeof interval==='string')return {interval,at:now,buckets:[]}
   const days=Array.from({length:interval},(_,i)=>new Date(Date.parse(view.to)-(interval-i-1)*86400000).toISOString().slice(0,10))
   const rows=[]
   if(state!=='empty')for(const [i,day] of ['',...days].entries()){
     const lastDay=interval===7&&i===interval
     for(let j=0;j<(lastDay?1:7);j++){
       const provider=j===1?'opencode-go':'openai'
       const model=['gpt-5.2','deepseek-v4.1-flash','gpt-5-mini','gpt-5.1','model-'.repeat(20),'gpt-4.1','gpt-4o'][j]
       const project=['/work/private/ArgusLens','Mobile','Notes','Design system','API','Sync','long-'.repeat(40)][j]
       const calls=i?Math.round((7-j)*(4+2*Math.sin(i)+Math.sin(i*1.6))):200
       const recorded=j===1?0:calls
       rows.push({day,project,model,provider,calls,recorded,catalogPrice:0,unpriced:0,subscription:calls-recorded,
         inputVolume:recorded*100,cacheRead:recorded*(i?70:60),usd:lastDay?117.7122044:recorded*0.064,tokens:calls*121000,elapsed:recorded*1847,timed:recorded})
     }
   }
   const activity=['openai','opencode-go'].map(provider=>{
     const hours=Array(168).fill(0)
     for(const r of rows)if(r.day&&r.provider===provider){
       const day=(new Date(r.day).getUTCDay()+6)%7
       for(let i=0;i<r.calls;i++)hours[24*day+(i*5+r.calls)%24]++
     }
     return {provider,hours}
   })
   const hourly=interval===1?rows.filter(r=>r.day).map((r,i)=>({...r,hour:i})):[]
   return {interval,days,rows,hourly,at:now,activity,...(state==='partial'?{error:'historySchema',historyErrors:['Codex']}:{})}
 }
 contextBridge.exposeInMainWorld('lens',{language:async next=>next||params.get('lang'),dashboard:async view=>dashboard(view),
   routingCheck:async()=>({opencode:true,detected:true,models:[{ref:'opencode-go/gpt-6-luna',source:'configuration',free:false}]})})
`)

async function test(win,width,height,lang){
 const run=code=>win.webContents.executeJavaScript(code)
 const click=selector=>run("document.querySelector('"+selector+"').click()")
 async function until(condition){
   for(let i=0;i<120;i++){
     if(await run(condition))return
     await delay(25)
   }
   assert.fail(condition)
 }
 async function load(state){
   await win.loadFile('../out/renderer/index.html',{query:{lang,state}})
   await until("document.querySelector('.task-page')")
   await click('nav button:nth-child(3)')
   await until("document.querySelector('.analytics-page')")
 }
 async function capture(state){
   await delay(100)
   assert.ok(await run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'))
   if(!process.env.ARGUSLENS_PREVIEW)return
   // Offscreen capturePage can fail on Windows. Request a fresh paint for each preview.
   const frame=once(win.webContents,'paint',{signal:AbortSignal.timeout(5000)})
   win.webContents.invalidate()
   const [,,image]=await frame
   assert.deepEqual(image.getSize(),{width,height})
   writeFileSync(join(process.env.ARGUSLENS_PREVIEW,[state,lang,width].join('-')+'.png'),image.toPNG())
 }
 async function checkToolbar(view){
   const {label,aligned,hasModes}=await run(`(()=>{
     const bar=document.querySelector('.chart-panel .detail-bar')
     const note=bar.querySelector('small')
     const rect=el=>el.getBoundingClientRect()
     const row=rect(bar),heading=rect(bar.firstElementChild),info=rect(note)
     const modes=bar.querySelector('.chart-modes')?.getBoundingClientRect()
     const trigger=rect(bar.querySelector('.chart-actions .export-trigger'))
     const adjacent=(a,b)=>b.left>a.right && b.left-a.right<=16
     const centered=box=>Math.abs(box.top+box.height/2-row.top-row.height/2)<1
     return {label:note.textContent,hasModes:!!modes,
       aligned:heading.left===row.left && adjacent(heading,info) && note.scrollWidth<=note.clientWidth &&
         info.right<(modes??trigger).left && trigger.right===row.right &&
         [heading,info,trigger].every(centered) && trigger.height===row.height &&
         (!modes || (adjacent(modes,trigger) && modes.height===trigger.height && centered(modes)))}
   })()`)
   assert.ok(aligned,'Keep chart details on the left and aligned actions at the right edge in '+view)
   assert.equal(hasModes,view!=='heat')
   if(view==='cost')assert.ok(label.startsWith(translate(lang,'pricedCalls')))
   else if(view==='daily')assert.equal(label,translate(lang,'usageTokens'))
   else assert.equal(label,await run("document.querySelector('.clock-status small').textContent"))
 }
 win.setContentSize(width,height)
 await load('full')
 const bars=n=>until("document.querySelectorAll('.daily-chart button').length==="+n)
 await bars(24)
 assert.equal(await run("document.querySelector('.daily-chart').dataset.mode"),'bar')
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.chart-modes button'),b=>b.textContent)"),
   ['chartBar','chartLine','chartBoth'].map(key=>translate(lang,key)))
 assert.equal(await run("document.querySelector('.chart-modes').ariaLabel"),translate(lang,'chartMode'))
 await checkToolbar('hourly')
 assert.ok(await run("document.querySelector('.chart-legend').textContent.includes("+JSON.stringify(translate(lang,'chartMissing'))+")"))
 assert.ok(await run("document.querySelector('.daily-chart button:nth-of-type(8)').ariaLabel.includes("+JSON.stringify(translate(lang,'chartMissing'))+")"))
 for(const [index,mode] of [[2,'line'],[3,'both'],[1,'bar']]){
   await click('.chart-modes button:nth-child('+index+')')
   assert.equal(await run("document.querySelector('.daily-chart').dataset.mode"),mode)
   assert.equal(await run("!!document.querySelector('.chart-line')"),mode!=='bar')
 }
 await click('.chart-modes button:nth-child(3)')
 await capture('tokens-hourly-both')
 assert.equal(await run("localStorage.getItem('costChartMode')"),'both')
 await click('.analysis-heading .usage-tabs button:last-child')
 await bars(24)
 assert.equal(await run("document.querySelector('.daily-chart').dataset.mode"),'both')
 assert.equal(await run("document.querySelector('.chart-panel h3').textContent"),translate(lang,'hourlyCost')+' · USD')
 await checkToolbar('cost')
 await capture('cost-hourly-both')
 assert.equal(await run("document.querySelector('.daily-chart button:nth-of-type(2)').dataset.state"),'unpriced')
 assert.equal(await run("document.querySelector('.daily-chart button:nth-of-type(8)').dataset.state"),'missing')
 await run("document.querySelector('.daily-chart button').focus();document.activeElement.click()")
 await until("document.querySelector('.task-path button')")
 await click('.task-path button')
 await bars(24)
 assert.equal(await run("document.querySelector('.daily-chart').dataset.mode"),'both')
 await click('.chart-modes button:nth-child(2)')
 await capture('cost-hourly-line')
 await click('.chart-modes button:first-child')
 await capture('cost-hourly-bar')
 await click('.analysis-heading .usage-tabs button:first-child')
 const bounds=()=>run(`(()=>{
   const rect=selector=>{const {left,right,top}=document.querySelector(selector).getBoundingClientRect();return [left,right,top].map(Math.round)}
   return [rect('.usage-filters'),rect('.usage-filters .filter-trigger'),rect('.usage-filters .picker:last-child')]
 })()`)
 const initial=await bounds()
 assert.ok(await run("!!document.querySelector('.chart-panel .export-trigger')&&!document.querySelector('.analysis-heading .export-trigger')"))
 assert.match(await run("document.querySelector('.token-summary article:nth-child(2) b').textContent"),/M$/)
 assert.match(await run("document.querySelector('.rank-row span:last-of-type').textContent"),/M$/)
 await click('.usage-filters .filter-trigger')
 await run(`(()=>{
   const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set
   document.querySelectorAll('.date-popup input').forEach((input,i)=>{
     set.call(input,i?'2023-12-28':'2022-12-28')
     input.dispatchEvent(new Event('input',{bubbles:true}))
   })
 })()`)
 await click('.apply-dates')
 await bars(366)
 assert.equal(await run("document.querySelector('.daily-chart small').textContent"),'2022-12-28')
 const crossYear=async()=>{
   assert.deepEqual(await bounds(),initial)
   assert.equal(await run("document.querySelector('.cross-year').textContent"),'2022/12/28–2023/12/28')
   assert.ok(await run(`(()=>{
     const label=document.querySelector('.cross-year')
     const style=getComputedStyle(label)
     if(style.fontSize!=='12px'||style.fontFamily!==getComputedStyle(document.body).fontFamily)return false
     const text=document.createRange()
     text.selectNodeContents(label)
     const box=label.getBoundingClientRect(), line=text.getBoundingClientRect()
     return text.getClientRects().length===1 && line.left>=box.left && line.right<=box.right
   })()`),'Both dates must fit on one line in the standard 12px interface font')
 }
 await crossYear()
 await click('nav button:first-child')
 await until("document.querySelector('.task-page')")
 await crossYear()
 await click('nav button:nth-child(3)')
 await bars(366)
 await click('.usage-filters .filter-trigger')
 await click('.date-popup>div button:nth-child(4)')
 await bars(30)
 await checkToolbar('daily')
 await capture('usage-month')
 await click('.usage-filters .filter-trigger')
 await click('.date-popup>div button:nth-child(3)')
 await bars(7)
 await until("document.querySelectorAll('.usage-split article').length===2")
 assert.ok(await run("document.documentElement.scrollHeight<=innerHeight"))
 await capture('usage')
 await click('.chart-panel .usage-tabs button:last-child')
 await until("document.querySelectorAll('.heat-grid button').length===168")
 await checkToolbar('heat')
 await capture('heatmap')
 await click('.heat-grid button[aria-disabled=false]')
 await until("document.querySelector('.task-path button')")
 assert.deepEqual(await bounds(),initial)
 await click('.task-path button')
 await until("document.querySelector('.heat-grid')")
 await click('.analysis-heading .usage-tabs button:last-child')
 await bars(7)
 await checkToolbar('cost')
 await capture('cost')
 await click('.chart-modes button:nth-child(3)')
 await capture('cost-both')
 const last="document.querySelector('.daily-chart button:last-child')"
 const tip=await run(last+'.dataset.tooltip')
 assert.ok(tip.endsWith('$117.71'),tip)
 assert.ok((await run(last+'.ariaLabel')).endsWith(tip))
 const hint=()=>run("document.querySelector('.analytics-page .number-hint:not([hidden])')?.textContent")
 await run(last+".dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))")
 assert.equal(await hint(),tip)
 await capture('cost-tooltip')
 await run(last+".dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))")
 assert.equal(await hint(),undefined)
 // Offscreen windows can change the active element without firing focus events.
 win.webContents.debugger.attach()
 try{
   await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true})
   await run(last+".focus({preventScroll:true})")
   assert.equal(await hint(),tip)
   await run(last+".blur()")
 }finally{win.webContents.debugger.detach()}
 assert.ok(await run("Array.from(document.querySelectorAll('.rank-row')).every(row=>row.title===row.ariaLabel && row.querySelector('b').scrollWidth<=row.querySelector('b').clientWidth)"))
 assert.equal(await run("document.querySelector('.token-summary article:nth-child(3) b button').ariaLabel"),'$117.71')
 await click('.chart-modes button:nth-child(2)')
 await capture('cost-line')
 await click('.chart-modes button:first-child')
 assert.ok(await run("!document.querySelector('.daily-chart button').dataset.tooltip.includes(document.querySelector('.daily-chart button small').textContent)"))
 await click('.daily-chart button')
 await until("document.querySelector('.task-path button')")
 await click('.task-path button')
 await bars(7)
 assert.equal(await run("document.querySelector('.analysis-heading .usage-tabs button:last-child').ariaPressed"),'true')
 await click('.analysis-heading .usage-tabs button:first-child')
 await until("document.querySelector('.heat-grid')")
 await click('.chart-panel .usage-tabs button:first-child')
 await click('.analysis-heading>button')
 await until("document.querySelector('.analysis-projects button')")
 await click('.analysis-projects button')
 await until("document.querySelectorAll('.analysis-projects summary').length===7")
 await click('.analysis-projects details:last-child summary')
 assert.equal(await run("document.querySelector('.analysis-projects summary span:last-child').title"),translate(lang,'durationSeconds').replace('{n}','1.85'))
 assert.ok(await run(`(()=>{
   const edges=row=>Array.from(row.children,cell=>cell.getBoundingClientRect().right)
   const header=document.querySelector('.analysis-projects>.project-line')
   const expected=edges(header)
   const bounds=header.getBoundingClientRect()
   const rows=document.querySelectorAll('.analysis-projects summary,.analysis-projects details[open] .project-line')
   return expected[1]-bounds.left<bounds.width*.4&&
     Array.from(rows).every(row=>edges(row).every((right,i)=>Math.abs(right-expected[i])<1))&&
     Array.from(document.querySelectorAll('.project-line>:not(:first-child)')).every(cell=>cell.scrollWidth<=cell.clientWidth)
 })()`),'Keep prices near project names and align the header, summaries and expanded model rows')
 await capture('project')
 await click('.usage-dialog form button')
 await click('.usage-filters .filter-trigger')
 await click('.date-popup>div button:nth-child(5)')
 await bars(90)
 await click('.usage-filters .picker:last-child .filter-trigger')
 await click('.provider-popup button:last-child')
 await until("document.querySelector('.provider-popup button:last-child').ariaPressed==='true'")
 for(const language of [lang==='zh'?'en':'zh',lang]){
   await click('header [lang='+language+']')
   await until("document.querySelector('nav button:nth-child(3)').textContent==="+JSON.stringify(translate(language,'analytics')))
   assert.equal(await run("document.querySelector('.export-trigger').ariaLabel"),translate(language,'analyticsExport'))
   assert.equal(await run("document.querySelector('.export-trigger').title"),translate(language,'analyticsExport'))
   assert.equal((await run("document.querySelector('.export-trigger').textContent")).trim(),translate(language,'dailyExport'))
   await bars(90)
 }
 await capture('plan')
 await run(`
   const create=URL.createObjectURL.bind(URL)
   URL.createObjectURL=blob=>{window.contents=blob.text();window.mime=blob.type;return create(blob)}
   HTMLAnchorElement.prototype.click=function(){window.filename=this.download}
   void 0
 `)
 await click('.export-trigger')
 assert.ok(await run(`(()=>{
   const box=document.querySelector('.export-trigger').getBoundingClientRect()
   const menu=document.querySelector('#export-formats').getBoundingClientRect()
   return Math.abs(menu.right-box.right)<1 && Math.abs(menu.top-box.bottom-6)<1
 })()`),'Align the export menu below its button')
 await capture('export-menu')
 await click('#export-formats button:first-child')
 await until("!document.querySelector('#export-formats:popover-open')")
 assert.match(await run('window.filename'),/^ArgusLens-.*\.csv$/)
 assert.match(await run('window.mime'),/^text\/csv/)
 const csv=await run('window.contents')
 const columns=['usageDate','estimatedCost','usageTokens','usageCalls','averageSeconds','timedCalls','pricedCalls','planCalls','unpricedCalls']
 assert.equal(csv.split('\r\n')[0],columns.map(key=>translate(lang,key)).join(','))
 assert.equal(csv.split('\n').length,91)
 assert.doesNotMatch(csv,/private|Mobile|opencode-go/)
 assert.ok(csv.split('\n').slice(1).every(line=>line.split(',')[1]===''))
 await click('.export-trigger')
 await click('#export-formats button:last-child')
 await until("!document.querySelector('#export-formats:popover-open')")
 assert.match(await run('window.filename'),/^ArgusLens-.*\.json$/)
 assert.equal(await run('window.mime'),'application/json')
 const json=await run('window.contents')
 assert.doesNotMatch(json,/private|Mobile|opencode-go/)
 const days=JSON.parse(json)
 assert.equal(days.length,90)
 assert.deepEqual(days.map(row=>Object.values(row).join(',')),csv.split('\r\n').slice(1))
 assert.ok(days.every(r=>r.averageSeconds===null&&r.estimatedUsd===null&&r.calls===r.planCalls))
 await click('nav button:nth-child(2)')
 await until("document.querySelectorAll('.pace').length===2")
 await capture('quota')
 await run("const field=document.querySelector('.view-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'Codex');field.dispatchEvent(new Event('input',{bubbles:true}))")
 await until("document.querySelectorAll('.provider-trends').length===1")
 for(const trigger of ['.quota-summary','.card-toggle']){
   if(trigger==='.card-toggle')await click('.quota-switch button:last-child')
   await click(trigger)
   await until(`document.querySelector('${trigger}').ariaExpanded==='false'`)
   assert.ok(await run(`(()=>{
     const button=document.querySelector('.quota-title .provider-trends')
     const name=document.querySelector('${trigger}').getBoundingClientRect()
     const rect=button.getBoundingClientRect()
     return button.ariaLabel.includes('Codex')&&!button.parentElement.closest('button')&&
       rect.left>=name.right && rect.left-name.right<14 && rect.top<name.bottom && rect.bottom>name.top
   })()`),'Keep the trend shortcut next to the collapsed subscription name')
   await click('.provider-trends')
   await until("document.querySelector('.usage-filters .picker:last-child .filter-trigger')?.title==='OpenAI'")
   await click('.analytics-back')
   await until(`document.querySelector('${trigger}')?.ariaExpanded==='false'`)
   assert.equal(await run("document.querySelector('.view-search input').value"),'Codex')
   await click(trigger)
 }
 await click('.quota-switch button:first-child')
 await click('.quota-actions .primary')
 await until("document.querySelector('#quota-menu:popover-open')")
 await click('#quota-menu .routing-open')
 await until("document.querySelector('dialog.routing-settings[open] .routing-tools')")
 await capture('settings')
 await click('.routing-tools button:last-child')
 await until("document.querySelector('dialog.routing-settings[open] .records-page')")
 assert.equal(await run("document.querySelector('.records-tools button')"),null)
 await load('partial')
 await until("document.querySelector('.analytics-page .dashboard-error')?.textContent.includes('Codex')")
 assert.ok(await run("document.querySelector('.export-trigger').disabled && !!document.querySelector('.token-summary')"))
 await capture('partial')
 for(const state of ['empty','error']){
   await load(state)
   const expected=state==='empty'?translate(lang,'noUsage'):translate(lang,'unavailableSources').replace('{sources}',translate(lang,'history'))
   await until("document.querySelector('.analytics-page .empty')?.textContent==="+JSON.stringify(expected))
   assert.ok(await run("!document.querySelector('.export-trigger')"))
   await capture(state)
 }
 console.log('Analytics passed',lang,width,height)
}

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,frame:false,enableLargerThanScreen:true,
   webPreferences:{preload,partition:'analytics-test',offscreen:true,backgroundThrottling:false}})
 try{
   for(const [width,height] of [[940,650],[1250,820]]){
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
