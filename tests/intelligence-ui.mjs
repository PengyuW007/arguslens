// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const directory=mkdtempSync(join(app.getPath('temp'),'argus-news-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
const {contextBridge}=require('electron')
const args=new URLSearchParams(location.search),toronto=args.has('toronto')
const morning=args.has('morning'),delivered=args.has('delivered')
const deadline=Date.parse('2026-12-27T19:00:00-05:00')
const now=delivered?Date.parse('2026-12-28T18:55:45-05:00'):morning?Date.parse('2026-12-27T08:44:10-05:00'):
 args.has('midnight')?Date.parse('2026-12-27T23:59:50-05:00'):toronto?deadline-30000:Number(args.get('now'))||Date.now()
const remaining=delivered?99:morning?89:93
let checks=[]
const item={kind:'resetNews',date:now-600000,text:'Sample announcement: Reset in 2 hours.'+(args.has('long')?'LongLabel'.repeat(22):''),url:'https://x.com/example/status/1',reply:true}
const feed={id:'https://example.com/rss',author:'example',ids:['codex'],at:now,items:[item]}
const status={id:'https://status.example.org/history.rss',ids:['codex'],at:now,items:[
 ['investigating','Higher latency on API requests'],['resolved','Login errors on the dashboard'],
 [undefined,'Elevated errors across several APIs'],['monitoring','Slow responses'],['identified','Intermittent timeouts']
].map(([stage,text],i)=>({kind:'incident',stage,text,date:now-i*600000,url:'https://status.example.org/incidents/'+i}))}
const topics=[
 ['correction','Correction to the maintenance window'],['resetNews','Weekly usage limits increased'],
 ['releaseNews','New model available in the CLI'],['priceNews','Lower prices for cached input'],
 ['posts','Developer Q&A this Friday'],['featureNews','Introducing fast mode']
].map(([kind,text],i)=>({
 kind,date:now-(i+5)*600000,text,url:'https://example.com/'+i
}))
const accounts=['go','deepseek','openrouter','moonshotai-cn','moonshotai','vercel','zen','openai-api','minimax-coding-plan']
const features=[
 'Fast mode is rolling out to subscribers',
 'A larger context window is now available',
 'New controls for reasoning effort',
 'Agent mode now supports longer tasks',
 'Expanded context for document analysis',
 'New reasoning settings for developers',
 'Subagents can now work in parallel',
 'Fast mode is now available in the API',
 'Introducing a new reasoning mode'
]
const updates=[
 ['releaseNews','New coding model available in the CLI'],
 ['featureNews','Introducing fast mode for interactive sessions'],
 ['resetNews','Weekly usage limits increased for subscribers'],
 ['releaseNews','New reasoning model now available to all teams'],
 ['featureNews','Expanded context window for longer coding tasks']
].map(([kind,text],i)=>({kind,text,date:now-(i*2+1)*3600000,url:'https://example.com/posts/'+i}))
const busyFeeds=[{...feed,items:updates},...accounts.map((id,i)=>({
 ...feed,id:'https://example.com/'+id,author:'provider'+i,ids:[id],
 items:[{...topics[5],text:features[i],date:now-(i*2+2)*3600000,url:'https://example.com/features/'+i}]
}))]
if(!args.has('long'))feed.items.push({...item,reference:item.url,url:item.url+'2',date:now-5000,text:'Correction: reset in 1 hour.'})
if(args.has('cancel'))feed.items.push({...item,reference:item.url,url:item.url+'3',date:now,text:'Reset cancelled.'})
if(args.has('rounds')){
 feed.author='thsottiaux'
 feed.items=[{...item,date:now-10800000,text:'Codex reset in 1 hour.'},
  {...item,url:item.url+'4',reference:item.url,text:'A second Codex reset in 25 minutes.'}]
}
if(args.has('multi')){
 feed.author='thsottiaux'
 feed.items=[{...item,text:'Codex 5-hour reset in 1 hour.'},
  {...item,url:item.url+'4',text:'A second Codex weekly quota reset in 2 hours.'}]
}
if(toronto){
 feed.author='thsottiaux'
 feed.items=[{...item,date:deadline-600000,text:'Codex weekly reset by 4pm PST today.'}]
 if(delivered)feed.items=[{...item,date:Date.parse('2026-12-28T18:03:00-05:00'),
   text:'We considered some changes, but instead we will ship a reset by 4pm PST.'}]
 if(morning)feed.items=[
   {...item,date:Date.parse('2026-12-25T22:49Z'),text:'Codex weekly reset tomorrow by 4pm PST.'},
   {...item,date:Date.parse('2026-12-26T22:49Z'),url:item.url+'4',text:'A second Codex weekly reset tomorrow by 4pm PST.'}
 ]
}
const early=args.has('early')
if(early){
 item.text='Codex 5-hour reset in 2 hours.'
 feed.items.push({...topics[5],date:now-1000})
}
const mirrors=['teapawt.net','ruf.st'].flatMap(host=>
 ['thsottiaux','thsottiaux/with_replies','OpenAIDevs','sama'].map(path=>({
  ...feed,id:'https://'+host+'/'+path+'/rss',author:path.split('/')[0],failed:host==='teapawt.net',
  items:path.endsWith('with_replies')?[item]:[]
 })))
