// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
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
   if(!interval||interval==='today')return {sessions:[],rows:[],meters}
   if(state==='error')throw Error()
   if(typeof interval==='string')return {interval,at:now,buckets:[]}
   const days=Array.from({length:interval},(_,i)=>new Date(Date.UTC(2026,11,28-interval+i)).toISOString().slice(0,10))
   const rows=[]
   if(state!=='empty')for(const [i,day] of ['',...days].entries()){
     for(let j=0;j<7;j++){
       const provider=j===1?'opencode-go':'openai'
       const model=['gpt-5.2','deepseek-v4.1-flash','gpt-5-mini','gpt-5.1','model-'.repeat(20),'gpt-4.1','gpt-4o'][j]
       const project=['/work/private/ArgusLens','Mobile','Notes','Design system','API','Sync','long-'.repeat(40)][j]
       const calls=i?Math.round((7-j)*(4+2*Math.sin(i)+Math.sin(i*1.6))):200
       const recorded=j===1?0:calls
       rows.push({day,project,model,provider,calls,recorded,catalogPrice:0,unpriced:0,subscription:calls-recorded,
         inputVolume:recorded*100,cacheRead:recorded*(i?70:60),usd:recorded*0.064,tokens:calls*121000,elapsed:recorded*1840,timed:recorded})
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
   return {interval,days,rows,at:now,activity,...(state==='partial'?{error:'historySchema',historyErrors:['Codex']}:{})}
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
   const image=await win.webContents.capturePage()
   writeFileSync(join(process.env.ARGUSLENS_PREVIEW,[state,lang,width].join('-')+'.png'),image.toPNG())
 }
 win.setContentSize(width,height)
 await load('full')
 await until("document.querySelectorAll('.plot button').length===30")
 await until("document.querySelectorAll('.heat-grid button').length===168")
 assert.ok(await run("!!document.querySelector('.analysis-providers')&&!document.querySelector('.pace')"))
 const other=lang==='zh'?'en':'zh'
 async function checkLanguage(language){
   const t=key=>translate(language,key)
   const content=selector=>run("document.querySelector('"+selector+"').textContent")
   await until("document.querySelector('.analytics-page h2')?.textContent==="+JSON.stringify(t('analytics')))
   assert.equal(await content('nav button:nth-child(3)'),t('analytics'))
   assert.equal(await run("document.querySelector('.export-trigger').ariaLabel"),t('analyticsExport'))
   assert.deepEqual(await run("Array.from(document.querySelectorAll('#export-formats button'),b=>b.textContent)"),
     ['CSV','JSON'].map(format=>t('exportFormat').replace('{format}',format)))
   assert.equal(await run("document.querySelector('.trend-tools .languages').ariaLabel"),t('analyticsRange'))
   assert.equal(await run("document.querySelector('.analysis-metrics button:last-child small').title"),t('cacheHitHelp'))
   assert.ok((await content('.analysis-metrics button:last-child')).includes(t('cacheHitRate')))
   const copy=await content('.analytics-page')
   assert.doesNotMatch(copy,/\{\w+\}/)
   if(language==='zh')assert.doesNotMatch(copy,/Analytics|Avg\.|Directory|Projects|prior|timed|priced|Other|At this pace|Empty by|left at reset|View all|Top 5|Export|Tokens|\d+d\b/)
   else assert.doesNotMatch(copy,/\p{Script=Han}/u)
 }
 await checkLanguage(lang)
 await capture('overview')
 await click('.analysis-metrics button:last-child')
 assert.equal(await run("document.querySelector('.analysis-metrics button:last-child b').textContent"),'70.00%')
 await run("document.querySelector('.heat-grid button').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))")
 await until("document.querySelectorAll('.heat-grid button')[1]===document.activeElement")
 await click('.heat-grid button')
 await until("document.querySelector('.heat-grid button').ariaPressed==='true'")
 await run('scrollTo(0,document.documentElement.scrollHeight)')
 await capture('activity')
 await run('scrollTo(0,0)')
 const aligned=await run(`(()=>{
   const rects=selector=>Array.from(document.querySelectorAll(selector),e=>e.getBoundingClientRect())
   const metrics=rects('.analysis-metrics button')
   const [chart,models,projects,plans]=rects('.analysis-grid>article')
   return [chart,projects].every(r=>r.left===metrics[0].left&&r.right===metrics[2].right)&&
     [models,plans].every(r=>r.left===metrics[3].left&&r.right===metrics[3].right)&&
     chart.top===models.top&&chart.bottom===models.bottom&&projects.top===plans.top&&
     [...document.querySelectorAll('.analysis-grid>article')].every(el=>el.scrollWidth<=el.clientWidth)
 })()`)
 assert.ok(aligned,'Analytics panels must follow the four metric columns')
 await click('.export-trigger')
 await until("document.querySelector('#export-formats:popover-open')")
 await capture('export')
 assert.ok(await run(`(()=>{
   const menu=document.querySelector('#export-formats').getBoundingClientRect()
   const trigger=document.querySelector('.export-trigger').getBoundingClientRect()
   return menu.top>=trigger.bottom&&Math.abs(menu.right-trigger.right)<1&&menu.bottom<=innerHeight
 })()`))
 await click('.export-trigger')
 await until("!document.querySelector('#export-formats:popover-open')")
 await click('.analysis-metrics button:nth-child(2)')
 await click('.analysis-projects button')
 await until("document.querySelectorAll('.analysis-projects summary').length===7")
 await click('.analysis-projects details:last-child summary')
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
 for(const language of [other,lang]){
   await click('header [lang='+language+']')
   await checkLanguage(language)
   assert.equal(await run("document.querySelectorAll('.analysis-projects summary').length"),7)
   assert.ok(await run("!!document.querySelector('.analysis-projects details:last-child[open]')"))
   assert.ok(await run("document.querySelector('.analysis-metrics button:nth-child(2)').ariaPressed==='true'"))
   assert.ok(await run("document.querySelector('.analysis-projects').textContent.includes('/work/private/ArgusLens')"))
 }
 for(const [i,n] of [[1,7],[3,90]]){
   await click('.trend-tools .languages button:nth-child('+i+')')
   await until("document.querySelectorAll('.plot button').length==="+n)
 }
 await run("const select=document.querySelector('.trend-tools select');select.value='opencode-go';select.dispatchEvent(new Event('change',{bubbles:true}))")
 await until("document.querySelectorAll('.analysis-metrics button:disabled').length===2")
 for(const language of [other,lang]){
   await click('header [lang='+language+']')
   await checkLanguage(language)
   assert.equal(await run("document.querySelector('.trend-tools select').value"),'opencode-go')
   assert.equal(await run("document.querySelectorAll('.plot button').length"),90)
 }
 await capture('plan')
 await run(`
   const create=URL.createObjectURL.bind(URL)
   URL.createObjectURL=blob=>{window.contents=blob.text();window.mime=blob.type;return create(blob)}
   HTMLAnchorElement.prototype.click=function(){window.filename=this.download}
   void 0
 `)
 await click('.export-trigger')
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
 await click('.provider-trends')
 await until("document.querySelector('.trends .trend-tools select')?.value==='openai'")
 await click('.analytics-back')
 await until("document.querySelector('.quota-page')")
 assert.equal(await run("document.querySelector('.view-search input').value"),'Codex')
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
 assert.ok(await run("document.querySelector('.export-trigger').disabled && !!document.querySelector('.analysis-metrics')"))
 await capture('partial')
 for(const state of ['empty','error']){
   await load(state)
   const expected=state==='empty'?translate(lang,'noUsage'):translate(lang,'unavailableSources').replace('{sources}',translate(lang,'history'))
   await until("document.querySelector('.analytics-page .empty')?.textContent==="+JSON.stringify(expected))
   assert.ok(await run("document.querySelector('.export-trigger').disabled"))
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
