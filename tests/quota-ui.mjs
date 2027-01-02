// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {displayValue,translate} from '../src/shared/i18n.ts'
import {calendarIn,calendarStart} from '../src/shared/calendar.ts'
import {meter} from '../src/main/adapters.ts'

// Use a temporary bridge and an in-memory session, never the account services.
const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-quota-'))
const preload=join(directory,'mock.cjs')
const accounts=[
 {id:'openrouter',...meter('openrouter',{data:{limit:10,limit_remaining:0,limit_reset:'monthly',usage:120.5}})},
 {id:'moonshotai-cn',...meter('moonshotai-cn',{code:0,status:true,data:{available_balance:2.25,cash_balance:-1,voucher_balance:2.25}})},
 {id:'moonshotai',error:'checkKey'},
 {id:'vercel',...meter('vercel',{balance:'9.50',total_used:'214.20'})},
 {id:'harness',identity:'a•••@very-long-account-domain-1234.example.org',...meter('harness',{normal_wallets:[{currency:'CNY',balance:'12.5'}],bonus_wallets:[{currency:'CNY',balance:'1.25'}]})},
 {id:'copilot',identity:'us•••',...meter('copilot',{quotaSnapshots:{premium_interactions:{isUnlimitedEntitlement:false,remainingPercentage:42},chat:{isUnlimitedEntitlement:true}}})},
 {id:'kimi-code',...meter('kimi-code',{usages:{limit_5h:{used_ratio:0.9},limit_7d:{used_ratio:0.25}}})},
 {id:'cursor',identity:'c•••@long-account-name.example.org',notice:'cachedAccount',left:null},
 {id:'claude-code',identity:'c•••@example.org',...meter('claude-code',{five_hour:{used_percentage:7},seven_day:{used_percentage:62}})}
].map(account=>({...account,at:1800000000000}))
const uncapped=meter('openrouter',{data:{limit:null,limit_remaining:null,limit_reset:null,usage:0}})
// The week containing Sunday, January 3 starts in the previous year.
const starts=Object.fromEntries(['UTC','Asia/Shanghai','America/Toronto'].map(zone=>{
 const day=calendarIn(zone)
 const periods=date=>Array.from({length:8},(_,i)=>calendarStart(new Date(date(i-7)),day))
 return [zone,{
   daily:periods(i=>Date.UTC(2027,0,3+i)),
   weekly:periods(i=>Date.UTC(2026,11,28+7*i)),
   monthly:periods(i=>Date.UTC(2027,i,1))
 }]
}))
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const go={id:'go',left:3,rows:[3,75,100].map(value=>({
   title:'Extended subscription usage window for multiple projects',value,reset:1893456000+value*3600
 }))}
 const codex={id:'codex',at:Date.now(),left:20,rows:[{period:'hours',hours:5,value:20,reset:Date.now()+1800000}]}
 const error={id:'deepseek',error:'checkKey',rows:[{currency:'USD',value:'12'}]}
 const more=[
   {id:'openrouter',creditError:'permissionDenied',rows:[{cap:10,value:0,spent:34.502,daily:0,weekly:3,monthly:5,window:'monthly',freeRequests:1}]},
   {id:'zen',rows:[{models:['long-model-'.repeat(15),'other',...Array.from({length:30},(_,i)=>'model-'+i)],partial:true}]},
   {id:'openai-api',rows:[{models:[]}]},
   {id:'gemini',error:'invalidKey'},
   {id:'moonshotai-cn',at:Date.now(),left:true,rows:[{currency:'CNY',value:25.12345,cash:20,voucher:5.12345}]},
   {id:'zhipuai-coding-plan',at:Date.now(),left:6,rows:[{period:'weekly',value:6}]},
   {id:'minimax-coding-plan',left:null,rows:[{period:'hours',hours:5,value:null}]}
 ]
 const plans=location.search.includes('plans')
 const optional=['muse-app','meta-muse','trae-cn','tokenhub','tokenhub-hunyuan','antigravity-credits','aihubmix','qoder','qoder-cn','stepfun',
   'workbuddy','doubao','bailian','grok','antigravity','ark-coding-plan','kiro','windsurf']
 const enabledClients=Object.fromEntries(optional.map(id=>[id,true]))
 const planRows=[{period:'subscription',value:25}]
 const readings=[
   {id:'muse-app',left:62,planName:'Power',weeklyTokens:'310M',additionalTokens:'12.5M',billingPeriodEnd:Date.now()+1209600000,
     rows:[{period:'weekly',value:62,reset:Date.now()+345600000}]},
   {id:'meta-muse',left:0,rows:[{group:'Session',period:'subscription',value:0},{period:'weekly',value:78}]},
   {id:'trae-cn',left:null,creditsTotal:0,creditsLeft:0,creditsUsed:2,rows:[{period:'subscription',value:null}]},
   {id:'mimo-plan',left:25,rows:planRows,creditsLeft:25,creditsTotal:100},
   {id:'mimo',left:true,rows:[{currency:'CNY',value:123.01,parts:{'Available credit':123.01,'Frozen funds':0,Cash:0,Grants:0}}]},
   ...['tokenhub','tokenhub-hunyuan'].map(id=>({id,left:25,rows:planRows,creditsLeft:25,creditsTotal:100,expires:4070908800000})),
   {id:'poe',left:false,rows:[{value:0,unit:'points'}]},
   {id:'antigravity-credits',left:false,rows:[{value:0,unit:'credits'}]},
   {id:'doubao',left:15,rows:[{period:'weekly',group:'Group 1',value:15,reset:Date.now()+7200000}]},
   ...['huggingface','huggingface-org','novita','fal','aihubmix'].map(id=>({id,left:true,
     expires:id==='huggingface'?4070908800000:undefined,rows:[{currency:'USD',value:id==='aihubmix'?0.000002:20,parts:{}}]})),
   {id:'synthetic',left:25,rows:[{period:'weekly',value:25}],refill:Date.now()+7200000},
   location.search.includes('plans=940')?{id:'ollama-cloud',left:null,rows:[{period:'subscription',value:null}],includedUSD:0,allowanceUSD:0,extraUSD:2}:
     {id:'ollama-cloud',left:25,rows:planRows,includedUSD:10,allowanceUSD:40,extraUSD:0},
   {id:'venice',left:true,rows:[{currency:'USD',value:20,parts:{}}],diem:1.23,bundled:0,accessPermitted:false},
   ...['qoder','qoder-cn','workbuddy'].map(id=>({id,left:25,rows:planRows,creditsLeft:25,creditsTotal:100})),
   {id:'stepfun',left:25,rows:planRows},
   {id:'xai',identity:'Team ...123456',left:false,rows:[{currency:'USD',value:0}]},
   {id:'grok',planName:'Premium',left:0,rows:[{period:'weekly',value:0}]},
   {id:'antigravity',left:10,rows:[{group:'Gemini and other models with a long group name',period:'hours',hours:5,value:10,reset:Date.now()+3000000},{group:'Claude and GPT models',period:'weekly',value:70}]},
   {id:'bailian',left:22,rows:[{period:'monthly',value:22}]},
   {id:'ark-coding-plan',identity:'de...',left:20,rows:[{period:'weekly',value:20}]},
   {id:'kiro',left:50,creditsLeft:15,creditsTotal:30,rows:[{period:'monthly',value:50}]},
   {id:'windsurf',left:60,extraUSD:0,rows:[{period:'daily',value:60}]}
 ].map(m=>({...m,at:Date.now()}))
 const single=location.search.includes('single')
 const login=location.search.includes('login')
 const paused=location.search.includes('paused')
 let cancel
 const extended=location.search.includes('accounts')
 const accounts=${JSON.stringify(accounts)}
 let meters=location.search.includes('localAccounts')?[
   {...codex,identity:'a...@example.org',planName:'prolite',codexCredits:'0'},
   {id:'harness',at:Date.now(),left:false,profileUnavailable:true,rows:[{currency:'USD',value:'0',paid:'0',bonus:'0'}],
     ...location.search.includes('localAccounts=940')?{profileBlock:'blocked'}:
       {profileBlock:'challenge',previousContact:{value:'a•••@very-long-contact-domain-1234.example.org',at:Date.now()-60000}}}
 ]:plans?readings:single?[{id:'go',error:'noKey'},{id:'codex',error:'codexSignedOut'},
   {id:'minimax-cn',rows:[{models:Array.from({length:11},(_,i)=>'MiniMax-'+i)}]},
   {id:'cursor',cursorEnabled:false,notice:'cachedAccount'}]:paused?[]:login?[{id:'codex',error:'codexMissing'},{id:'cursor',notice:'cachedAccount'}]:extended?[go,codex,...accounts]:[go,codex,error]

 let count=0
 let monthRequests=0
 const starts=${JSON.stringify(starts)}
 let pending,release
 async function trend(interval,zone){
   if(zone==='Asia/Shanghai'&&interval==='monthly'&&++monthRequests%2)return 'failed'
   if(pending)await pending
   return {interval,at:Date.UTC(2027,0,3,12),buckets:(starts[zone]??starts.UTC)[interval].map((start,i)=>{
     const model='long-model-name-'.repeat(10)
     const totals={calls:i===3?999994:2+i,tokens:257100,recorded:i===3?999992:i,catalogPrice:1,unpriced:1,subscription:0,usd:[0,0.006,0,999994,117.7122044,999995,8.1345508,66.8559872][i]}
     if(interval==='monthly'&&i===5)Object.assign(totals,{calls:999994321,recorded:999994319,usd:999994321})
     const provider=i===2?'local-provider-'+'x'.repeat(48):'deepseek'
     const groups=[{provider,...totals,models:[{...totals,model}],recent:[{at:start,model,tokens:1012,usd:0.001,source:'recorded'}]}]
     return {start,groups:i&&(zone==='America/Toronto'||interval!=='weekly')?groups:[]}
   })}
 }
 contextBridge.exposeInMainWorld('lens',{
   monitoring:async({uid,state})=>{
     const id=uid.slice(8)
     enabledClients[id]=state==='connect'
     meters=meters.filter(m=>m.id!==id)
     if(enabledClients[id])meters.push({id,error:'clientUnavailable'})
     return enabledClients[id]?'clientUnavailable':'monitorUpdated'
   },
   openBulletin:async url=>{document.documentElement.dataset.opened=url;return true},
   holdTrend:()=>{pending=new Promise(resolve=>{release=resolve})},
   releaseTrend:()=>{release();pending=undefined},
   previewGrants:async()=>document.querySelector('.api-credits details')?'unsupported':{at:Date.now(),grants:[
     {kind:'Unclassified',received:'2026-11-01',expires:new Date(Date.now()+14*3600000).toISOString().slice(0,10),remaining:1075,granted:1850},
     {kind:'Purchased',received:'2026-11-02',expires:'2099-01-01',remaining:123400,granted:155000}
   ]},
   accountLogin:id=>id==='openrouter'?new Promise(resolve=>{cancel=()=>resolve('cancelled')}):Promise.resolve('loginFailed'),
   cancelLogin:async()=>cancel(),
   savedKey:async({id,action})=>{
     if(id!=='zen')return 'failed'
     return action==='copy'?'copied':{key:'synthetic-'+ 'A'.repeat(240)}
   },
   language:async next=>next||'en',
   // Simulate fresh checks during long screenshot runs without extending the alert freshness window.
   dashboard:async view=>typeof view?.interval==='string'&&view.interval!=='tasks'?trend(view.interval,view.zone):({sessions:[],rows:[],
     meters:meters.map(m=>!extended&&m.at?{...m,at:Date.now()}:m),
     excluded:paused?{'monitor:codex':'monitorPaused','monitor:go':'monitorIgnored'}:{},
     error:'dbError',historyErrors:['Codex'],
     enabledClients:plans?enabledClients:{},savedKeys:plans?{xai:true,'huggingface-org':true,'mimo-plan':true,'mimo':true,'poe':true,'huggingface':true,'synthetic':true,'novita':true,'fal':true,'ollama-cloud':true,'venice':true}:single?{'minimax-cn':true}:login?{}:{go:true,deepseek:true,moonshotai:true,...Object.fromEntries(more.map(m=>[m.id,true]))}}),
   discover:async()=>({configuration:[{provider:'openai',model:'local-model'}],history:[],plugin:[],warnings:[]}),
   routingCheck:async()=>({opencode:true,detected:true,models:[{ref:'opencode-go/gpt-6-luna',source:'configuration',free:false}]}),
   catalog:async()=>({at:1,providers:{opencode:{id:'opencode',models:{
     other:{id:'other',limit:{context:1048576,output:128000},cost:{input:0.001,output:2}}
   }}},failed:false}),
   sync:async id=>{
     if(login&&id==='codex'){
       meters[0]={id:'codex',error:'codexUnavailable',codexSource:'Desktop',codexStep:'account/read',codexTimeout:true}
       return 'synced'
     }
     if(extended)meters=meters.map(m=>m.id==='openrouter'?{...m,...${JSON.stringify(uncapped)}}:
       m.id==='cursor'?{id:'cursor',at:Date.now(),cursorEnabled:true,identity:'c•••@example.org',left:68,rows:[{period:'monthly',value:68,reset:4070908800000}],
         cursorPlan:{tier:'pro',used:640,limit:2000,extra:230}}:
       m.id==='harness'?{id:'harness',error:'harnessSignedOut'}:m)
     else {
       count++
       meters=count>2?[go,codex,error,...more]:meters[0].error?[go,codex,error]:[{...error,id:'go'},{id:'codex',error:'codexUnavailable',previouslyConnected:true},error]
     }
     return 'synced'
   }
 })
