import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const directory=mkdtempSync(join(app.getPath('temp'),'argus-news-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
const {contextBridge}=require('electron')
const now=Date.now(),args=new URLSearchParams(location.search)
const item={kind:'resetNews',date:now-600000,text:'Sample announcement: Reset in 2 hours.'+(args.has('long')?'LongLabel'.repeat(22):''),url:'https://x.com/example/status/1',reply:true}
const feed={id:'https://example.com/rss',author:'example',ids:['codex'],at:now,items:[item]}
const status={id:'https://status.example.org/history.rss',ids:['codex'],at:now,items:[
 ['investigating','Higher latency on API requests'],['resolved','Login errors on the dashboard'],
 [undefined,'Elevated errors across several APIs'],['monitoring','Slow responses'],['identified','Intermittent timeouts']
].map(([stage,text],i)=>({kind:'incident',stage,text,date:now-i*600000,url:'https://status.example.org/incidents/'+i}))}
const topics=[
 ['correction','Correction to the maintenance window'],['resetNews','Weekly usage limits increased'],
 ['releaseNews','New model available in the CLI'],['priceNews','Lower prices for cached input'],
 ['posts','Developer Q&A this Friday']
].map(([kind,text],i)=>({
 kind,date:now-(i+5)*600000,text,url:'https://example.com/'+i
}))
if(!args.has('long'))feed.items.push({...item,reference:item.url,url:item.url+'2',date:now-5000,text:'Correction: reset in 1 hour.'})
if(args.has('cancel'))feed.items.push({...item,reference:item.url,url:item.url+'3',date:now,text:'Reset cancelled.'})
contextBridge.exposeInMainWorld('lens',{
 language:async()=>args.get('lang'),
 dashboard:async()=>({rows:[],sessions:[],events:[],meters:[{id:'codex',at:now,rows:[{period:'weekly',value:50}]}]}),
 intelligence:async()=>args.has('empty')?[]:args.has('topics')?[{...status,items:status.items.slice(0,1)},{...feed,items:topics}]:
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
 writeFileSync(join(process.env.ARGUS_NEWS_CAPTURE,name+'.png'),(await win.webContents.capturePage()).toPNG())
}
const color=selector=>run('getComputedStyle(document.querySelector("'+selector+'")).color')
try{
 for(const [width,height] of [[940,650],[1250,820]])for(const lang of ['zh','en']){
  win.setContentSize(width,height)
  await win.loadFile('../out/renderer/index.html',{query:{lang,long:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel-detail p')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  await capture('long-'+lang+width)
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang}})
  await click('.bell')
  await wait("!!document.querySelector('.news-link .news-schedule')")
  await click('.news-link')
  await wait("!!document.querySelector('.intel-detail')")
  assert.equal(await run("document.querySelectorAll('.intel-list button').length"),1)
  assert.equal(await run("document.querySelectorAll('.news-history button').length"),1)
  assert.ok(await run("document.querySelector('.news-schedule strong').textContent.startsWith('00:59:')"))
  const initial=await run("document.querySelector('.news-schedule strong').textContent")
  await wait("document.querySelector('.news-schedule strong').textContent!=='"+initial+"'")
  assert.ok(await run("document.body.scrollWidth<=innerWidth&&!!document.querySelector('.intel em')"))
  await capture(lang+width)
  await click('.intel>.page-title button')
  await wait("!!document.querySelector('.intel-source')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  assert.notEqual(await color('[data-sync=newsStale]'),await color('[data-sync=connected]'))
  await capture('sources-'+lang+width)
  await click('.intel>label input')
  await wait("document.querySelector('.intel-source input').disabled")
  assert.equal(await run("document.querySelectorAll('[data-sync=newsOff]').length"),3)
  await click('.intel>label input')
  await win.loadFile('../out/renderer/index.html',{query:{lang,cancel:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.news-history button').length===2")
  assert.ok(await run("!document.querySelector('.news-schedule,.news-link,.bell b')"))
  await win.loadFile('../out/renderer/index.html',{query:{lang,empty:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel .empty')")
  await capture('empty-'+lang+width)
  await run('localStorage.clear()')
  await win.loadFile('../out/renderer/index.html',{query:{lang,reports:'1'}})
  await click('.bell')
  await wait("!!document.querySelector('.news-link [data-stage=investigating]')")
  const red=await color('.news-link [data-stage=investigating]')
  const green=await color('.news-link [data-stage=resolved]')
  assert.notEqual(red,green)
  await capture('bell-'+lang+width)
  await click('.bell')
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel-detail [data-stage=investigating]')")
  const labels=await run("Array.from(document.querySelectorAll('.intel-list .news-label>span'),s=>s.textContent)")
  // Check the Chinese translations for all report stages.
  assert.deepEqual(labels,lang==='zh'?['\u6392\u67e5\u4e2d','\u5df2\u89e3\u51b3','\u8fdb\u5c55\u672a\u77e5','\u89c2\u5bdf\u4e2d','\u5df2\u5b9a\u4f4d']:
   ['Investigating','Resolved','Stage unknown','Monitoring','Identified'])
  assert.equal(await color('.intel-detail .news-label'),red)
  assert.equal(await color('.intel-list [data-stage=resolved]'),green)
  const neutral=await color('.intel-list [data-stage=unknownStage]')
  assert.ok(![red,green].includes(neutral))
  const colors=await Promise.all(['releaseNews','priceNews','posts','resetNews','correction'].map(k=>color('.intel-list [data-kind='+k+']')))
  assert.equal(colors[0],colors[1])
  assert.equal(colors[3],colors[4])
  assert.equal(colors[2],neutral)
  assert.equal(await color('.intel-list [data-stage=identified]'),red)
  const monitoring=await color('.intel-list [data-stage=monitoring]')
  assert.equal(await color('.news-link [data-stage=monitoring]'),monitoring)
  assert.equal(new Set([red,green,neutral,monitoring,colors[0],colors[3]]).size,6)
  assert.equal(await color('.intel-list button:first-child b'),await color('.intel-list button:last-child b'))
  assert.equal(await color('.news-link [data-kind=correction]'),colors[4])
  await run("const types=document.querySelector('.intel-tools select:last-of-type');types.value='incident';types.dispatchEvent(new Event('change',{bubbles:true}))")
  await wait("document.querySelectorAll('.intel-list button').length===5")
  assert.ok(await run("Array.from(document.querySelectorAll('.intel-grid article,.intel-list,.news-meta')).every(e=>e.scrollWidth<=e.clientWidth)"))
  await capture('reports-'+lang+width)
  await click('.intel-list button:first-child')
  assert.equal(await color('.intel-list [data-stage=investigating]'),red)
  assert.ok(await run("!document.querySelector('.intel-list button:first-child .news-unread')&&document.querySelectorAll('.news-unread[aria-label]').length===4"))
  await click('.intel-list button:nth-child(2)')
  assert.equal(await color('.intel-detail .news-label'),green)
  await capture('resolved-'+lang+width)
  await win.loadFile('../out/renderer/index.html',{query:{lang,topics:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.intel-list button').length===6")
  await click('.intel-list button:nth-child(2)')
  assert.equal(await color('.intel-detail .news-label'),colors[4])
  if(width===1250&&process.env.ARGUS_NEWS_CAPTURE)win.setContentSize(width,900)
  await capture('topics-'+lang+width)
  console.log('Passed',lang,width)
 }
}finally{
 win.destroy()
 rmSync(directory,{recursive:true})
}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
