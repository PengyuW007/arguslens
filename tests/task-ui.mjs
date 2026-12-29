// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {displayValue,translate} from '../src/shared/i18n.ts'

// Include a multilingual session title to check that language changes preserve user data.
const titles=['\u8c03\u5ea6\u9875\u9762\u5e03\u5c40\u8c03\u6574','Review the session tree','Check usage totals',
 'Inspect quota windows','Audit provider settings','Update fixtures','Verify the account list','Long session name '.repeat(16)]
const sessions=Array.from({length:36},(_,i)=>({
 id:'session-'+(10000000+i),parent_id:i===1||i===2?'session-10000000':null,
 title:titles[i]||'Test run '+i,directory:'C:/fixtures/'+'project/'.repeat(24),
 idle_outcome:['succeeded','succeeded','failed','interrupted',null][i%5]
}))
// Native session titles include a generated source prefix.
Object.assign(sessions[3],{source:'Codex',title:'Codex · '+titles[3]})
const models=[
 ['opencode-go','deepseek-v4.1-flash'],['opencode-go','gpt-6-luna'],['openai','gpt-5.6-luna'],
 ['deepseek','deepseek-chat'],['openrouter','example/large'],['provider-'.repeat(10),'model-'.repeat(18)]
]
const now=new Date().setHours(8,27,50,0)
// Vary the frequency of common model and tier pairs and keep rare combinations scrollable.
const frequent=[0,0,0,0,0,1,1,1,5,5,2,6,3,4,8,11,0]
const finishes=['stop','tool-calls','aborted','completed','failed','interrupted','cancelled','running','stopped','canceled']
const rows=Array.from({length:220},(_,i)=>{
 const index=i<24?i:frequent[i%frequent.length]
 const modelIndex=index<20?index%5:5
 const [provider,model]=models[modelIndex]
 return {session:sessions[i%24].id,kind:'assistant',agent:sessions[i%24].source||'go-auto',at:now-i*5000,turn:i?'first':'last',
   provider,model,variant:index===23?'extended-'.repeat(8):index===19?'':['low','medium','high','xhigh'][index%4],
   tokens:[325+i,242+i,121+i,91136-i*132,i*18],cost:modelIndex<3?0:0.01234,
   status:finishes[i]??(i===22?'custom-finish':i%3?'tool-calls':'stop')}
})
const session=sessions[0].id
for(const [offset,kind,fields] of [
 [-1200000,'user',{turn:'first',text:'Review the data'}],
 [-9000,'user',{text:'Check the layout with a long prompt.\n'+'Sample text '.repeat(14)}],
 [-8000,'agent-switched',{agent:'go-auto'}],
 [-7000,'model-switched',{provider:'opencode-go',model:'deepseek-v4.1-flash',variant:'low'}],
 [-6000,'delegate',{agent:'explore',text:'Check totals',child:sessions[2].id,status:'completed'}],
 [-5000,'delegate',{agent:'general',text:'Inspect archived records',child:'older',status:'failed'}],
 [1000,'idle',{status:'succeeded'}]
])rows.push({session,kind,at:now+offset,turn:'last',...fields})
const events=[{session:session.slice(-8),at:now-4000,agent:'go-auto',reason:'go',tier:'low',model:'opencode-go/deepseek-v4.1-flash#low'}]
Object.assign(rows[4],{missingWrite:true,cost:2.8975032})
Object.assign(rows[1],{priceSource:'subscription',cost:undefined})
Object.assign(rows[2],{priceSource:'catalogPrice',cost:0.001})
rows.sort((a,b)=>a.at-b.at)
// Expanding the same two accounts should add a scrollbar even on a tall display.
const meters=['go','codex'].map((id,i)=>({id,at:now,left:i?59:100,
 rows:Array.from({length:15},(_,j)=>({period:'hours',hours:(j+1)*5,value:i?59:100,reset:now+3600000}))
}))
const data={sessions,rows,events,meters}
const repeated=Array.from({length:15},(_,i)=>({
 session:sessions[3].id,kind:'assistant',agent:'Codex',at:now-i*5000,provider:'openai',
 model:i===14?'gpt-6-luna':'gpt-6.3-astra',variant:i===12?'high':'low',
 tokens:[320,140,0,179000,0],status:i===1?'interrupted':'completed'
}))
repeated.push({...repeated[0],session:sessions[7].id,at:now-1000,agent:'go-auto',cost:0.125})
const grouped={sessions,rows:repeated,events:[],meters}
const empty={sessions:[],rows:[],installed:true,
 meters:[{id:'deepseek',rows:[{currency:'USD',value:2}]}]}

