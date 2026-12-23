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
if(!args.has('long'))feed.items.push({...item,reference:item.url,url:item.url+'2',date:now-5000,text:'Correction: reset in 1 hour.'})
if(args.has('cancel'))feed.items.push({...item,reference:item.url,url:item.url+'3',date:now,text:'Reset cancelled.'})
contextBridge.exposeInMainWorld('lens',{
 language:async()=>args.get('lang'),
 dashboard:async()=>({rows:[],sessions:[],events:[],meters:[{id:'codex',at:now,rows:[{period:'weekly',value:50}]}]}),
 intelligence:async()=>args.has('empty')?[]:[feed,{...feed,id:feed.id+'/with_replies'},{...feed,id:'https://example.org/rss',items:[],failed:true}]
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
try{
 for(const [width,height] of [[940,650],[1250,820]])for(const lang of ['zh','en']){
  win.setContentSize(width,height)
  await win.loadFile('../out/renderer/index.html',{query:{lang,long:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel-detail p')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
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
  if(process.env.ARGUS_NEWS_CAPTURE)writeFileSync(join(process.env.ARGUS_NEWS_CAPTURE,lang+width+'.png'),(await win.webContents.capturePage()).toPNG())
  await click('.intel>.page-title button')
  await wait("!!document.querySelector('.intel-source')")
  assert.ok(await run("document.body.scrollWidth<=innerWidth"))
  await click('.intel>label input')
  await wait("document.querySelector('.intel-source input').disabled")
  await click('.intel>label input')
  await win.loadFile('../out/renderer/index.html',{query:{lang,cancel:'1'}})
  await click('nav button:last-child')
  await wait("document.querySelectorAll('.news-history button').length===2")
  assert.ok(await run("!document.querySelector('.news-schedule,.news-link,.bell b')"))
  await win.loadFile('../out/renderer/index.html',{query:{lang,empty:'1'}})
  await click('nav button:last-child')
  await wait("!!document.querySelector('.intel .empty')")
  console.log('Passed',lang,width)
 }
}finally{
 win.destroy()
 rmSync(directory,{recursive:true})
}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
