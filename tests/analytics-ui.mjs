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
 const now=Date.parse('2026-12-30T04:45Z')
 localStorage.setItem('arguslens.timeZone','America/Toronto')
 contextBridge.executeInMainWorld({func:at=>{Date.now=()=>at},args:[now]})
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
     if(day==='2026-12-13')continue
     // Keep overlapping dates comparable when switching between calendar ranges.
     const index=(Date.parse(day)-Date.parse('2025-12-28'))/86400000
     const lastDay=interval===7&&i===interval
     for(let j=0;j<(lastDay?1:7);j++){
       const provider=j===1?'opencode-go':'openai'
       const model=['gpt-5.2','deepseek-v4.1-flash','gpt-5-mini','gpt-5.1','model-'.repeat(20),'gpt-4.1','gpt-4o'][j]
       const project=['/work/private/ArgusLens','Mobile','Notes','Design system','API','Sync','long-'.repeat(40)][j]
       const calls=i?Math.round((7-j)*(4+2*Math.sin(index)+Math.sin(index*1.6))):200
       const recorded=j===1?0:calls
       rows.push({day,project,model,provider,calls,recorded,catalogPrice:0,unpriced:0,subscription:calls-recorded,
         inputVolume:recorded*100,cacheRead:recorded*(i?70:60),usd:lastDay?117.7122044:recorded*0.064,tokens:calls*121000,elapsed:recorded*1847,timed:recorded})
     }
   }
   const activity=Array.from(Map.groupBy(rows.filter(r=>r.day),r=>r.day+r.provider).values(),group=>{
     const {day,provider}=group[0]
     const hours=Array(24).fill(0)
     const seed=Date.parse(day)/86400000
     const calls=group.reduce((sum,r)=>sum+r.calls,0)
     hours[21]=Math.min(calls,seed%5*(provider==='openai'?2:1))
     // A sparse hour and occasional morning bursts exercise short and varied rankings.
     hours[6]=Math.min(calls-hours[21],seed%19===0?1:0)
     const remaining=calls-hours[21]-hours[6]
     const burst=seed%11===0?Math.floor(remaining/4):0
     hours[10]=burst
     for(let i=0;i<remaining-burst;i++){
       const hour=7+((i*7+seed+Math.floor(i/9))%14)
       hours[hour]++
     }
     return {day,provider,hours}
   })
   const hourly=interval===1?rows.filter(r=>r.day).map((r,i)=>({...r,hour:i})):[]
   return {interval,days,rows,hourly,at:now,activity,...(state==='partial'?{error:'historySchema',historyErrors:['Codex']}:{})}
 }
 contextBridge.exposeInMainWorld('lens',{language:async next=>next||params.get('lang'),dashboard:async view=>{
   if(view?.interval===Number(document.body.dataset.holdRange)){
     document.body.dataset.waiting='true'
     await new Promise(resolve=>document.addEventListener('release-range',()=>resolve(),{once:true}))
   }
   return dashboard(view)
 },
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
   const [,,paint]=await frame
   const image=paint.isEmpty()?await win.webContents.capturePage():paint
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
 async function custom(from,to){
   await click('.usage-filters .filter-trigger')
   await run(`(()=>{
     const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set
     document.querySelectorAll('.date-popup input').forEach((input,i)=>{
       set.call(input,${JSON.stringify([from,to])}[i])
       input.dispatchEvent(new Event('input',{bubbles:true}))
     })
   })()`)
   await click('.apply-dates')
 }
 await custom('2022-12-28','2023-12-28')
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
 await click('.chart-panel .usage-tabs button:last-child')
 const calendar=async n=>{
   await until("document.querySelectorAll('.chart-panel:not([inert]) .calendar-grid button').length==="+n)
   assert.ok(await run(`(()=>{
     const bar=document.querySelector('.chart-panel .detail-bar')
     const grid=document.querySelector('.calendar-grid')
     return document.querySelector('.heat-modes button').ariaPressed==='true' &&
       grid.getBoundingClientRect().bottom<innerHeight &&
       [bar,grid,...bar.querySelectorAll('small'),...grid.children].every(el=>
         el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1)
   })()`),'Fit the daily grid, labels and controls without scrolling')
 }
 const selectRange=async index=>{
   await click('.usage-filters .filter-trigger')
   await click('.date-popup>div button:nth-child('+index+')')
 }
 const dayButton=day=>`document.querySelector('.calendar-grid button[data-date="${day}"]')`
 const previewDay=async (day,name)=>{
   const el=dayButton(day)
   await run(el+".dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))")
   await until("!!document.querySelector('.date-heat .heat-detail')")
   assert.match(await run(el+'.ariaLabel'),/2026\/12\/10.*188/)
   assert.ok(await run(`(()=>{
     const tip=document.querySelector('.date-heat .heat-detail')
     const rect=tip.getBoundingClientRect()
     return tip.textContent.includes('2026/12/10')&&tip.textContent.includes('188')&&
       rect.left>=0&&rect.right<=innerWidth&&rect.bottom<document.querySelector('.chart-panel').getBoundingClientRect().top
   })()`))
   await capture(name)
   await run(el+".dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))")
   await until("!document.querySelector('.heat-detail')")
 }
 await calendar(30)
 await checkToolbar('heat')
 assert.equal(await run(dayButton('2026-12-13')+'.dataset.level'),'0')
 assert.equal(await run(dayButton('2026-12-13')+'.ariaDisabled'),'true')
 await run(dayButton('2026-12-13')+'.click()')
 assert.equal(await run("document.querySelectorAll('.calendar-outside').length"),5)
 assert.equal(await run(dayButton('2026-12-10')+".querySelector('b').textContent"),'188')
 await click('.usage-filters .picker:last-child .filter-trigger')
 await click('.provider-popup button:last-child')
 await until(dayButton('2026-12-10')+"?.querySelector('b').textContent==='40'")
 await run(dayButton('2026-12-10')+'.click()')
 await until("document.querySelector('.task-path button')")
 assert.equal(await run("document.querySelector('.usage-filters button').title"),'2026-12-10 · America/Toronto')
 await click('.task-path button')
 await calendar(30)
 assert.equal(await run(dayButton('2026-12-10')+".querySelector('b').textContent"),'40')
 await click('.usage-filters .picker:last-child .filter-trigger')
 await click('.provider-popup button:first-child')
 for(const theme of ['light','dark']){
   await click('.theme-switch button[value='+theme+']')
   await selectRange(4)
   await calendar(30)
   await capture('calendar-30-'+theme)
   await selectRange(5)
   await calendar(90)
   assert.equal(await run(dayButton('2026-10-01')+'.style.gridRow'),'4')
   await capture('calendar-90-'+theme)
   await previewDay('2026-12-10','calendar-90-hover-'+theme)
   await custom('2025-12-29','2026-12-29')
   await calendar(366)
   assert.equal(await run("document.querySelectorAll('.calendar-month').length"),12)
   assert.equal(await run(dayButton('2025-12-29')+'.style.gridColumn'),'2')
   assert.equal(await run(dayButton('2026-12-29')+'.style.gridColumn'),'54')
   await capture('calendar-year-'+theme)
   await previewDay('2026-12-10','calendar-year-hover-'+theme)
   await selectRange(1)
   await until("document.querySelectorAll('.heat-grid button').length===168")
   assert.equal(await run("document.querySelector('.heat-modes')"),null)
   await selectRange(3)
   await calendar(7)
   await capture('calendar-week-'+theme)
 }
 await custom('2012-01-01','2012-12-31')
 await calendar(366)
 assert.equal(await run(dayButton('2012-12-31')+'.style.gridColumn'),'55')
 win.webContents.debugger.attach()
 try{
   await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true})
   await run(dayButton('2012-02-22')+'.focus()')
   const press=key=>run("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'"+key+"'}))")
   await press('ArrowRight')
   await until("document.activeElement.dataset.date==='2012-02-29'&&!!document.querySelector('.heat-detail')")
   await press('ArrowDown')
   await until("document.activeElement.dataset.date==='2012-03-01'")
   await press('Escape')
   await until("!document.querySelector('.heat-detail')")
 }finally{win.webContents.debugger.detach()}
 await click('.heat-modes button:last-child')
 const cell=index=>"document.querySelectorAll('.heat-grid button')["+index+"]"
 const readyHours="document.querySelectorAll('.chart-panel:not([inert]) .heat-grid button').length===168"
 const hourPositions=()=>run(`Array.from(document.querySelectorAll('.heat-grid button'),button=>{
   const {x,y,width,height}=button.getBoundingClientRect()
   return [x,y,width,height]
 })`)
 await until(readyHours)
 const positions=await hourPositions()
 const hover=async index=>{
   await until(readyHours)
   // A history warning occupies an extra row above the chart.
   const horizontal=cells=>cells.map(([x,,width])=>[x,width])
   const axes=await run("!!document.querySelector('.dashboard-error')")?horizontal:cells=>cells
   assert.deepEqual(axes(await hourPositions()),axes(positions),'Keep all 168 hour cells aligned across ranges')
   assert.ok(await run(`Array.from(document.querySelectorAll('.heat-label')).every(el=>{
     const text=document.createRange()
     text.selectNodeContents(el.firstChild)
     const right=text.getBoundingClientRect().right
     const label=el.querySelector('span')
     text.selectNodeContents(label)
     const box=text.getBoundingClientRect()
     const gap=box.left-right
     const space=el.nextElementSibling.getBoundingClientRect().left-box.right
     if(gap<4||el.scrollWidth>el.clientWidth)return false
     if(label.textContent.startsWith('×'))return Math.abs(space-8)<1
     return gap<=8&&(!label.title||space>=4&&space<=10)
   })`),'Keep occurrence counts aligned beside the grid and dates close to the weekday')
   await run(cell(index)+".dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))")
   await until(cell(index)+".dataset.active==='true'")
   assert.ok(await run(`(()=>{
     const panel=document.querySelector('.heat-detail')
     const box=panel.getBoundingClientRect()
     const bar=document.querySelector('.chart-panel .detail-bar')
     return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<bar.getBoundingClientRect().top&&
       [panel,bar,...panel.querySelectorAll('*'),...bar.querySelectorAll('small')].every(el=>el.scrollWidth<=el.clientWidth+1)
   })()`),'Keep every date visible above the toolbar')
 }
 const entries=()=>run("Array.from(document.querySelectorAll('.heat-dates>div'),row=>[row.querySelector('time').dateTime,Number(row.querySelector('b').textContent)])")
 const shortHour=async day=>{
   assert.equal(await run("document.querySelector('.heat-detail time')?.dateTime"),day)
   assert.equal(await run("document.querySelector('.heat-detail i')"),null)
   const total=await run("document.querySelector('.heat-detail b:last-child').textContent")
   assert.ok(total&&(await run("document.querySelector('.heat-grid button[data-active=true]').ariaLabel")).endsWith(total))
 }
 const shift=down=>run("window.dispatchEvent(new KeyboardEvent('"+(down?'keydown':'keyup')+"',{key:'Shift'}))")
 const labels=()=>run("Array.from(document.querySelectorAll('.heat-label span'),el=>el.textContent)")
 const preset=async index=>{
   await selectRange(index)
   await until(readyHours)
 }
 // Hold one response across several paints, then supersede it with a different range.
 const snapshot=()=>run(`['.heat-range','.heat-label','.token-summary'].map(s=>document.querySelector(s).textContent)`)
 const before=await snapshot()
 await run("document.body.dataset.holdRange='30'")
 await selectRange(4)
 await until("document.body.dataset.waiting==='true'")
 for(let frame=0;frame<3;frame++){
   await run("new Promise(resolve=>requestAnimationFrame(resolve))")
   assert.ok(await run("!!document.querySelector('.analytics-page[aria-busy=true] .chart-panel[inert] .export-trigger')&&document.querySelector('.usage-split').inert"))
   assert.deepEqual(await snapshot(),before)
   assert.deepEqual(await hourPositions(),positions)
 }
 await preset(2)
 assert.equal((await labels())[0],'12/28')
 const yesterday=await snapshot()
 await run("delete document.body.dataset.holdRange;document.dispatchEvent(new Event('release-range'))")
 await run("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
 assert.deepEqual(await snapshot(),yesterday,'An older result must not replace a newer selection')
 assert.deepEqual(await hourPositions(),positions)
 for(const theme of ['light','dark']){
   await click('.theme-switch button[value='+theme+']')
   await preset(5)
   await hover(21)
   assert.equal((await labels())[0],'×13')
   assert.equal(await run("document.querySelector('.heat-stats')"),null)
   assert.equal((await entries()).length,13)
   assert.equal((await entries()).reduce((sum,[,n])=>sum+n,0),72)
   assert.match(await run(cell(21)+'.ariaLabel'),/21:00–22:00.*72/)
   assert.ok(await run("document.querySelector('.heat-detail').getBoundingClientRect().top>=document.querySelector('.token-summary').getBoundingClientRect().bottom"))
   await capture('heat-90-'+theme)
   await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
   await until("!document.querySelector('.heat-detail')")
   await preset(4)
   await hover(21)
   assert.equal(await run("document.querySelector('.heat-range').textContent"),translate(lang,'periodTotal')+' · 2026/11/30 – 2026/12/29')
   assert.deepEqual(await entries(),[['2026-11-30',6],['2026-12-07',12],['2026-12-14',3],['2026-12-21',9],['2026-12-28',0]])
   assert.match(await run(cell(21)+'.ariaDescription'),/2026-11-30 · 6.*2026-12-28 · 0/)
   assert.match(await run(cell(21)+'.ariaLabel'),/21:00–22:00.*30/)
   await capture('heat-30-'+theme)
   await click('.usage-filters .picker:last-child .filter-trigger')
   await click('.provider-popup button:last-child')
   await hover(21)
   assert.deepEqual((await entries()).map(([,n])=>n),[2,4,1,3,0])
   await run(cell(21)+'.click()')
   await until("document.querySelector('.task-path span[title]')?.title.includes('21:00')")
   await click('.task-path button')
   await hover(21)
   assert.match(await run(cell(21)+'.ariaLabel'),/21:00–22:00.*10/)
   await click('.usage-filters .picker:last-child .filter-trigger')
   await click('.provider-popup button:first-child')
   await preset(1)
   await hover(0)
   await shortHour(undefined)
   assert.equal(await run(cell(0)+'.dataset.outside'),'true')
   await run(cell(0)+".dispatchEvent(new MouseEvent('mouseout',{bubbles:true}))")
   await until("!document.querySelector('.heat-detail')")
   await hover(24)
   await shortHour('2026-12-29')
   assert.match(await run("document.querySelector('.heat-detail b:last-child').textContent"),/\b0\b/)
   assert.equal(await run(cell(24)+'.dataset.outside'),'false')
   await run(cell(24)+'.click()')
   await capture('heat-day-'+theme)
   await preset(3)
   await hover(31)
   await shortHour('2026-12-29')
   assert.deepEqual(await labels(),['12/28','12/29','12/23','12/24','12/25','12/26','12/27'])
   await capture('heat-week-'+theme)
   await custom('2026-12-22','2026-12-29')
   await hover(7)
   assert.equal(await run("document.querySelectorAll('.heat-dates>div>i').length"),1)
   await hover(31)
   assert.equal(await run("document.querySelectorAll('.heat-dates>div>i').length"),2)
   await capture('heat-eight-'+theme)
   await custom('2026-09-30','2026-12-29')
   await hover(21)
   assert.equal((await entries()).length,5)
   assert.equal((await labels())[0],'×13')
   await custom('2025-12-29','2026-12-29')
   await hover(21)
   assert.equal((await labels())[0],'×53')
   const top=await entries()
   assert.deepEqual(top,['2026-12-07','2026-11-02','2026-09-28','2026-08-24','2026-07-20'].map(d=>[d,12]))
   assert.match(await run(cell(21)+'.ariaLabel'),/21:00–22:00.*312/)
   assert.match(await run(cell(21)+'.ariaDescription'),/42 \/ 53.*12.*Top 5.*2026-12-07/)
   assert.ok(await run("document.querySelector('.heat-detail').getBoundingClientRect().top>=document.querySelector('.token-summary').getBoundingClientRect().bottom"))
   await capture('heat-year-'+theme)
   await shift(true)
   await until("document.querySelectorAll('.heat-dates time').length===53")
   const dates=await entries()
   assert.deepEqual([dates[0][0],dates.at(-1)[0]],['2025-12-29','2026-12-28'])
   assert.equal(dates.reduce((sum,[,n])=>sum+n,0),312)
   await shift(false)
   await until("!!document.querySelector('.heat-stats')")
   assert.deepEqual(await entries(),top)
   await hover(10)
   const ranked=await entries()
   assert.ok(ranked[0][1]>ranked.at(-1)[1])
   await capture('heat-year-ranked-'+theme)
   await shift(true)
   await until("document.querySelectorAll('.heat-dates time').length===53")
   assert.deepEqual(ranked,(await entries()).reverse().sort((a,b)=>b[1]-a[1]).slice(0,5))
   await shift(false)
   await hover(6)
   const sparse=await entries()
   assert.ok(sparse.length>0&&sparse.length<5&&sparse.every(([,n])=>n>0))
   await hover(23)
   assert.deepEqual(await entries(),[])
   assert.equal(await run(cell(23)+'.dataset.outside'),'false')
   assert.match(await run(cell(23)+'.ariaDescription'),/0 \/ 53.*0/)
   await capture('heat-year-empty-'+theme)
   await custom('2025-12-29','2026-01-02')
   await hover(0)
   assert.deepEqual(await labels(),['12/29','12/30','12/31','01/01','01/02','—','—'])
   assert.deepEqual(await run("Array.from(document.querySelectorAll('.heat-label span'),el=>el.title)"),
     ['2025/12/29','2025/12/30','2025/12/31','2026/01/01','2026/01/02','',''])
   assert.match(await run("document.querySelector('.heat-range').textContent"),/2025\/12\/29 – 2026\/01\/02/)
   await shortHour('2025-12-29')
   await hover(72)
   await shortHour('2026-01-01')
   await capture('heat-cross-year-'+theme)
 }
 await custom('2025-01-01','2025-12-31')
 await until(readyHours)
 win.webContents.debugger.attach()
 try{
   await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true})
   await run(cell(20)+'.focus()')
   const press=key=>run("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'"+key+"'}))")
   await press('ArrowRight')
   await until(cell(21)+"===document.activeElement&&!!document.querySelector('.heat-detail')")
   assert.equal((await entries()).length,5)
   await shift(true)
   await until("document.querySelectorAll('.heat-dates time').length===52")
   await shift(false)
   await until("document.querySelectorAll('.heat-dates time').length===5")
   await press('Escape')
   await until("!document.querySelector('.heat-detail')")
   await press('ArrowDown')
   await until(cell(45)+"===document.activeElement&&!!document.querySelector('.heat-detail')")
   await run("document.activeElement.blur()")
   await until("!document.querySelector('.heat-detail')")
 }finally{win.webContents.debugger.detach()}
 await click('.chart-panel .usage-tabs button:first-child')
 await click('.usage-filters .filter-trigger')
 await click('.date-popup>div button:nth-child(3)')
 await bars(7)
 await until("document.querySelectorAll('.usage-split article').length===2")
 assert.ok(await run("document.documentElement.scrollHeight<=innerHeight"))
 await capture('usage')
 await click('.chart-panel .usage-tabs button:last-child')
 await calendar(7)
 await click('.heat-modes button:last-child')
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
 await click('.chart-panel .usage-tabs button:last-child')
 await selectRange(5)
 await calendar(90)
 await capture('calendar-partial')
 await click('.heat-modes button:last-child')
 await hover(21)
 assert.ok(await run("document.querySelector('.export-trigger').disabled && document.querySelector('.dashboard-error').getBoundingClientRect().bottom<document.querySelector('.heat-detail').getBoundingClientRect().top"))
 await capture('heat-partial')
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