// Only load the compiled renderer. Keep its bridge and preferences isolated.
const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-task-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,[
 "const {contextBridge}=require('electron')",
 'const data='+JSON.stringify(data),
 'const grouped='+JSON.stringify(grouped),
 'const empty='+JSON.stringify(empty),
 'empty.meters[0].at=Date.now()',
 "const state=new URLSearchParams(location.search).get('state')",
 "if(state==='large')Object.assign(data.rows.find(row=>row.kind==='assistant'&&row.tokens[0]===325),{tokens:[12345678,1000000,500000,1000000000,500000],cost:1234567.98765})",
 "if(state==='large')data.rows.find(row=>row.kind==='assistant'&&row.tokens[0]===326).tokens=[999990000,999990000,999990000,123456789,123456789]",
 "contextBridge.exposeInMainWorld('lens',{",
 " language:async next=>next||new URLSearchParams(location.search).get('lang'),",
 " intelligence:async()=>[],",
 " sync:async()=>{",
 "   if(state==='grouped'){",
 "     const latest=grouped.rows[0]",
 "     grouped.rows.unshift({...latest,at:latest.at+5000})",
 "     return 'synced'",
 "   }",
 "   return new Promise(resolve=>setTimeout(()=>resolve('synced'),300))",
 " },",
 " dashboard:async ()=>{",
 "   const out=state==='grouped'?grouped:state==='empty'?empty:state==='error'?{rows:[],sessions:[],error:'dbError'}:data",
 "   return out",
 " }",
 '})'
].join('\n'))