contextBridge.exposeInMainWorld('lens',{
 language:async()=>args.get('lang'),
 checks:()=>checks,
 sync:async id=>{checks.push(id);return 'synced'},
 dashboard:async()=>({rows:[],sessions:[],events:[],meters:toronto?[
   {id:'go',at:now,left:100,rows:[{period:'hours',hours:5,value:100,reset:now+18000000}]},
   {id:'codex',at:checks.length?deadline+1000:now,left:checks.length>1?100:remaining,
     rows:[{period:'hours',hours:168,value:checks.length>1?100:remaining,reset:delivered?Date.parse('2027-01-04T18:36:27-05:00'):checks.length>1?deadline+168*3600000:Date.parse('2027-01-02T17:56:54-05:00')}]}
 ]:[...(args.has('multi')?[{id:'go',at:now,left:72,rows:[{period:'hours',hours:5,value:72,reset:now+14400000}]}]:[]),{id:'codex',at:now,left:args.has('multi')?51:early?82:null,error:args.has('reports')?'codexUnavailable':undefined,
  previouslyConnected:args.has('reports'),
  rows:args.has('multi')||args.has('busy')||args.has('rounds')||early?[{period:'hours',hours:5,value:82,reset:now+7200000},{period:'weekly',value:early?91:51,reset:now+172800000}]:[{period:'weekly',value:50}]},
  {id:'deepseek',at:now,left:true,rows:[{currency:'CNY',value:'95.504987',paid:'95.504987',bonus:'0'}]},
  {id:'minimax-coding-plan',at:now-61000,left:73,rows:[{period:'weekly',value:73}]}
 ]}),
 intelligence:async()=>args.has('ipc')?'failed':args.has('empty')?[]:
  args.has('multi')?[feed,{...feed,id:'go',author:'opencode',ids:['go'],items:[{...item,url:'https://example.com/go',text:'OpenCode Go reset in 90 minutes.'}]}]:
  args.has('mirrors')?mirrors:
  args.has('outage')?[status,{...feed,failed:true,items:args.has('cached')?feed.items:[]}]:
  args.has('busy')?busyFeeds:args.has('topics')?[{...status,items:status.items.slice(0,1)},{...feed,items:topics}]:
  args.has('reports')?[status,{...feed,items:topics}]:
  [feed,{...feed,id:feed.id+'/with_replies'},{...feed,id:'https://example.org/rss',items:[],failed:true}]
})
`)
app.disableHardwareAcceleration()
app.whenReady().then(async()=>{
const win=new BrowserWindow({show:false,frame:false,enableLargerThanScreen:true,webPreferences:{preload,partition:'news-test',offscreen:true,backgroundThrottling:false}})
const run=code=>win.webContents.executeJavaScript(code)
async function wait(condition){
 for(let i=0;i<100;i++){
  if(await run(condition))return
  await delay(30)
 }
 assert.fail(condition)
}
async function click(selector){
 await wait('!!document.querySelector("'+selector+'")')
 await run('document.querySelector("'+selector+'").click()')
 await delay(100)
}
async function capture(name){
 if(!process.env.ARGUS_NEWS_CAPTURE)return
 await delay(100)
 // Wait for a fresh offscreen frame after opening or updating the bell.
 const frame=once(win.webContents,'paint',{signal:AbortSignal.timeout(5000)})
 win.webContents.invalidate()
 const [,,image]=await frame
 writeFileSync(join(process.env.ARGUS_NEWS_CAPTURE,name+'.png'),image.toPNG())
}
async function checkPicker(index,name,scrolled=false){
 const selector='.intel-tools select:nth-child('+index+')'
 await win.webContents.executeJavaScript(`document.querySelector('${selector}').showPicker()`,true)
 await wait(`document.querySelector('${selector}').matches(':open')`)
 const bounds=await run(`(()=>{
  const select=document.querySelector('${selector}'),box=select.getBoundingClientRect()
  const option=select.selectedOptions[0].getBoundingClientRect()
  const first=select.options[0].getBoundingClientRect()
  return {offset:first.top-box.bottom,selected:option.top-box.bottom,bottom:option.bottom-box.bottom,left:option.left-box.left,width:option.width-box.width}
 })()`)
 await capture(name)
 assert.ok(Math.abs(bounds.left)<=2&&Math.abs(bounds.width)<=16,JSON.stringify(bounds))
 assert.ok(bounds.selected>=0&&bounds.bottom<=244,JSON.stringify(bounds))
 if(!scrolled)assert.ok(bounds.offset>=0&&bounds.offset<=6,JSON.stringify(bounds))
 win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'})
 win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'})
 await wait("!document.querySelector('.intel-tools select:open')")
}
const color=selector=>run('getComputedStyle(document.querySelector("'+selector+'")).color')
const warning=()=>run("document.querySelector('.intel>.page-title em')?.textContent")
async function checkBell(count,read){
 assert.equal(await run("Number(document.querySelector('.bell b')?.textContent??0)"),count)
 assert.ok(await run("document.querySelector('.bell').ariaLabel.endsWith(' "+count+"')"))
 if(!count)assert.ok(await run("!document.querySelector('.bell b')"))
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.news-link'),row=>row.dataset.read==='true')"),read)
 assert.deepEqual(await run("Array.from(document.querySelectorAll('.news-link'),row=>!row.querySelector('.news-unread[aria-label]'))"),read)
 assert.equal(await run("!!document.querySelector('#notifications .blank')"),!count&&!read.length)
 assert.ok(await run("Array.from(document.querySelectorAll('#notifications .inside,.news-link')).every(e=>e.scrollWidth<=e.clientWidth)"))
}
try{
 for(const [width,height] of [[940,650],[1250,820]])for(const lang of ['zh','en']){
  win.setContentSize(width,height)
  await win.loadFile('../out/renderer/index.html',{query:{lang,busy:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.intel-related button').length===3")
  assert.equal(await warning(),undefined)
  assert.equal(await run("document.querySelectorAll('.intel-window .progress-track').length"),2)
  assert.ok(await run("document.querySelector('.intel-list').scrollHeight>document.querySelector('.intel-list').clientHeight"))
  assert.ok(await run("document.body.scrollHeight<=innerHeight&&document.body.scrollWidth<=innerWidth"))
  await capture('busy-'+lang+width)
  await checkPicker(1,'accounts-'+lang+width)
  await checkPicker(2,'types-'+lang+width)
  await click('.intel-related button')
  await wait("document.querySelector('.intel-detail p').textContent.includes('fast mode')")
  assert.ok(await run("document.querySelector('.intel-list [aria-pressed=true] b').textContent.includes('fast mode')"))
  await click('.intel-list button:nth-child(4)')
  await wait("document.querySelector('.intel-account').textContent.includes('CNY 95.50')")
  assert.equal(await run("document.querySelector('.intel-account .number-detail').ariaLabel"),'CNY 95.50')
  await capture('balance-'+lang+width)
  await run("const account=document.querySelector('.intel-tools select');account.selectedIndex=account.length-1;account.dispatchEvent(new Event('change',{bubbles:true}))")
  await wait("document.querySelectorAll('.intel-list button').length===1")
  assert.ok(await run("!document.querySelector('.intel-window')"))
  await checkPicker(1,'last-account-'+lang+width,true)
  await click('.intel-tools button')
  await click('.intel-tools input[type=checkbox]')
  await wait("!!document.querySelector('.intel-detail .empty')")
  assert.ok(await run("!document.querySelector('.intel-related,.intel-account')&&document.querySelector('.intel-tools button').disabled"))
  await run("localStorage.clear()")
  await win.loadFile('../out/renderer/index.html',{query:{lang,long:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel-detail p')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  await capture('long-'+lang+width)
  await click('.intel-list button')
  await click('.bell')
  await checkBell(0,[true])
  await capture('long-read-'+lang+width)
  await run('localStorage.clear()')
  const now=Date.now(),query={lang,now:String(now)}
  await win.loadFile('../out/renderer/index.html',{query})
  await click('.bell')
  await wait("!!document.querySelector('.news-link .news-schedule')")
  await checkBell(1,[false])
  await click('.news-link')
  await wait("!!document.querySelector('.intel-detail')")
  assert.equal(await run("document.querySelectorAll('.intel-list button').length"),1)
  assert.equal(await run("document.querySelectorAll('.news-history button').length"),1)
  assert.ok(await run("document.querySelector('.intel-detail .news-schedule strong').textContent.startsWith('00:59:')"))
  const initial=await run("document.querySelector('.intel-detail .news-schedule strong').textContent")
  await wait("document.querySelector('.intel-detail .news-schedule strong').textContent!=='"+initial+"'")
  assert.ok(await run("document.body.scrollWidth<=innerWidth&&!!document.querySelector('.intel em')"))
  const summary=await run("document.querySelector('.intel>.page-title small').textContent")
  assert.deepEqual(summary.match(/\d+/g).slice(-2),['2','1'])
  if(lang==='en')assert.ok(summary.endsWith('Sources · 2 succeeded · 1 failed'))
  assert.ok((await warning()).includes('1'))
  assert.ok(await run(`(()=>{
    const zone=document.querySelector('.clock-status small').textContent
    const body=document.querySelector('.intel-detail')
    return !body.innerText.includes(zone) && body.querySelector('.intel-byline time').title.includes(zone) &&
      body.querySelector('.news-schedule time').title.includes(zone) && body.querySelector('.intel-account small').title.includes(zone)
  })()`))
  await capture(lang+width)
  await win.loadFile('../out/renderer/index.html',{query})
  await click('.bell')
  await checkBell(0,[true])
  await capture('read-reset-'+lang+width)
  await click('.news-link')
  await wait("document.querySelector('.intel-detail p')?.textContent.includes('Correction')")
  // The correction was posted five seconds before the mock clock started.
  const reset=now-5000+3600000
  await run(`Date.now=()=>${reset-1800000};void 0`)
  await wait("!!document.querySelector('.news-link .news-unread')")
  assert.ok(await run("!document.querySelector('.intel-list .news-unread')"))
  await click('.bell')
  await checkBell(1,[false])
  await click('.news-link')
  await click('.bell')
  await checkBell(0,[true])
  await run(`Date.now=()=>${reset};void 0`)
  await wait("!!document.querySelector('#notifications .blank')")
  await checkBell(0,[])
  await click('.bell')
  await win.loadFile('../out/renderer/index.html',{query})
  await click('nav button:last-child')
  await click('.intel>.page-title button')
  await wait("!!document.querySelector('.intel-source')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  assert.notEqual(await color('[data-sync=newsStale]'),await color('[data-sync=connected]'))
  await capture('sources-'+lang+width)
  await click('.intel-source:last-child input')
  assert.equal(await warning(),undefined)
  await click('.intel-source:last-child input')
  await click('.intel-source:first-child input')
  assert.ok((await warning()).includes('1'))
  await click('.intel-source:nth-child(2) input')
  assert.ok((await warning()).endsWith('(1/1)'))
  await click('.intel>label input')
  await wait("document.querySelector('.intel-source input').disabled")
  assert.equal(await warning(),undefined)
  assert.equal(await run("document.querySelectorAll('[data-sync=newsOff]').length"),3)
  await click('.intel>label input')
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,mirrors:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelector('.intel-byline small')?.textContent.includes('ruf.st')")
  assert.equal(await run("document.querySelectorAll('.intel-list button').length"),1)
  assert.ok(await run("!document.querySelector('.intel-byline em')&&!!document.querySelector('.news-schedule strong')"))
  await click('.intel>.page-title button')
  await wait("document.querySelectorAll('.intel-source').length===8")
  assert.ok(await run(`[...document.querySelectorAll('.intel-source')].every(row=>
    row.textContent.includes(row.querySelector('[data-sync=newsStale]')?'teapawt.net':'ruf.st')&&row.scrollWidth<=row.clientWidth)`))
  await capture('mirrors-'+lang+width)
  for(const cached of [false,true]){
   await win.loadFile('../out/renderer/index.html',{query:{lang,outage:'1',...(cached?{cached:'1'}:{})}})
   await click('nav button:last-child')
   await wait("document.querySelector('.intel>.page-title em')?.textContent.endsWith('(1/1)')")
   if(lang==='en')assert.equal(await warning(),cached?'Update failed. Using cached data. (1/1)':'Update failed (1/1)')
   assert.equal(await run("!!document.querySelector('.intel-byline em')"),cached)
   assert.equal(await run("!!document.querySelector('.intel-detail .empty')"),!cached)
   assert.ok(await run("!document.querySelector('.news-link')&&document.body.scrollWidth<=innerWidth"))
   await capture((cached?'cached-':'outage-')+lang+width)
  }
  await win.loadFile('../out/renderer/index.html',{query:{lang,ipc:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel .dashboard-error')")
  assert.equal(await warning(),undefined)
  await win.loadFile('../out/renderer/index.html',{query:{lang,cancel:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.news-history button').length===2")
  assert.ok(await run("!document.querySelector('.news-schedule,.news-link,.bell b')"))
  await win.loadFile('../out/renderer/index.html',{query:{lang,empty:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel .empty')")
  assert.equal(await warning(),undefined)
  await capture('empty-'+lang+width)
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,early:'1'}})
  await click('nav button:nth-child(2)')
  await wait("document.querySelectorAll('.early-reset').length===2")
  const times=await run(`[...document.querySelectorAll('.early-reset')].map(e=>
   [e.querySelector('time').textContent,e.querySelector('small').textContent])`)
  assert.deepEqual(times[0],times[1])
  assert.ok(times[0][1]&&!times[0][1].includes(times[0][0]))
  assert.ok(await run("!document.querySelector('.quota-detail:last-child .early-reset,.quota-summary button,.early-reset s')&&document.querySelectorAll('.forecast-source button').length===1"))
  await capture('early-list-'+lang+width)
  await click('.forecast-source button')
  await wait("document.querySelector('.intel-detail p').textContent.includes('Correction')")
  await click('nav button:nth-child(2)')
  await click('.quota-switch button:last-child')
  await wait("document.querySelectorAll('.quota-card .early-reset').length===1")
  assert.ok(await run("document.querySelector('.early-reset time').textContent.endsWith("+JSON.stringify(times[0][0])+") && !document.querySelector('.early-reset s')"))
  assert.ok(await run("document.body.scrollWidth<=innerWidth&&[...document.querySelectorAll('.quota-card,.early-reset')].every(e=>e.scrollWidth<=e.clientWidth+1)"))
  await capture('early-cards-'+lang+width)
  await click('.forecast-source button')
  await wait("!!document.querySelector('.news-history button')")
  await win.loadFile('../out/renderer/index.html',{query:{lang,early:'1',cancel:'1'}})
  await click('nav button:nth-child(2)')
  await wait("!!document.querySelector('.quota-card time')")
  assert.ok(await run("!document.querySelector('.early-reset')"))
  await run('localStorage.clear()')
  await run("localStorage.setItem('arguslens.timeZone','America/Toronto')")
  await win.loadFile('../out/renderer/index.html',{query:{lang,toronto:'1',morning:'1'}})
  await run("Date.now=()=>Date.parse('2026-12-27T08:44:12-05:00');void 0")
  await click('nav button:nth-child(2)')
  await wait("document.querySelector('.forecast-source')?.textContent.includes('10:15:48')")
  const checkMorning=async()=>{
   assert.ok(await run(`document.querySelectorAll('.forecast-source').length===1&&
     document.querySelectorAll('.forecast-source button').length===1&&
     document.querySelector('.forecast-source').textContent.includes('12/27 19:00')&&
     document.querySelector('.early-reset small').textContent.includes('01/02 17:56')&&
     document.querySelector('.quota-page').textContent.includes('89%')&&
     !document.querySelector('.quota-state.quotaLow,.early-reset[data-phase=waiting]')&&
     document.body.scrollWidth<=innerWidth`))
   assert.deepEqual(await run("window.lens.checks()"),[])
  }
  await checkMorning()
  await capture('morning-list-'+lang+width)
  await click('.bell')
  await wait("document.querySelectorAll('.news-link').length===1&&document.querySelector('.news-link strong')?.textContent==='10:15:48'")
  await click('.bell')
  await click('.quota-announcement')
  assert.equal(await run("document.querySelectorAll('.forecast-jump').length"),1)
  await capture('morning-drawer-'+lang+width)
  await click('.forecast-jump')
  await click('.quota-switch button:last-child')
  await checkMorning()
  await capture('morning-cards-'+lang+width)
  const changeZone=zone=>run(`localStorage.setItem('arguslens.timeZone','${zone}');
   window.dispatchEvent(new StorageEvent('storage',{key:'arguslens.timeZone',storageArea:localStorage}))`)
  await changeZone('UTC')
  await wait("document.querySelectorAll('.forecast-source').length===2")
  await changeZone('America/Toronto')
  await wait("document.querySelectorAll('.forecast-source').length===1")
  await checkMorning()
  await run("localStorage.clear();localStorage.setItem('arguslens.timeZone','America/Toronto')")
  await win.loadFile('../out/renderer/index.html',{query:{lang,toronto:'1',midnight:'1'}})
  await run("Date.now=()=>Date.parse('2026-12-27T23:59:59-05:00');void 0")
  await click('nav button:nth-child(2)')
  await wait("!!document.querySelector('.early-reset[data-phase=waiting]')")
  await run("Date.now=()=>Date.parse('2026-12-28T00:00:00-05:00');void 0")
  await wait("!document.querySelector('.forecast-source,.early-reset,.quota-state.quotaLow,.quota-announcement')")
  assert.deepEqual(await run("window.lens.checks()"),[])
  await win.loadFile('../out/renderer/index.html',{query:{lang,toronto:'1'}})
  await run("Date.now=()=>Date.parse('2026-12-27T18:59:30-05:00');void 0")
  await click('nav button:nth-child(2)')
  await wait("document.querySelectorAll('.early-reset').length===2")
  const projected=await run("Array.from(document.querySelectorAll('.early-reset'),e=>[e.querySelector('time').textContent,e.querySelector('small').textContent])")
  assert.deepEqual(projected[0],projected[1])
  assert.ok(projected[0][0].endsWith('12/27 19:00')&&projected[0][1].endsWith('01/02 17:56'))
  assert.ok(await run("!document.querySelector('.quota-group:nth-child(2) .early-reset')&&document.querySelector('.quota-group:last-child .quota-overview').textContent.includes('93%')"))
  await capture('toronto-'+lang+width)
  await run("Date.now=()=>Date.parse('2026-12-27T19:00:02-05:00');void 0")
  await wait("window.lens.checks().length===1&&!document.querySelector('.forecast-source button:disabled')")
  assert.deepEqual(await run("window.lens.checks()"),['codex'])
  assert.ok(await run("!!document.querySelector('.early-reset[data-phase=waiting]')&&!document.querySelector('.quota-announcement')"))
  await click('.forecast-source button:last-child')
  await wait("!!document.querySelector('.early-reset[data-phase=recovered]')")
  assert.deepEqual(await run("window.lens.checks()"),['codex','codex'])
  await win.loadFile('../out/renderer/index.html',{query:{lang,toronto:'1',delivered:'1'}})
  await run("Date.now=()=>Date.parse('2026-12-28T18:56:29-05:00');void 0")
  await click('nav button:nth-child(2)')
  await wait("document.querySelectorAll('.early-reset[data-phase=recovered]').length===2")
  assert.ok(await run("!document.querySelector('.quota-announcement,.news-link')&&document.querySelector('.quota-overview .early-reset small').textContent.includes(':36:27')"))
  await click('.quota-switch button:last-child')
  await wait("!!document.querySelector('.quota-card .early-reset[data-phase=recovered]')")
  assert.ok(await run("!document.querySelector('.forecast-source').textContent.includes('00:03:31')"))
  await click('.forecast-source button')
  await wait("!!document.querySelector('.news-schedule[data-recovered=true] time')")
  assert.ok(await run("!document.querySelector('.news-schedule strong,.news-link')&&document.querySelector('.news-schedule time').title.includes(':00:00')"))
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,multi:'1'}})
  await click('nav button:nth-child(2)')
  await click('.quota-announcement')
  await wait("document.querySelectorAll('.forecast-jump').length===3")
  assert.ok(await run("document.querySelector('.quota-announcement span').textContent.includes('2')&&!document.querySelector('.forecast-drawer .forecast-source')"))
  await capture('forecast-drawer-'+lang+width)
  await click('.forecast-tools button:last-child')
  assert.equal(await run("document.querySelectorAll('.forecast-jump').length"),2)
  await click('.forecast-more')
  await click('.forecast-events section:first-child .forecast-jump:last-child')
  await wait("document.activeElement.matches('.forecast-source[data-selected=true]')")
  assert.ok(await run("document.activeElement.textContent.includes('thsottiaux')"))
  await capture('forecast-list-'+lang+width)
  await click('.quota-switch button:last-child')
  await click('.quota-announcement')
  await click('.forecast-events section:last-child .forecast-jump')
  await wait("document.activeElement.matches('.quota-card .forecast-source')")
  await capture('forecast-card-'+lang+width)
  await click('.quota-announcement')
  await click('.forecast-footer button')
  await wait("!document.querySelector('.quota-announcement')&&document.querySelectorAll('.quota-card .forecast-source').length===3")
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,rounds:'1'}})
  await click('nav button:nth-child(2)')
  await wait("document.querySelectorAll('.quota-announcement strong').length===1")
  assert.ok(await run("document.querySelector('.quota-detail time')&&document.body.scrollWidth<=innerWidth"))
  await capture('rounds-'+lang+width)
  await click('.bell')
  await wait("document.querySelectorAll('.news-link .news-schedule strong').length===1")
  await click('.news-link')
  await wait("document.querySelectorAll('.intel-list button').length===2")
  assert.ok(await run("!document.querySelector('.news-history')&&document.body.scrollWidth<=innerWidth"))
  await click('.bell')
  await checkBell(1,[true])
  await click('.alert-line .row button')
  await checkBell(0,[true])
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,reports:'1'}})
  await click('.bell')
  await wait("document.querySelectorAll('.news-link').length===2")
  assert.ok(await run("!document.querySelector('.news-link [data-stage],.news-link [data-kind=featureNews]')"))
  await click('.news-link:nth-child(2)')
  await wait("document.querySelector('.intel-detail p')?.textContent.includes('New model')")
  await click('.bell')
  await checkBell(1,[false,true])
  assert.notEqual(await color('.news-link[data-read=false]'),await color('.news-link[data-read=true]'))
  await capture('mixed-'+lang+width)
  await click('.news-link:first-child')
  await wait("document.querySelector('.intel-detail p')?.textContent.includes('Weekly usage')")
  await click('.bell')
  await checkBell(0,[true,true])
  await capture('all-read-'+lang+width)
  await click('.news-link:nth-child(2)')
  await wait("document.querySelector('.intel-detail p')?.textContent.includes('New model')")
  await click('nav button:nth-child(2)')
  await wait("!!document.querySelector('.service-report')")
  assert.ok(await run("document.querySelector('.service-report').textContent.includes('Higher latency')"))
  await capture('service-'+lang+width)
  await click('.quota-switch button:last-child')
  await wait("!!document.querySelector('.quota-card .service-report')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  await capture('service-cards-'+lang+width)
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.intel-list button').length===3")
  assert.equal(await run("document.querySelectorAll('.intel-tools select:last-of-type option').length"),4)
  assert.ok(await run("Array.from(document.querySelectorAll('.intel-grid article,.intel-list,.news-meta')).every(e=>e.scrollWidth<=e.clientWidth)"))
  await run("const types=document.querySelector('.intel-tools select:last-of-type');types.value='featureNews';types.dispatchEvent(new Event('change',{bubbles:true}))")
  await wait("document.querySelectorAll('.intel-list button').length===1")
  await checkPicker(2,'selected-'+lang+width)
  assert.ok(await run("!document.querySelector('.intel-related,.intel-window')&&!!document.querySelector('.intel-account em')"))
  await click('.intel-follow button')
  await wait("!!document.querySelector('.news-link [data-kind=featureNews]')")
  await capture('topics-'+lang+width)
  console.log('Passed',lang,width)
 }
}finally{
 win.destroy()
 rmSync(directory,{recursive:true})
}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