`)

async function test(win){
 const run=source=>win.webContents.executeJavaScript(source)
 async function switchZone(zone){
   await run(`(()=>{
     const key='arguslens.timeZone', zone=${JSON.stringify(zone)}
     if(zone)localStorage.setItem(key,zone)
     else localStorage.removeItem(key)
     window.dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
   })()`)
   await until(`document.querySelector('.clock-status small').textContent===${zone?JSON.stringify(zone):'new Intl.DateTimeFormat().resolvedOptions().timeZone'}`)
 }
 async function until(condition){
   for(let i=0;i<100;i++){
     if(await run(condition))return
     await delay(25)
   }
   assert.fail('Timed out waiting for '+condition)
 }
 async function click(selector){
   const position=await run(`(()=>{
     const rect=document.querySelector('${selector}').getBoundingClientRect()
     return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)}
   })()`)
   for(const type of ['mouseDown','mouseUp']){
     win.webContents.sendInputEvent({type,...position,button:'left',clickCount:1})
   }
 }
 function key(keyCode,modifiers=[]){
   win.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers})
   if(keyCode==='Enter'||keyCode==='Space')win.webContents.sendInputEvent({type:'char',keyCode:keyCode==='Enter'?'\r':' '})
   win.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers})
 }
 async function checkRows(...expanded){
   await until("document.querySelectorAll('.quota-summary').length===3 && document.querySelectorAll('.quota-group:has(.quota-detail)').length==="+expanded.length)
   const names=predicate=>run(`[...document.querySelectorAll('.quota-group')]
     .filter(group=>group.querySelector('${predicate}'))
     .map(group=>group.querySelector('.quota-summary b').textContent)`)
   assert.deepEqual(await names('.quota-summary[aria-expanded=true]'),expanded)
   assert.deepEqual(await names('.quota-detail'),expanded)
 }
 async function openList(){
   await win.loadFile('../out/renderer/index.html')
   await until("document.querySelector('nav button:nth-child(2)')")
   await click('nav button:nth-child(2)')
 }
 const press=selector=>run(`document.querySelector('${selector}').click()`)
 async function search(query,count){
   await run(`(()=>{
     const input=document.querySelector('.view-search input')
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(query)})
     input.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await until(`document.querySelector('.view-tools [role=status]').textContent==='${count} / 10'`)
   assert.equal(await run("document.querySelectorAll('.quota-summary,.quota-card').length"),count)
 }
 const go='OpenCode Go',codex='Codex'
 await openList()
 await checkRows(go,codex)
 assert.ok(await run("document.querySelector('.quota-summary:disabled circle')"))
 assert.ok(await run(`[...document.querySelectorAll('.quota-summary:enabled')].every(button=>
   button.querySelector('svg path')&&document.getElementById(button.getAttribute('aria-controls')).querySelector('.quota-detail'))`))
 await click('.quota-overview .quota-state')
 await checkRows(codex)
 for(const [keyCode,expected] of [['Enter',[go,codex]],['Space',[codex]]]){
   key(keyCode)
   await checkRows(...expected)
 }
 await click('.app-trigger')
 await until("document.querySelector('#app-menu:popover-open')")
 await click('.languages [lang=zh]')
 await until("document.documentElement.lang==='zh-CN'")
 await click('.app-trigger')
 await click('.quota-switch button:last-child')
 await until("document.querySelectorAll('.quota-card').length===3")
 for(const [width,height] of [[940,650],[1250,820]]){
   win.setContentSize(width,height)
   await until(`innerWidth===${width} && innerHeight===${height}`)
   const values=await run(`[...document.querySelectorAll('.quota-card:first-child .card-period>b')].map(value=>{
     const range=document.createRange()
     range.selectNodeContents(value)
     const lines=new Set([...range.getClientRects()].map(rect=>rect.top))
     return [value.textContent,lines.size]
   })`)
   assert.deepEqual(values,[['3%',1],['75%',1],['100%',1]],'Keep each percentage on one line at '+width)
 }
 await click('.quota-switch button:first-child')
 await checkRows(codex)
 await openList()
 await checkRows(codex)
 await click('.statusbar button')
 await until("document.querySelector('.quota-page:not(:has(.account-bulk)) .quota-list')")
 await until("document.body.innerText.includes('Quota check failed')")
 await checkRows()
 await click('.statusbar button')
 await until("document.querySelector('.expand-all:enabled')")
 await checkRows(codex)
 await click('.expand-all')
 await checkRows(go,codex)
 await click('.collapse-all')
 await checkRows()
 await click('.expand-all')
 await checkRows(go,codex)
 await click('.statusbar button')
 await until("document.querySelectorAll('.quota-summary').length===10")
 await click('.expand-all')
 await until("document.querySelectorAll('.quota-summary[aria-expanded=true]').length===8")
 const capture=async name=>{
   await delay(process.env.ARGUS_UI_CAPTURE?180:60)
   assert.ok(await run("document.documentElement.scrollWidth<=document.documentElement.clientWidth"))
   assert.deepEqual(await run(`[...document.querySelectorAll('.quota-overview,.quota-summary,.quota-card,.quota-detail,dialog[open],.provider-row,.trends,.usage-line,.trend-chart button,.alert-options,#notifications:popover-open,.alert-line')]
     .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)`),[])
   if(process.env.ARGUS_UI_CAPTURE){
     writeFileSync(join(process.env.ARGUS_UI_CAPTURE,name+'.png'),(await win.webContents.capturePage()).toPNG())
   }
 }
 async function trendLayout(){
   const {frame,rows,overflow}=await run(`(()=>{
     const chart=document.querySelector('.trend-chart')
     const total=document.querySelector('.trend-total').getBoundingClientRect()
     const box=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]}
     const columns=[...chart.children]
     const frame=[box(chart),[total.x,total.y,total.width],...columns.map(box)]
     const rows=columns.map(button=>[...button.children].map(el=>{
       const {y,height}=el.getBoundingClientRect()
       return [y,height]
     }))
     const overflow=[chart,...columns].some(el=>el.scrollWidth>el.clientWidth+1) ||
       columns.some(button=>[...button.children].some(el=>{
         const cell=button.getBoundingClientRect(), text=el.getBoundingClientRect()
         const wrapped=!el.matches('.trend-bars')&&text.height>parseFloat(getComputedStyle(el).lineHeight)+1
         return text.left<cell.left || text.right>cell.right || wrapped
       }))
     return {frame,rows,overflow}
   })()`)
   assert.equal(overflow,false,'Keep all trend labels on one line inside their columns')
   assert.equal(rows.length,8)
   for(const row of rows)assert.deepEqual(row,rows[0],'Align values, bars, calls and dates across all periods')
   return {frame,rows:rows[0]}
 }
 const picker='.trend-tools select'
 const toolbar=()=>run(`Array.from(document.querySelectorAll('.trend-tools select,.trend-tools button'),el=>{
   const {x,y,width,height}=el.getBoundingClientRect()
   return [x,y,width,height]
 })`)
 async function checkProviderPicker(prefix,layout){
   await click(picker)
   await until("!!document.querySelector('.trend-tools select:open')")
   assert.equal(await run("getComputedStyle(document.querySelector('.trend-tools select')).appearance"),'base-select')
   assert.ok(await run(`(()=>{
     const select=document.querySelector('.trend-tools select'),box=select.getBoundingClientRect()
     const first=select.options[0].getBoundingClientRect()
     return Math.abs(first.left-box.left)<=2 && Math.abs(first.top-box.bottom-5)<=1 && first.right<=box.right
   })()`),'Open the provider list directly under its trigger inside the dialog')
   assert.deepEqual(await toolbar(),layout)
   await capture(prefix+'-providers')
   key('Down')
   await until("document.activeElement.matches('.trend-tools option:nth-child(2)')")
   key('Escape')
   await until("document.activeElement.matches('.trends .trend-tools select:not(:open)')")
   assert.equal(await run("document.querySelector('.trend-tools select').value"),'')
   key('Tab')
   await until("document.activeElement.matches('.trend-tools button:first-child')")
   key('Tab',['shift'])
   await until("document.activeElement.matches('.trend-tools select')")
   key('Space')
   await until("!!document.querySelector('.trend-tools select:open')")
   key('End')
   await until("document.activeElement.matches('.trend-tools option:last-child')")
   key('Enter')
   await until("!!document.querySelector('.trend-empty') && !document.querySelector('.trend-tools select:open')")
   assert.deepEqual(await toolbar(),layout)
   assert.equal(await run("document.querySelector('.trend-tools select').value"),'local-provider-'+'x'.repeat(48))
   await capture(prefix+'-provider-selected')
   await click(picker)
   await until("!!document.querySelector('.trend-tools select:open')")
   // The selected long ID must wrap inside the picker and remain clickable above the chart.
   assert.ok(await run(`(()=>{
     const select=document.querySelector('.trend-tools select'),box=select.getBoundingClientRect()
     const last=select.selectedOptions[0],rect=last.getBoundingClientRect()
     return rect.top>box.bottom && rect.bottom<=box.bottom+244 && rect.bottom<=innerHeight &&
       rect.left>=box.left && rect.right<=box.right && rect.height>box.height &&
       last.scrollWidth<=last.clientWidth && document.elementFromPoint(rect.left+20,rect.bottom-5)===last
   })()`))
   await capture(prefix+'-providers-end')
   key('Home')
   await until("document.activeElement.matches('.trend-tools option:first-child')")
   await click('.trend-tools option:first-child')
   await until("!!document.querySelector('.usage-group')")
 }
 for(const [width,height] of [[940,650],[1250,820],[1920,992]]){
   win.setContentSize(width,height)
   await until(`innerWidth===${width} && innerHeight===${height}`)
   for(const lang of ['en','zh']){
     const prefix=width+'-'+lang
     await run(`document.querySelector('header [lang=${lang}]').click()`)
     await until(`document.documentElement.lang.startsWith('${lang}')`)
     await run("document.querySelector('nav button:first-child').click()")
     await until("document.querySelector('.task-page')")
     await capture(prefix+'-tasks')
     await run("document.querySelector('nav button:nth-child(3)').click()")
     await until("document.querySelector('.analytics-page')")
     await capture(prefix+'-analytics')
     await run("document.querySelector('nav button:nth-child(2)').click()")
     await until("document.querySelector('.monitor-tools')")
     const remaining=translate(lang,'remaining')
     const resets=await run("[...document.querySelectorAll('.quota-group:nth-child(2) time')].map(t=>t.textContent)")
     assert.equal(resets.length,4)
     assert.equal(resets[0],resets[1])
     assert.equal(new Set(resets).size,3)
     assert.ok(await run("document.querySelector('.quota-overview time').title.includes("+JSON.stringify(remaining)+")"))
     assert.equal(await run("document.querySelector('.quota-overview:has(.quota-summary:disabled)>span:nth-child(4)').textContent"),'—')
     await capture(prefix+'-overview')
     await press('.quota-actions .primary')
     await until("document.activeElement.matches('#quota-menu:popover-open button:first-child')")
     assert.ok(await run("Math.abs(document.querySelector('#quota-menu').getBoundingClientRect().right-document.querySelector('.quota-actions .primary').getBoundingClientRect().right)<1"))
     await capture(prefix+'-menu')
     key('Down')
     await until("document.activeElement.matches('#quota-menu button:last-child')")
     key('Enter')
     await until("document.querySelector('dialog.settings[open]:not(.connections)')")
     key('Escape')
     await until("document.activeElement.matches('.quota-actions .primary')")
     await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'/'}))")
     await until("document.activeElement.matches('.view-search input')")
     await search('  oPeNcOdE  ',2)
     await press('.collapse-all')
     await until("document.querySelectorAll('.quota-summary[aria-expanded=false]').length===2")
     await search('',10)
     assert.equal(await run("document.querySelectorAll('.quota-summary[aria-expanded=true]').length"),6)
     await search('Codex',1)
     await press('.quota-summary')
     await search('OpenCode',2)
     await press('.expand-all')
     await until("document.querySelectorAll('.quota-summary[aria-expanded=true]').length===2")
     assert.equal(await run("document.querySelector('.quota-overview time').textContent"),resets[0])
     await capture(prefix+'-filtered')
     await press('.quota-switch button:last-child')
     await until("document.querySelectorAll('.quota-card').length===2")
     assert.equal(await run("document.querySelector('.view-search input').value"),'OpenCode')
     assert.deepEqual(await run("[...document.querySelectorAll('.quota-card h3')].map(h=>h.textContent)"),['OpenCode Go','OpenCode Zen'])
     assert.deepEqual(await run("[...document.querySelectorAll('.quota-card time[title]')].map(t=>t.textContent)"),
       resets.slice(1).map(value=>translate(lang,'reset')+' '+value))
     assert.ok(await run("document.querySelector('.quota-card').offsetWidth <= document.querySelector('.quota-cards').clientWidth / 3"))
     await capture(prefix+'-two-cards')
     await press('.collapse-all')
     await until("!document.querySelector('.card-toggle[aria-expanded=true]')")
     await press('.card-toggle')
     await until("document.querySelectorAll('.card-toggle[aria-expanded=true]').length===1")
     await press('.expand-all')
     await until("document.querySelectorAll('.card-toggle[aria-expanded=true]').length===2")
     await search('missing-account',0)
     assert.equal(await run("document.querySelector('.quota-cards .empty').textContent"),translate(lang,'noProviderMatches'))
     await press('.quota-switch button:first-child')
     await until("document.querySelector('.quota-page:not(:has(.account-bulk)) .quota-list')")
     assert.equal(await run("document.querySelector('.quota-list .empty').textContent"),translate(lang,'noProviderMatches'))
     await capture(prefix+'-no-accounts')
     await search('Codex',1)
     assert.ok(await run("document.querySelector('.quota-summary[aria-expanded=false]')"))
     await press('.quota-summary')
     await search('gemini',1)
     assert.ok(await run("document.querySelector('.quota-page:not(:has(.account-bulk)) .quota-list')"))
     await search('',10)
     await switchZone('UTC')
     await run("scrollTo(0,0);document.querySelector('.monitor-tools button').click()")
     await until("document.querySelector('.compare-periods')")
     await run("document.querySelector('.compare-periods').click()")
     await until("document.querySelector('.usage-group') && !document.querySelector('.alerts')")
     await until("document.querySelector('.analytics-page .trends')")
     assert.ok(await run("document.querySelector('nav button:nth-child(3)').ariaPressed==='true' && !document.querySelector('.usage-group[open]')"))
     await capture(prefix+'-trends')
     const layout=await toolbar()
     await checkProviderPicker(prefix,layout)
     assert.deepEqual(await run("Array.from(document.querySelectorAll('.trend-chart b'),b=>b.textContent)"),
       ['—','<0.01','0.00','999.99K','117.71','1M','8.13','66.86'])
     const details=await run("Array.from(document.querySelectorAll('.trend-chart button'),b=>b.ariaDescription)")
     assert.deepEqual(details.map(text=>text.split('\n')[0]),
       ['—','<0.01','0.00','999,994.00','117.71','999,995.00','8.13','66.86'].map(value=>translate(lang,'estimateUSD')+'  '+value))
     assert.ok(details[3].includes(translate(lang,'modelCalls')+'  999,994\n'+translate(lang,'usageTokens')+'  257,100'))
     await run("document.querySelector('.trend-chart button:nth-child(5) b').dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))")
     assert.equal(await run("document.querySelector('.analytics-page .number-hint:not([hidden])').textContent"),
       await run("document.querySelector('.trend-chart button:nth-child(5)').ariaLabel")+'\n'+details[4])
     await capture(prefix+'-trend-detail')
     assert.ok(await run("Array.from(document.querySelectorAll('.trend-chart b,.trend-chart button>span:last-of-type')).every(e=>e.scrollWidth<=e.clientWidth+1 && e.offsetHeight<20)"))
     assert.equal(await run("document.querySelector('.trend-total b:last-child button').dataset.raw"),'66.8559872')
     assert.ok(await run("document.querySelector('.usage-group>summary').textContent.includes('USD 66.86')"))
     await run("document.querySelector('.trend-total b:last-child button').dispatchEvent(new FocusEvent('focusin',{bubbles:true}))")
     await until("document.querySelector('.analytics-page .number-hint:not([hidden])')?.textContent.startsWith('66.86 · ')")
     await run("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.copied=text}})")
     await run("document.querySelector('.trend-total b:last-child button').click()")
     await until("window.copied==='66.8559872'")
     const feedback=await run("document.querySelector('.analytics-page .number-hint:not([hidden])').textContent")
     assert.equal(feedback,'✓ '+translate(lang,'copy')+' · 66.86')
     await run("document.querySelector('.trend-chart button:nth-child(2)').click()")
     await until("document.querySelector('.trend-total').innerText.includes('<0.01')")
     await switchZone('Asia/Shanghai')
     await until("document.querySelector('.trend-chart button:nth-child(2)[aria-pressed=true]')")
     assert.ok(await run("document.querySelector('.trend-total').innerText.includes('<0.01')"))
     await run("document.querySelectorAll('.usage-group summary').forEach(el=>el.click());document.querySelector('.trend-total').scrollIntoView()")
     assert.equal(await run("document.querySelector('.trend-total span:nth-child(3) button').textContent"),'257.1K')
     assert.equal(await run("document.querySelector('.usage-calls .usage-number').textContent"),'1.01K')
     // Let the scroll event settle before testing the hint, which hides on scroll.
     await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
     await run(`document.querySelector('.trend-total span:nth-child(3) button').click()`)
     await until("window.copied==='257100' && document.querySelector('.analytics-page .number-hint:not([hidden])')")
     assert.equal(await run("document.querySelector('.usage-group>.usage-line:last-of-type span:last-child button').dataset.raw"),'0.006')
     assert.equal(await run("document.querySelector('.usage-calls .usage-line span:last-child').textContent"),'USD <0.01')
     await capture(prefix+'-calls')
     const filter=id=>run(`(()=>{
       const select=document.querySelector('.trend-tools select')
       select.value='${id}'
       select.dispatchEvent(new Event('change',{bubbles:true}))
     })()`)
     await filter('openai')
     await until("document.querySelector('.trend-empty')")
     await filter('')
     await until("document.querySelector('.usage-group')")
     await run("scrollTo(0,0);document.querySelector('.trend-tools button:nth-child(2)').click()")
     await until("document.querySelector('.trend-empty')")
     await capture(prefix+'-no-calls')
     assert.deepEqual(await toolbar(),layout)
     await run("document.querySelector('.trend-tools button:last-child').click()")
     await until(`document.querySelector('.trends .empty')?.textContent===${JSON.stringify(translate(lang,'unavailableSources').replace('{sources}',translate(lang,'history')))}`)
     assert.ok(await run("document.querySelector('nav button:nth-child(3)').ariaPressed==='true'"))
     await capture(prefix+'-error')
     assert.deepEqual(await toolbar(),layout)
     await run("document.querySelector('.trend-tools button:first-child').click()")
     await until("document.querySelector('.usage-group')")
     await run("document.querySelector('.trend-tools button:last-child').click()")
     await until("document.querySelector('.usage-group')")
     assert.deepEqual(await toolbar(),layout)
     await click('.trend-tools button:nth-child(2)')
     await until("document.querySelector('.trend-empty')")
     await switchZone('America/Toronto')
     await until("document.querySelector('.usage-group')")
     const weekly=await trendLayout()
     assert.equal(weekly.rows.length,4)
     await capture(prefix+'-weekly')
     for(const interval of ['monthly','daily','weekly','monthly','weekly']){
       const index=['daily','weekly','monthly'].indexOf(interval)+1
       await run('window.lens.holdTrend()')
       await press('.trend-tools button:nth-child('+index+')')
       await until("document.querySelector('.trend-chart[aria-busy=true]')")
       assert.deepEqual((await trendLayout()).frame,weekly.frame,prefix+' loading '+interval)
       await run('window.lens.releaseTrend()')
       await until("document.querySelector('.usage-group')")
       assert.deepEqual(await trendLayout(),weekly,prefix+' '+interval)
       assert.deepEqual(await toolbar(),layout,prefix+' toolbar '+interval)
       if(interval==='monthly'){
         assert.deepEqual(await run("Array.from(document.querySelectorAll('.trend-chart small'),el=>el.textContent).slice(-4)"),
           ['2026-10','2026-11','2026-12','2027-01'])
         const december=new Intl.DateTimeFormat(lang,{month:'long',year:'numeric',timeZone:'America/Toronto'}).format(starts['America/Toronto'].monthly[6])
         assert.ok(await run(`document.querySelector('.trend-chart button:nth-child(7)').ariaLabel.startsWith(${JSON.stringify(december)})`))
         await capture(prefix+'-monthly')
       }
     }
     await filter('openai')
     await until("document.querySelector('.trend-empty')")
     assert.deepEqual(await trendLayout(),weekly,prefix+' empty filter')
     await filter('deepseek')
     await until("document.querySelector('.usage-group')")
     await run("document.querySelector('.usage-dialog').close()")
     await until("!document.querySelector('.usage-dialog')")
     await click('.analytics-back')
     await until("document.querySelector('.quota-page')")
     await run("scrollTo(0,100);document.querySelector('.monitor-tools button').click()")
     await until("document.querySelector('.compare-periods')")
     await run("document.querySelector('.compare-periods').click()")
     await until("document.querySelector('.analytics-page .trends')")
     await until("document.querySelector('.trend-tools button:nth-child(2)[aria-pressed=true]')")
     assert.equal(await run("document.querySelector('.trend-tools select').value"),'deepseek')
     await filter('')
     await run("document.querySelector('.usage-dialog').close()")
     await until("!document.querySelector('.usage-dialog')")
     await click('.analytics-back')
     await until("document.querySelector('.quota-page')")
     assert.equal(await run('scrollY'),100)
     assert.equal(await run("document.querySelectorAll('.quota-summary[aria-expanded=true]').length"),8)
     await run("scrollTo(0,0)")
     const pressAlert=selector=>run(`document.querySelector('${selector}').click()`)
     await pressAlert('.bell')
     await until("document.querySelector('#notifications:popover-open') && document.querySelectorAll('.alert-line').length===3")
     const panelWidth=()=>run("document.querySelector('#notifications').offsetWidth")
     assert.equal(await run("document.querySelector('#notifications').getBoundingClientRect().right"),
       await run("document.querySelector('header').getBoundingClientRect().right"))
     assert.equal(await panelWidth(),width===940?290:320)
     assert.equal(await run("document.querySelector('#notifications .cap').offsetHeight"),44)
     assert.ok(await run("document.querySelector('#notifications').offsetHeight<=innerHeight*0.6"))
     await capture(prefix+'-bell')
     const balance='.alert-line.wallet .metric .number-detail'
     assert.equal(await run(`document.querySelector('${balance}').textContent`),'CNY 25.12')
     await run(`document.querySelector('${balance}').click()`)
     await until("document.querySelector('#notifications:popover-open .number-detail-tip:popover-open bdi')?.textContent==='CNY 25.12'")
     await run("document.querySelector('#notifications .number-copy').click()")
     await until("window.copied==='25.12345'")
     await pressAlert('#notifications .textbtn')
     await until("document.querySelector('.alert-options')")
     assert.equal(await panelWidth(),width===940?410:440)
     await capture(prefix+'-options')
     const lead='.alert-options input[name=resetAmount]'
     const editLead=value=>run(`(()=>{
       const field=document.querySelector('${lead}')
       field.value='${value}'
       field.dispatchEvent(new FocusEvent('focusout',{bubbles:true}))
     })()`)
     await editLead(6)
     await until("JSON.parse(localStorage.getItem('alertOptions'))?.resetAmount===6")
     for(const invalid of ['',0,1.5,-5]){
       await editLead(invalid)
       assert.equal(await run(`document.querySelector('${lead}').value`),'6')
     }
     await pressAlert('.reset-units button:first-child')
     await until("document.querySelector('.bell b').textContent==='2' && JSON.parse(localStorage.getItem('alertOptions')).resetUnit==='minutes'")
     assert.equal(await run(`document.querySelector('${lead}').value`),'6')
     await editLead(30)
     await until("document.querySelector('.bell b').textContent==='3'")
     await pressAlert('.pref.clock input[type=checkbox]')
     await until(`document.querySelector('${lead}').disabled && !document.querySelector('.reset-units button:enabled') && document.querySelector('.bell b').textContent==='2'`)
     await pressAlert('.pref.clock input[type=checkbox]')
     await pressAlert('.restore-lead')
     await until(`document.querySelector('${lead}').value==='24' && document.querySelector('.reset-units button:last-child').ariaPressed==='true' && document.querySelector('.bell b').textContent==='3'`)
     await pressAlert('.alert-options input[type=checkbox]')
     await until("document.querySelector('.bell b').textContent==='2' && document.querySelector('.alert-options input[type=number]').disabled")
     await pressAlert('.alert-options input[type=checkbox]')
     await pressAlert('#notifications .back')
     for(const n of [2,1,0]){
       await pressAlert('.alert-line button')
       await until(`document.querySelectorAll('.alert-line').length===${n}`)
     }
     await until("!document.querySelector('.bell b')")
     assert.equal(await panelWidth(),width===940?290:320)
     await capture(prefix+'-quiet')
     await pressAlert('#notifications .textbtn')
     await pressAlert('#notifications .save button')
     await until("document.querySelector('.bell b').textContent==='3'")
     await pressAlert('#notifications .x')
     await run("document.querySelectorAll('.quota-group')[3].scrollIntoView()")
     await capture(prefix+'-list')
     await run("scrollTo(0,0);document.querySelector('.quota-switch button:last-child').click()")
     await until("document.querySelectorAll('.quota-card').length===10")
     assert.equal(await run("document.querySelectorAll('.quota-card .api-credits .card-period').length"),4)
     await run("document.querySelector('.api-credits').scrollIntoView({block:'center'})")
     assert.ok(await run("[...document.querySelectorAll('.api-credits b')].every(el=>el.innerText==='—')"))
     await capture(prefix+'-billing')
     await press('.grant-preview .primary')
     await switchZone('Pacific/Kiritimati')
     await until("document.querySelector('.api-credits .quotaLow')?.textContent==='Expiry date is today.'")
     await switchZone('Pacific/Honolulu')
     await until("document.querySelector('.api-credits .quotaLow')?.textContent.includes('within seven days')")
     assert.ok(await run("document.querySelector('.api-credits').textContent.includes('Pacific/Honolulu')"))
     await press('.api-credits summary')
     assert.ok(await run("document.querySelector('.api-credits').innerText.includes('$1.24K')"))
     await run("document.querySelector('.api-credits').scrollIntoView({block:'center'})")
     await capture(prefix+'-preview')
     await press('.grant-preview .primary')
     await until("document.querySelector('.api-credits [role=status]')?.innerText.includes('could not be verified')")
     assert.ok(await run("!document.querySelector('.api-credits details')"))
     await capture(prefix+'-unsupported')
     await switchZone('')
     assert.ok(await run("document.querySelector('.account-bulk.collapse-all')"))
     assert.ok(await run("document.querySelectorAll('.quota-card')[3].textContent.includes('USD 34.50')"))
     assert.ok(await run("document.querySelectorAll('.quota-card')[7].textContent.includes('CNY')"))
     assert.ok(await run("!document.querySelector('.quota-cards').textContent.includes('NaN')"))
     assert.ok(await run(`[...document.querySelectorAll('.quota-card')].every((card,_,cards)=>
       cards.every(other=>other.offsetTop!==card.offsetTop||other.offsetHeight===card.offsetHeight))`))
     assert.equal(await run("document.querySelectorAll('.quota-card:first-child .card-more').length"),0)
     assert.equal(await run("document.querySelectorAll('.quota-card:nth-child(4)>.card-period').length"),3)
     await capture(prefix+'-cards')
     await run("document.querySelector('.quota-card:nth-child(4) .card-more').focus();document.activeElement.click()")
     await until("document.querySelector('.card-details[open]')")
     assert.equal(await run("document.querySelectorAll('.card-details .card-period').length"),7)
     for(const key of ['daySpend','weekSpend','monthSpend','freeRequests']){
       assert.ok(await run(`document.querySelector('.quota-card:nth-child(4)').textContent.includes(${JSON.stringify(translate(lang,key))})`))
     }
     await capture(prefix+'-details')
     await press('.card-details button')
     await until("!document.querySelector('.card-details')")
     assert.ok(await run("document.activeElement.matches('.card-more')"))
     await press('.quota-card:nth-child(5) .card-more')
     await until("document.querySelector('.card-details[open]')")
     assert.ok(await run(`(()=>{
       const list=document.querySelector('.card-detail-list')
       list.scrollTop=list.scrollHeight
       return list.scrollTop>0 && list.lastElementChild.textContent==='model-29'
     })()`))
     await press('.card-details button')
     await until("!document.querySelector('.card-details')")
     await run("scrollTo(0,document.body.scrollHeight)")
     await capture(prefix+'-last')
     await run("scrollTo(0,0);document.querySelector('.quota-switch button:first-child').click()")
     await until("document.querySelectorAll('.quota-summary').length===10")
     await press('.quota-actions .primary')
     await press('#quota-menu button')
     await until("document.querySelector('.provider-row')")
     await capture(prefix+'-accounts')
     await run(`[...document.querySelectorAll('.provider-row')].find(el=>el.innerText.includes('OpenCode Zen')).click()`)
     await until("document.querySelector('.account-models')")
     await run("document.querySelector('.account-models input').click()")
     await until("document.querySelectorAll('.model-list article .connected').length===32")
     assert.deepEqual(await run("Array.from(document.querySelectorAll('.model-stats .usage-number'),el=>el.textContent)"),['1.05M','128K'])
     await run("document.querySelector('.model-stats .usage-number').click()")
     await until("window.copied==='1048576' && document.querySelector('.settings .number-hint:not([hidden])')")
     await capture(prefix+'-detail')
     const masked="document.querySelector('.saved-key code')?.textContent.startsWith('•')"
     const visible="document.querySelector('.saved-key code')?.textContent.startsWith('synthetic-')"
     assert.ok(await run(masked))
     await run("document.querySelector('#monitor-key').value='unsaved-draft'")
     const inputTop=()=>run("document.querySelector('#monitor-key').getBoundingClientRect().top")
     const topBeforeCopy=await inputTop()
     const eyeLabel=()=>run("document.querySelector('.saved-key button').title")
     assert.equal(await eyeLabel(),translate(lang,'showSavedKey'))
     await press('.saved-key button:last-child')
     await until("document.querySelector('#account-key .connected')?.textContent.includes('30')")
     assert.ok(await run(masked))
     assert.equal(await inputTop(),topBeforeCopy)
     assert.equal(await run("document.querySelector('.saved-key-heading [role=status]').textContent"),'✓ '+translate(lang,'keyCopied'))
     await capture(prefix+'-key-copied')
     await press('.saved-key button:first-of-type')
     await until(visible)
     assert.equal(await run("document.querySelector('#monitor-key').value"),'unsaved-draft')
     assert.ok(await run("document.querySelector('.saved-key code').scrollWidth<=document.querySelector('.saved-key code').clientWidth"))
     assert.equal(await eyeLabel(),translate(lang,'hideSavedKey'))
     await capture(prefix+'-key-revealed')
     await press('.saved-key button:first-of-type')
     await until(masked)
     assert.equal(await inputTop(),topBeforeCopy)
     await press('.saved-key button:first-of-type')
     await until(visible)
     await run("window.dispatchEvent(new Event('blur'))")
     await until(masked)
     await press('.saved-key button:first-of-type')
     await until(visible)
     await press('.form-actions button:first-child')
     await until("!document.querySelector('.saved-key')")
     await press('.form-actions button:first-of-type')
     await until(masked)
     await press('.saved-key button:first-of-type')
     await until(visible)
     await run("document.querySelector('.connection-tools button').click()")
     await until("document.querySelector('.provider-row')")
     await run(`[...document.querySelectorAll('.provider-row')].find(el=>el.innerText.includes('OpenAI API')).click()`)
     await until("document.querySelector('#monitor-key') && document.querySelector('.model-list')?.innerText.includes('local-model')")
     assert.ok(await run(masked))
     assert.equal(await run("document.querySelector('#monitor-key').value"),'')
     await press('.saved-key button:first-of-type')
     await until("document.querySelector('#account-key .quotaEmpty')?.textContent")
     assert.equal(await run("document.querySelector('#account-key .quotaEmpty').textContent"),translate(lang,'keyAccessFailed'))
     assert.ok(await run(masked))
     await run("document.querySelector('.account-models input').click()")
     await until("document.querySelector('.model-list p') && !document.querySelector('.model-list article')")
     await capture(prefix+'-empty')
     await run("document.querySelector('.connection-tools button').click()")
     await until("document.querySelector('.provider-row')")
     await run(`[...document.querySelectorAll('.provider-row')].find(el=>el.innerText.includes('OpenRouter')).click()`)
     await until("document.querySelector('.connection-detail .quotaLow')")
     await capture(prefix+'-permission')
     await press('dialog .connection-tools button')
     await until("document.querySelector('.provider-row')")
     await run(`[...document.querySelectorAll('.provider-row')].find(el=>el.innerText.includes('Anthropic')).click()`)
     await until("document.querySelector('#monitor-key')?.required")
     assert.equal(await run("!!document.querySelector('.saved-key')"),false)
     await run("document.querySelector('dialog').close()")
     await until("!document.querySelector('dialog')")
   }
 }
 const fits=async selector=>{
   const overflow=await run(`[...document.querySelectorAll('${selector}')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`)
   assert.deepEqual(overflow,[])
 }
 for(const [width,height] of [[940,650],[1250,820]]){
   win.setContentSize(width,height)
   await win.loadFile('../out/renderer/index.html',{query:{localAccounts:String(width)}})
   await until("document.querySelector('nav')")
   await press('nav button:nth-child(2)')
   await until("document.querySelector('.quota-switch')")
   for(const layout of ['first','last']){
     await press('.quota-switch button:'+layout+'-child')
     await until("document.querySelectorAll('.quota-summary,.quota-card').length===2")
     await run("document.querySelector('.expand-all')?.click()")
     await until("document.body.textContent.includes('Codex credits')")
     const content=await run("document.body.textContent")
     const profile=width===940?'Blocked (CloudFront 403)':'Verification required'
     for(const field of ['a...@example.org','prolite','Codex credits0','Account profile'+profile,'USD'])assert.ok(content.includes(field),content)
     assert.equal(content.includes('Last known contact'),width===1250)
     await fits('body,.quota-line,.quota-card,.card-period')
     await capture('local-accounts-'+layout+'-'+width)
   }
   await press('.quota-actions .primary')
   await press('#quota-menu button')
   await until("document.querySelector('.provider-row')")
   await run("[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('DeepSeek Harness')).click()")
   await until("document.querySelector('.connection-detail')?.textContent.includes('Wallet verified')")
   const detail=await run("document.querySelector('.connection-detail').textContent")
   assert.match(detail,/15 minutes/)
   assert.ok(detail.includes(width===940?'CloudFront returned HTTP 403':'browser verification'),detail)
   assert.equal(detail.includes('Last known contact'),width===1250)
   await fits('dialog,.connection-detail,.form-actions')
   await capture('local-profile-'+width)
   await win.loadFile('../out/renderer/index.html',{query:{plans:String(width)}})
   await until("document.querySelector('nav')")
   await press('nav button:nth-child(2)')
   await until("document.querySelector('.quota-switch')")
   for(const layout of ['first','last']){
     await press('.quota-switch button:'+layout+'-child')
     await until("document.querySelectorAll('.quota-summary,.quota-card').length===29")
     await run("document.querySelector('.expand-all')?.click()")
     await until("document.body.innerText.includes('Base credits left')")
     const content=await run("document.body.textContent")
     for(const field of ['Team ...123456','USD 0','Extra usage balance','Premium','Claude and GPT models','Volcengine Ark Coding Plan'])assert.ok(content.includes(field),content)
     for(const value of ['Meta Muse App','310M','12.5M','Billing period ends','Meta Muse Code','Session','TRAE China','Credits used','0 points','0 credits','Bundled credits','Package expires',
       'Next credit expiry','USD <0.01','Frozen funds',width===940?'Included allowance':'Included balance'])assert.ok(content.includes(value),value)
     assert.ok(!content.includes(translate('en','unlimitedWindow')))
     await fits('body,.quota-line,.quota-card,.card-period')
     await capture('billing-'+layout+'-'+width)
   }
   await press('.quota-switch button:first-child')
   await press('.quota-actions .primary')
   await press('#quota-menu button')
   await until("document.querySelector('.provider-row')")
   const methods=await run("document.querySelector('.connection-scroll').textContent")
   for(const label of ['Local sign-in','CLI profile','Team key','API key','Web sign-in','Billing token'])assert.ok(methods.includes(label),label)
   await capture('billing-methods-'+width)
   for(const [term,count] of [['local sign-in',13],['web sign-in',9],['cli profile',2],['billing token',2],['team key',1],['api key',26],['',null]]){
     await run(`(()=>{
       const input=document.querySelector('.connection-tools input')
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(term)})
       input.dispatchEvent(new Event('input',{bubbles:true}))
     })()`)
     await until("document.querySelectorAll('.provider-row').length"+(count?'==='+count:'>28'))
   }
   for(const name of ['Meta Muse App','Meta Muse Code','TRAE China','Doubao Membership','Xiaomi MiMo Token Plan','Xiaomi MiMo API','Tencent TokenHub Personal','Tencent TokenHub Hunyuan','Poe','Hugging Face','Hugging Face Organization','Synthetic','Novita AI','fal.ai',
     'Antigravity Model Credits','Ollama Cloud','Venice AI','AIHubMix','Qoder Global','Qoder China','StepFun Step Plan (CN)','WorkBuddy / CodeBuddy',
     'xAI API prepaid','Google Antigravity','Volcengine Ark Coding Plan','Bailian Coding Plan','Grok Build','Kiro','Windsurf']){
     await run("[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('"+name+"')).click()")
     await until("document.querySelector('.connection-detail')")
     if(["Xiaomi MiMo Token Plan","Xiaomi MiMo API","Poe","Hugging Face","Hugging Face Organization","Synthetic","Novita AI","fal.ai","Ollama Cloud","Venice AI"].includes(name)){
       await until("document.querySelector('#monitor-key')")
       if(name==='Hugging Face Organization')await until("document.querySelector('#workspace-id')")
     }else if(name==='xAI API prepaid'){
       assert.ok(await run("document.querySelector('.connection-detail').textContent.includes('ListPrepaidBalanceChanges')"))
       assert.ok(await run("(()=>{const input=document.querySelector('#monitor-key');input.value='invalid';return !input.checkValidity()})()"))
     }else{
       await press('.form-actions button')
       await until("document.querySelector('.form-actions')?.textContent.includes('Connect and sync')")
       await press('.form-actions button.primary')
       await until("document.querySelector('.connection-detail')?.textContent.includes('Quota check failed')")
     }
     await fits('dialog,.connection-detail,.form-actions')
     await press('dialog .connection-tools button')
   }
   await press('dialog .panel-heading>button')
   await until("document.querySelector('.view-tools [role=status]')?.textContent==='11 / 11'")
   await win.loadFile('../out/renderer/index.html',{query:{single:String(width)}})
   await until("document.querySelector('nav')")
   await press('nav button:nth-child(2)')
   await until("document.querySelector('.view-tools [role=status]')?.textContent==='1 / 1'")
   assert.ok(!await run("document.querySelector('.dashboard-error')"))
   for(const selector of ['.quota-list','.quota-cards']){
     await press('.quota-switch button:'+(selector==='.quota-list'?'first':'last')+'-child')
     await until("document.querySelector('"+selector+"')?.textContent.includes('MiniMax API (CN)')")
     assert.match(await run("document.querySelector('"+selector+"').textContent"),/11\s*models/)
     await fits('.quota-line,.quota-card,.card-period')
   }
   await press('.quota-switch button:first-child')
   await win.loadFile('../out/renderer/index.html',{query:{paused:String(width)}})
   await until("document.querySelector('nav')")
   await press('nav button:nth-child(2)')
   await until("document.querySelector('.quota-list .empty,.quota-cards .empty')?.textContent.includes('Ignored / paused')")
   await fits('.quota-actions,.empty')
   for(const lang of ['zh','en']){
     await win.loadFile('../out/renderer/index.html',{query:{login:String(width)}})
     await until("document.querySelector('nav')")
     await press('nav button:nth-child(2)')
     await until("document.querySelector('.empty button')")
     await press('.app-trigger')
     await until("document.querySelector('#app-menu:popover-open')")
     await press('#app-menu [lang='+lang+']')
     await until(`document.documentElement.lang.startsWith('${lang}')`)
     await press('.app-trigger')
     await press('.empty button')
     await until("document.querySelector('.provider-row')")
     await press('.connection-filters button:nth-child(4)')
     await until("document.querySelector('.provider-row [data-state=pendingCheck]')")
     assert.equal(await run("document.querySelectorAll('.provider-row').length"),2)
     await run("[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('Codex')).click()")
     await until(`document.querySelector('.connection-detail')?.textContent.includes('${translate(lang,'codexMissing')}')`)
     assert.equal(await run("!!document.querySelector('.account-login')"),false)
     assert.ok(await run("document.querySelector('.connection-tools [data-state=pendingCheck]')!==null"))
     if(lang==='zh')assert.ok((await run("document.querySelector('.connection-detail').textContent")).includes(translate(lang,'clientMissing')))
     else assert.match(await run("document.querySelector('.connection-detail').textContent"),/Update the ChatGPT desktop app.*official Codex CLI.*Check signed-in client/)
     await press('.codex-setup')
     assert.equal(await run("document.documentElement.dataset.opened"),'https://developers.openai.com/codex/cli')
     await fits('dialog,.connection-detail,.form-actions,.codex-setup')
     assert.ok(await run("document.querySelector('#app-menu .languages')&&!document.querySelector('dialog .languages')"))
     await press('.form-actions .primary')
     await until(`document.querySelector('.connection-detail')?.textContent.includes('Codex Desktop · account/read · ${displayValue(lang,'timeout')}')`)
     assert.ok(await run("!!document.querySelector('.connection-tools [data-state=checkFailed]')&&!document.querySelector('.codex-setup')"))
     await fits('dialog,.connection-detail,.form-actions')
     await press('.connection-tools button')
     await press('.connection-filters button:first-child')
     const actionPosition=()=>run(`['.connection-detail','.form-actions .primary'].map(selector=>{
       const {bottom,right}=document.querySelector(selector).getBoundingClientRect()
       return [bottom,right]
     })`)
     for(const name of ['OpenRouter','Claude Code']){
       await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('${name}')).click()`)
       await until("document.querySelector('.account-login')")
       await fits('dialog,.connection-detail,.form-actions')
       const before=await actionPosition()
       await capture('login-'+name+'-'+lang+'-'+width)
       await press('.account-login')
       if(name==='OpenRouter'){
         await until("document.querySelector('.connection-detail [role=status] button')")
         await press('.connection-detail [role=status] button')
       }
       await until(`document.querySelector('.dialog-message')?.textContent===${JSON.stringify(translate(lang,name==='OpenRouter'?'cancelled':'loginFailed'))}`)
       assert.deepEqual(await actionPosition(),before)
       assert.ok(await run("document.querySelector('.form-actions .dialog-message')?.scrollHeight<=22"))
       assert.equal(await run("document.querySelector('.account-login').textContent"),translate(lang,'loginButton').replace('{name}',name))
       if(name==='Claude Code'){
         await press('.form-actions .primary')
         await until(`document.querySelector('.form-actions .dialog-message')?.textContent===${JSON.stringify(translate(lang,'synced'))}`)
         assert.deepEqual(await actionPosition(),before)
       }
       await fits('dialog,.connection-detail,.form-actions')
       await press('dialog .connection-tools button')
     }
   }
   await until("document.querySelector('.provider-row')")
   await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('OpenAI API')).click()`)
   await until("document.querySelector('dialog .grant-preview .primary')")
   assert.ok(await run("document.querySelector('#monitor-key').required"))
   await press('dialog .grant-preview .primary')
   await until("document.querySelector('dialog .api-credits details')")
   await fits('dialog,.connection-detail,.api-credits,.grant-preview')
   await capture('grants-without-key-'+width)
   await win.loadFile('../out/renderer/index.html',{query:{accounts:String(width)}})
   await until(`innerWidth===${width} && innerHeight===${height} && document.querySelector('nav')`)
   await press('nav button:nth-child(2)')
   await until("document.querySelectorAll('.quota-summary').length===10")
   if(await run("!!document.querySelector('.collapse-all')"))await press('.collapse-all')
   await press('.expand-all')
   await until("document.querySelectorAll('.quota-group:nth-child(4) .quota-detail').length>=2")
   const returnTop=await run("window.scrollTo(0,160);window.scrollY")
   assert.ok(returnTop>0)
   await press('.preferences-open')
   await until("window.scrollY===0 && document.querySelector('.integrations')")
   await press('.preferences-heading button')
   await until("document.querySelectorAll('.quota-summary').length===10")
   assert.equal(await run("window.scrollY"),returnTop)
   await run("window.scrollTo(0,0)")
   for(const lang of ['en','zh']){
     const t=key=>translate(lang,key)
     await press('header [lang='+lang+']')
     await until(`document.documentElement.lang.startsWith('${lang}')`)
     for(const view of ['.quota-group','.quota-card']){
       if(view==='.quota-card')await press('.quota-switch button:last-child')
       await until(`document.querySelectorAll('${view}').length===10`)
       const texts=await run(`[...document.querySelectorAll('${view}')].map(e=>e.textContent)`)
       for(const [index,fields] of [
         [2,['OpenRouter',t('keyLimit'),t('quotaEmpty'),t('monthly'),'120.5']],
         [3,['CNY',t('cash'),'-1',t('voucher'),'2.25']],
         [4,[t('checkKey')]],
         [5,['USD',t('teamBalance'),'9.5',t('spent'),'214.2']],
         [6,['DeepSeek Harness','a•••@very-long-account-domain-1234.example.org','13.75',t('paid'),t('bonus'),'1.25']]
       ]){
         for(const field of fields)assert.ok(texts[index].includes(field),texts[index])
         assert.doesNotMatch(texts[index],/%|undefined|NaN/)
       }
       for(const [i,fields] of [[7,['GitHub Copilot','42%',t('premium_interactions'),t('unlimitedWindow')]],
         [8,['Kimi Code','10%','75%']],
         [9,['Claude Code','93%','38%']]]){
         for(const field of fields)assert.ok(texts[i].includes(field),texts[i])
       }
       assert.ok(!texts.join('').includes('Cursor'))
       await fits('body,.quota-line,.quota-card,.card-period,.panel-heading')
     }
     await press('.quota-switch button:first-child')
     await press('.quota-actions .primary')
     await press('#quota-menu button')
     await until("document.querySelector('dialog[open] .provider-row')")
     await fits('dialog,.provider-row,.connection-scroll')
     await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('DeepSeek Harness')).click()`)
     await until("document.querySelector('.connection-detail')?.textContent.includes('1234')")
     assert.equal(await run("!!document.querySelector('#monitor-key')"),false)
     await fits('dialog,.connection-detail,.form-actions')
     await press('dialog .connection-tools button')
     for(const name of ['Claude Code','GitHub Copilot','Kimi Code','Cursor']){
       await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('${name}')).click()`)
       await until("document.querySelector('.connection-detail')")
       assert.equal(await run("!!document.querySelector('#monitor-key')"),false)
       if(name==='Claude Code'){
         await press('.connection-detail details summary')
         assert.ok(await run("document.querySelector('.connection-detail textarea').value.includes('statusLine')"))
       }
       await fits('dialog,.connection-detail,.form-actions')
       await press('dialog .connection-tools button')
     }
     for(const [name,help] of [['OpenRouter','openRouterHelp'],['Kimi API (China)','kimiChinaHelp'],
       ['Kimi API (Global)','kimiGlobalHelp'],['Vercel AI Gateway','gatewayHelp']]){
       await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('${name}')).click()`)
       await until("document.querySelector('#monitor-key')")
       const details=await run("document.querySelector('.connection-detail').textContent")
       assert.ok(details.includes(t(help))&&details.includes(t('emptyDirectory')))
       await fits('dialog,.connection-detail,.form-actions')
       await press('dialog .connection-tools button')
     }
     await press('dialog .panel-heading>button')
     await until("!document.querySelector('dialog')")
   }
   await press('.statusbar button')
   await until(`document.querySelector('.quota-list').textContent.includes('${translate('zh','noKeyLimit')}')`)
   await press('.quota-switch button:last-child')
   await until("document.querySelectorAll('.quota-card').length===10")
   const cursor=await run("document.querySelector('.cursor-card').textContent")
   for(const field of ['68%','pro','USD 6.4','USD 20','USD 2.3'])assert.ok(cursor.includes(field),cursor)
   assert.ok(!cursor.includes(translate('zh','cursorConnect')))
   await fits('.cursor-card,.cursor-actions,.card-period')
   assert.ok(!await run("document.querySelector('.quota-cards').textContent.includes('DeepSeek Harness')"))
   assert.ok((await run("document.querySelector('.quota-card:nth-child(3)').textContent")).includes(translate('zh','noKeyLimit')))
   await press('.quota-switch button:first-child')
 }
 console.log('Bilingual monitor views, account settings, spending trends and alerts passed')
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