let chineseLayout
async function test(win,width,height,lang){
 const t=key=>translate(lang,key)
 const run=code=>win.webContents.executeJavaScript(code)
 const query=(selector,property)=>run("document.querySelector('"+selector+"')."+property)
 async function until(condition){
   for(let i=0;i<100;i++){
     if(await run(condition))return
     await delay(25)
   }
   assert.fail(condition)
 }
 async function load(state){
   await win.loadFile('../out/renderer/index.html',{query:{lang,state}})
   await until("document.querySelector('.task-page')")
   assert.deepEqual(await run('[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight]'),
     [width,height,width,height])
 }
 async function capture(view){
   if(!process.env.ARGUSLENS_PREVIEW)return
   await delay(100)
   const image=await win.webContents.capturePage()
   writeFileSync(join(process.env.ARGUSLENS_PREVIEW,[view,lang,width].join('-')+'.png'),image.toPNG())
 }
 win.setContentSize(width,height)
 await load('full')
 assert.equal(await query('header strong','textContent'),'ArgusLens')
 assert.equal(await query('header strong','title'),t('subtitle'))
 assert.equal(await query('header .statusbar button','getAttribute("aria-label")'),t('sync'))
 assert.equal(await run("document.querySelector('.statusbar b')===null"),true)
 async function checkHeader(){
   const rect=selector=>query(selector,'getBoundingClientRect().toJSON()')
   const brand=await rect('header strong'),nav=await rect('nav'),tools=await rect('.header-tools')
   const header=await rect('header')
   assert.ok(brand.right<nav.left&&nav.right<tools.left&&tools.right<=header.right)
   assert.ok(header.height<=66)
   if(width>=1250)assert.ok(Math.abs(nav.left+nav.right-header.left-header.right)<2)
 }
 async function geometry(){
   return run(`(()=>{
     const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]}
     const controls=[...document.querySelectorAll('header,header strong,nav,nav button,.statusbar,.statusbar button,header .languages,.bell')]
     const {left,right,top}=document.querySelector('.task-page,.quota-page,.analytics-page,.intel').getBoundingClientRect()
     return {controls:controls.map(rect),content:[left,right,top]}
   })()`)
 }
 async function checkNavigation(){
   const bounds=win.getBounds(),contentBounds=win.getContentBounds()
   const initial=await geometry()
   async function check(view){
     assert.deepEqual(win.getBounds(),bounds)
     assert.deepEqual(win.getContentBounds(),contentBounds)
     assert.deepEqual(await geometry(),initial,view+' at '+width+' in '+lang)
     assert.ok(await run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'))
     await capture(view)
   }
   async function open(index,selector){
     await query('nav button:nth-child('+index+')','click()')
     await until("document.querySelector('"+selector+"')")
   }
   await open(2,'.quota-page')
   await query('.collapse-all','click()')
   await until("!document.querySelector('.quota-detail')")
   assert.equal(await run('document.documentElement.scrollHeight'),height)
   await check('quota')
   await query('.expand-all','click()')
   await until('document.documentElement.scrollHeight>innerHeight')
   await check('expanded')
   await query('.quota-switch button:last-child','click()')
   await until("document.querySelector('.quota-card')")
   await check('cards')
   await query('.quota-switch button:first-child','click()')
   await until("document.querySelector('.quota-detail')")
   await open(3,'.analytics-page')
   await check('analytics')
   await open(4,'.intel')
   await check('intelligence')
   await open(1,'.task-page')
   await check('returned')
 }
 await checkHeader()
 await until("document.querySelector('.session-title')")
 assert.equal(await run("document.querySelectorAll('.token-summary article').length"),3)
 assert.equal(await query('.all-sessions','firstChild.textContent'),t('allSessions'))
 async function checkToolbar(view){
   const [bar,title,trigger,toggle]=await run(`[...document.querySelectorAll('.detail-bar,.detail-bar h3,.detail-bar .export-trigger,.detail-bar .maximize')]
     .map(element=>element.getBoundingClientRect().toJSON())`)
   assert.equal(title.left,bar.left)
   assert.ok(title.right<=trigger.left)
   assert.equal(toggle.right,bar.right)
   assert.equal(toggle.left-trigger.right,6)
   assert.equal(trigger.top,toggle.top)
   assert.equal(trigger.height,toggle.height)
   await query('.detail-bar .export-trigger','click()')
   await until("document.querySelector('#export-formats:popover-open')")
   const menu=await query('#export-formats','getBoundingClientRect().toJSON()')
   assert.ok(menu.left>=0&&menu.right<=width&&menu.top>=0&&menu.bottom<=height)
   assert.ok(menu.top>=trigger.bottom||menu.bottom<=trigger.top)
   await capture(view)
   await query('#export-formats','hidePopover()')
 }
 await capture('overview')
 await checkToolbar('formats')
 // A detail export covers all filtered calls even when the table only renders the first page.
 await run(`
   const create=URL.createObjectURL.bind(URL)
   URL.createObjectURL=blob=>{window.exported=blob.text();return create(blob)}
   HTMLAnchorElement.prototype.click=function(){window.filename=this.download}
   void 0
 `)
 async function exportCalls(){
   await query('.detail-bar .export-trigger','click()')
   await query('#export-formats button:last-child','click()')
   assert.match(await run('window.filename'),/^ArgusLens-calls-.*\.json$/)
   return JSON.parse(await run('window.exported'))
 }
 const exported=await exportCalls()
 assert.equal(exported.length,220)
 assert.equal(exported[0].sessionId,sessions[0].id)
 assert.equal(exported[4].cacheWrite,null)
 assert.ok(exported.every(call=>call.sessionId&&!('text' in call)))

 await checkNavigation()
 await until("document.querySelector('.session-title')")
 const sync=await query('.statusbar button','getBoundingClientRect().toJSON()')
 win.webContents.sendInputEvent({type:'mouseMove',x:Math.round(sync.left+18),y:Math.round(sync.top+18)})
 await until("document.querySelector('.sync-hint')")
 assert.equal(await query('.sync-hint small','textContent'),t('refreshRate'))
 await capture('hint')
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'})
 win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'})
 await until("!document.querySelector('.sync-hint')")
 win.webContents.sendInputEvent({type:'mouseMove',x:1,y:1})
 assert.equal(await query('.token-summary b','textContent'),'220')
 assert.equal(await run("document.querySelectorAll('.timeline tbody tr').length"),200)
 assert.ok(await run("document.querySelectorAll('.task-split article').length===2"))
 assert.equal(await query('.timeline-main[title^="provider-"]','title'),models[5].join('/'))
 assert.equal(await query('.timeline tbody tr:nth-child(20) .timeline-tier span','title'),t('variantMissing'))
 for(const [index,tier] of ['low','medium','high','xhigh'].entries()){
   const selector='.timeline tbody tr:nth-child('+(index+1)+') .tier-bars'
   assert.equal(await query(selector,`querySelectorAll('rect[opacity="1"]').length`),index+1)
   assert.ok((await query(selector,'getAttribute("aria-label")')).includes(displayValue(lang,tier)))
 }
 assert.equal(await query('td.timeline-usage','textContent'),'91.82K')
 assert.equal(await query('.with-sessions thead tr','cells.length'),11)
 assert.equal(await query('th.timeline-usage','getAttribute("aria-label")'),t('totalTokens'))
 assert.equal(await query('.timeline tbody tr:nth-child(2) .timeline-cost','textContent'),lang==='en'?'Plan':t('subscription'))
 assert.equal(await query('.timeline tbody tr:nth-child(5) .numeric:nth-last-child(4)','textContent'),'—')
 const estimate='.timeline tbody tr:nth-child(3) .timeline-cost button'
 assert.equal(await query(estimate,'textContent'),'<0.01')
 assert.equal(await query('td.timeline-cost','textContent'),'0.00')
 assert.equal(await query('.timeline tbody tr:nth-child(5) .timeline-cost','textContent'),'2.90')
 assert.equal(await query(estimate,'dataset.full'),t('catalogPrice')+' · <0.01')
 assert.equal(await query(estimate,'dataset.raw'),'0.001')
 assert.equal(await query('th.timeline-cost','textContent'),'USD ⓘ')
 assert.equal(await query('th.timeline-cost','title'),t('estimateHelp'))
 assert.equal(await query('.timeline-status .stop','textContent'),displayValue(lang,'stop'))
 assert.equal(await query('.timeline-status .tool','textContent'),displayValue(lang,'tool-calls'))
 assert.equal(await query('.timeline-tier .tier-bars','textContent'),'')
 assert.equal(await query('.timeline tr:nth-child(4) .timeline-usage+td','textContent'),'0.01')
 assert.equal(await query('.session-title','title'),titles[0])
 assert.equal(await query('.timeline tbody tr:nth-child(4) .session-title span','textContent'),titles[3])
 assert.equal(await query('.timeline tbody tr:nth-child(4) .session-title','title'),sessions[3].title)
 assert.equal(await query('.model-meta small','textContent'),models[0][0])

 assert.equal(await query('.timeline-status .stop','title'),displayValue(lang,'stop'))
 assert.equal(await query('.timeline-status .tool','getAttribute("aria-label")'),displayValue(lang,'tool-calls'))
 assert.equal(await query('.timeline-status .event-value','textContent'),'custom-finish')
 const colors=new Set()
 for(const [index,status] of finishes.entries()){
   const selector='.timeline tbody tr:nth-child('+(index+1)+') .timeline-status .session-status'
   assert.equal(await query(selector,'title'),displayValue(lang,status))
   colors.add(await run(`getComputedStyle(document.querySelector("${selector} svg")).color`))
 }
 assert.equal(colors.size,8)
 assert.equal(await run(`new Set(Array.from(document.querySelectorAll('.token-summary article'),card=>{
   const style=getComputedStyle(card)
   return style.backgroundColor+style.borderColor
 })).size`),1)
 assert.equal(await run("document.querySelectorAll('.token-parts i').length"),5)
 assert.ok(await run(`[...document.querySelectorAll('.token-parts>div+div div>span')].every(cell=>
   cell.scrollWidth<=cell.clientWidth && cell.parentElement.scrollWidth<=cell.parentElement.clientWidth)`))
 assert.ok(await run("!!document.querySelector('.token-parts span button[aria-label]')"))
 const positioning=await run("("+function(){
   const get=selector=>document.querySelector(selector)
   const tree=get('.session-list'),table=get('.timeline')
   const rect=element=>element.getBoundingClientRect()
   const cards=document.querySelectorAll('.token-summary article')
   const sidebar=rect(get('.task-sidebar')),detail=rect(get('.task-detail'))
   const singleRow=cards.length===3&&[...cards].every(card=>
     rect(card).top===rect(cards[0]).top&&card.scrollWidth<=card.clientWidth)
   const filters=rect(get('.usage-filters'))
   const gridAligned=singleRow&&Math.abs(rect(cards[2]).right-filters.right)<1&&
     Math.abs(rect(cards[2]).left-filters.left)<1&&sidebar.width<detail.width/2
   const pinned=[get('.all-sessions'),table.querySelector('th')]
   const tops=pinned.map(e=>rect(e).top)
   const time=get('.timeline-time'),left=rect(time).left
   const first=table.querySelector('tbody tr')
   const stamp=time.querySelector('time')
   const timeFits=stamp.scrollWidth<=stamp.clientWidth&&rect(time).right<=rect(first.cells[1]).left+1
   const modelWidth=rect(get('td.timeline-main')).width,costWidth=rect(get('td.timeline-cost')).width
   const aligned=[...table.querySelectorAll('th')].every((th,i)=>rect(th).left===rect(first.cells[i]).left)
   const independent=tree.scrollTop===0&&table.scrollTop===0
   table.scrollLeft=table.scrollWidth
   tree.scrollTop=table.scrollTop=100
   return {aligned,gridAligned,timeFits,independent,modelWidth,costWidth,scrolled:[tree,table].every(e=>e.scrollTop>0),
     horizontal:table.scrollLeft,pinned:left===rect(time).left&&pinned.every((e,i)=>tops[i]===rect(e).top),
     fits:tree.scrollWidth===tree.clientWidth}
 }+")()")
 for(const key of ['aligned','gridAligned','timeFits','independent','scrolled','pinned','fits']){
   assert.ok(positioning[key],key+' at '+width+' in '+lang)
 }
 if(width===940)assert.ok(positioning.horizontal>0)
 if(width>=1250)assert.equal(positioning.horizontal,0,JSON.stringify(positioning))
 assert.ok(positioning.modelWidth>=121&&positioning.modelWidth<=192&&Math.abs(positioning.costWidth-62)<1,JSON.stringify(positioning))
 await capture('usage')
 await query('.session-title','click()')
 await until("document.querySelector('.kind-idle')")
 await capture('detail')
 assert.ok(await run("!!document.querySelector('.task-split .rank-row')"))
 assert.ok((await query('.task-split .rank-row','title')).includes('deepseek-v4.1-flash'))
 for(const kind of ['route','assistant','delegate','user','agent-switched','model-switched','idle']){
   assert.ok(await run("!!document.querySelector('.kind-"+kind+"')"))
 }
 assert.ok((await query('.timeline-status .session-status','title')).includes(displayValue(lang,'succeeded')))
 assert.equal(await query('.timeline-status .failed','title'),displayValue(lang,'failed'))
 assert.equal(await query('.timeline-status .failed','textContent'),displayValue(lang,'failed'))
 assert.equal(await query('.timeline-status .succeeded','textContent'),displayValue(lang,'succeeded'))
 assert.equal(await query('.task-meta .session-status','textContent'),displayValue(lang,'succeeded'))
 const edge=await query('td.timeline-status','getBoundingClientRect().right')
 await query('.timeline','scrollLeft=1000')
 assert.ok(Math.abs(await query('td.timeline-status','getBoundingClientRect().right')-edge)<1)
 assert.equal(await query('.timeline .small-button:not(.task-log)','disabled'),true)
 await query('.task-controls select',"value='last'")
 await query('.task-controls select',"dispatchEvent(new Event('change',{bubbles:true}))")
 await until("document.querySelector('.token-summary b').textContent==='1'")
 assert.ok((await query('.timeline','textContent')).includes(t('planned')))
 assert.equal((await exportCalls()).length,1)
 await query('.task-log','click()')
 await until("document.querySelector('.routing-log[open] .record-session')")
 assert.equal(await query('.records-search input','value'),session.slice(-8))
 await capture('session-log')
 await query('.records-tools button','click()')
 await until("!document.querySelector('.routing-log[open]')")
 await query('.timeline .small-button:not(.task-log):enabled','click()')
 await until("document.querySelector('.detail-bar .small-button')")
 assert.equal(await query('.task-path h2','textContent'),titles[2])
 await query('.detail-bar .small-button','click()')
 await until("document.querySelector('.kind-idle')")
 await query('.all-sessions','click()')
 await until("document.querySelector('.session-title')")
 await query('.branch-toggle','click()')
 await until("document.querySelectorAll('.session-item').length===34")
 await query('.timeline tbody tr:nth-child(2) .session-title','click()')
 await until("document.querySelector('.branch-toggle[aria-expanded=true]')")
 assert.equal(await query('.task-path h2','textContent'),titles[1])
 const top=await query('.task-layout','offsetTop')
 await query('.statusbar button','focus()')
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'})
 win.webContents.sendInputEvent({type:'char',keyCode:'\r'})
 win.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'})
 await until("document.querySelector('.statusbar button[aria-busy=true][aria-disabled=true]')")
 await until("document.querySelector('.notice')")
 assert.ok((await query('.notice','textContent')).includes(t('synced')))
 assert.equal(await query('.task-layout','offsetTop'),top)
 await capture('synced')
 await query('.notice button','click()')
 await until("!document.querySelector('.notice')")
 await load('large')
 await until("document.querySelector('td.timeline-cost button')")
 const cost='td.timeline-cost button'
 const pinnedLeft=await query('.session-title','getBoundingClientRect().left')
 if(width>=1234)assert.equal(await query('.timeline','scrollWidth'),await query('.timeline','clientWidth'))
 assert.ok(await run(`[...document.querySelectorAll('.timeline tbody tr:nth-child(2) .numeric:not(.timeline-cost)')].every(cell=>
   cell.offsetWidth>=60&&cell.querySelector('button').scrollWidth<=cell.querySelector('button').clientWidth)`))
 assert.ok(await run(`[...document.querySelectorAll('.with-sessions .timeline-status')].every(cell=>
   getComputedStyle(cell).borderLeftWidth==='1px'&&parseFloat(getComputedStyle(cell).paddingLeft)>=8&&cell.scrollWidth<=cell.clientWidth)`))
 const layout=await run(`[...document.querySelectorAll('.task-page th,.task-page tbody tr:first-child td')].map(cell=>{
   const {x,y,width,height}=cell.getBoundingClientRect()
   return [x,y,width,height]
 })`)
 if(lang==='zh')chineseLayout=layout
 else assert.deepEqual(layout,chineseLayout,'Task tables moved at '+width)
 await capture('large')
 await query('.timeline','scrollLeft=10000')
 await delay(100)
 assert.equal(await query('.session-title','getBoundingClientRect().left'),pinnedLeft)
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.token-summary b'),el=>el.textContent)"),
   ['220','4.28B','50.07%'])
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.timeline tbody tr:first-child .numeric button'),el=>el.textContent)"),
   ['12.35M','1M','500K','1B','500K','1.01B','1.23M'])
 assert.ok(await run("[...document.querySelectorAll('td.timeline-cost button')].every(b=>b.scrollWidth<=b.parentElement.clientWidth)"))
 await run("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}})")
 const point=await query(cost,'getBoundingClientRect().toJSON()')
 win.webContents.sendInputEvent({type:'mouseMove',x:Math.round(point.left+12),y:Math.round(point.top+12)})
 await until("!document.querySelector('.number-hint').hidden")
 assert.equal(await query('.number-hint','textContent'),t('recorded')+' · 1,234,567.99 · '+t('copy'))
 await capture('precise')
 await query(cost,'click()')
 await until("window.copied==='1234567.98765'")
 await capture('copied')
 assert.equal(await query('.number-hint','textContent'),'✓ '+t('copy')+' · '+t('recorded')+' · 1,234,567.99')
 const input='.token-parts .input button'
 await query(input,'dispatchEvent(new FocusEvent("focusin",{bubbles:true}))')
 assert.equal(await query('.number-hint','textContent'),'1,012,430,617 · '+t('copy'))
 await query(input,'click()')
 await until("window.copied==='1012430617'")
 await query('.timeline tbody tr:nth-child(4) .timeline-cost button','click()')
 await until("window.copied==='0.01234'")
 await load('grouped')
 const timeZone=await query('.clock-status small','textContent')
 const span=new Intl.DateTimeFormat(lang==='zh'?'zh-CN':'en-US',{timeZone,dateStyle:'medium',timeStyle:'medium'}).formatRange(now-55000,now)
 assert.equal(await run("document.querySelectorAll('.timeline tbody tr').length"),5)
 assert.equal(await query('.call-group','textContent'),'12 '+t('calls'))
 assert.equal(await query('.call-group','getAttribute("aria-expanded")'),'false')
 assert.equal(await query('.timeline-time','title'),span+' · '+timeZone+' · 12 '+t('calls'))
 assert.equal(await query('.token-summary b','textContent'),'16')
 assert.equal(await query('td.timeline-usage button','dataset.raw'),String(12*179460))
 assert.equal(await query('td.timeline-cost','textContent'),'—')
 await capture('grouped')
 const widths=await run(`['.event-meta','.call-group','.event-meta .event-agent'].map(selector=>{
   const element=document.querySelector(selector)
   return [element.scrollWidth,element.clientWidth]
 })`)
 assert.ok(widths.every(([content,box])=>content<=box),JSON.stringify(widths))
 assert.equal(await query('.call-issues .interrupted','title'),displayValue(lang,'interrupted')+' · 1 '+t('call'))
 await query('.call-group','click()')
 await until("document.querySelectorAll('.call-detail').length===12")
 assert.equal(await query('.call-detail .timeline-usage button','dataset.raw'),'179460')
 assert.equal(await query('.call-detail .interrupted','textContent'),displayValue(lang,'interrupted'))
 assert.equal(await query('.token-summary b','textContent'),'16')
 await capture('calls')
 await query('.detail-bar .maximize','click()')
 await until("document.querySelector('.task-layout[data-full=true]')")
 assert.equal(await run("document.querySelectorAll('.call-detail').length"),12)
 await checkToolbar('maximized')
 await query('.detail-bar .maximize','click()')
 await until("document.querySelector('.task-split')")
 await query('.call-group','click()')
 await until("!document.querySelector('.call-detail')")
 await query('.session-title','click()')
 await until("document.querySelector('.task-path h2')")
 assert.equal(await query('.token-summary b','textContent'),'15')
 assert.equal(await run("document.querySelectorAll('.timeline tbody tr').length"),4)
 await query('.call-group','click()')
 await until("document.querySelectorAll('.call-detail').length===12")
 await capture('session-calls')
 // A new call should update the expanded group in place on the next snapshot.
 await query('.statusbar button','click()')
 await until("document.querySelectorAll('.call-detail').length===13")
 assert.equal(await query('.call-group','textContent'),'13 '+t('calls'))
 assert.equal(await query('td.timeline-usage button','dataset.raw'),String(13*179460))
 assert.equal(await query('.token-summary b','textContent'),'16')
 assert.equal(await run("document.querySelectorAll('.timeline tbody tr:not(.call-detail)').length"),4)
 await load('empty')
 assert.equal(await query('.cacheHitRate b','textContent'),'—')
 assert.equal(await query('.statusbar b','textContent'),t('routingOn'))
 assert.equal(await query('.bell b','textContent'),'1')
 await checkHeader()
 await capture('empty')
 assert.equal(await query('.timeline .empty','textContent'),t('noUsage'))
 await load('error')
 await capture('error')
 assert.equal(await query('.task-detail .empty','textContent'),t('noUsage'))
 assert.equal(await query('.dashboard-error','textContent'),t('partialCoverage')+' · '+t('dbError'))
 console.log('Task layout passed',lang,width,height)
}

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,frame:false,enableLargerThanScreen:true,
   webPreferences:{preload,partition:'task-test',offscreen:true,backgroundThrottling:false}})
 try{
   for(const [width,height] of [[924,611],[940,650],[1234,781],[1250,820],[1320,820],[1536,794],[1920,1000],[2560,1080]]){
     for(const lang of ['zh','en'])await test(win,width,height,lang)
   }
   // Override only the hidden test renderer, leaving the host clock untouched.
   win.setContentSize(940,650)
   await win.loadFile('../out/renderer/index.html',{query:{lang:'en',state:'full'}})
   const contents=win.webContents
   contents.debugger.attach()
   try{
     await contents.executeJavaScript("void Object.defineProperty(document,'hidden',{value:false})")
     const times=[]
     for(const timezoneId of ['Asia/Shanghai','America/New_York']){
       await contents.debugger.sendCommand('Emulation.setTimezoneOverride',{timezoneId})
       await contents.executeJavaScript("window.dispatchEvent(new Event('pageshow'))")
       for(let i=0;i<100;i++){
         const title=await contents.executeJavaScript("document.querySelector('.timeline-time time')?.title")
         if(title?.endsWith(timezoneId))break
         await delay(25)
       }
       assert.equal(await contents.executeJavaScript("document.querySelector('.clock-status small').textContent"),timezoneId)
       assert.ok((await contents.executeJavaScript("document.querySelector('.timeline-time time').title")).endsWith(timezoneId))
       const stamp=await contents.executeJavaScript("document.querySelector('.timeline-time time').textContent")
       assert.match(stamp,/\d{2}:\d{2}:\d{2}$/)
       times.push(stamp)
     }
     assert.notEqual(times[0],times[1])
   }finally{contents.debugger.detach()}
   // Finish painting the final offscreen frame before releasing the window.
   await win.webContents.capturePage()
 }finally{
   win.destroy()
   rmSync(directory,{recursive:true})
 }
}).then(()=>app.quit(),error=>{
 console.error(error)
 app.exit(1)
})
