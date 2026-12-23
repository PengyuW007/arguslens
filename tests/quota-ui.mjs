import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

// Use a temporary bridge and an in-memory session, never the account services.
const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-quota-'))
const preload=join(directory,'mock.cjs')
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const go={left:3,rows:[3,75,100].map(value=>({
   title:'Extended subscription usage window for multiple projects',value,reset:1893456000
 }))}
 const codex={left:20,rows:[{period:'hours',hours:5,value:20}]}
 const error={error:'noKey',rows:[{currency:'USD',value:'12'}]}
 let meters=[go,codex,error]
 contextBridge.exposeInMainWorld('lens',{
   language:async next=>next||'en',
   dashboard:async()=>({sessions:[],rows:[],meters}),
   sync:async()=>{
     meters=meters[0].error?[go,codex,error]:[error,{},error]
     return 'synced'
   }
 })
`)

async function test(win){
 const run=source=>win.webContents.executeJavaScript(source)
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
 async function checkRows(...expanded){
   await until("document.querySelectorAll('.quota-summary').length===3")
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
 const go='OpenCode Go',codex='Codex'
 await openList()
 await checkRows(go,codex)
 assert.ok(await run("document.querySelector('.quota-summary:disabled circle')"))
 assert.ok(await run(`[...document.querySelectorAll('.quota-summary:enabled')].every(button=>
   button.querySelector('svg path')&&document.getElementById(button.getAttribute('aria-controls')).querySelector('.quota-detail'))`))
 await click('.quota-summary .quota-state')
 await checkRows(codex)
 for(const [keyCode,expected] of [['Enter',[go,codex]],['Space',[codex]]]){
   win.webContents.sendInputEvent({type:'keyDown',keyCode})
   win.webContents.sendInputEvent({type:'char',keyCode:keyCode==='Enter'?'\r':' '})
   win.webContents.sendInputEvent({type:'keyUp',keyCode})
   await checkRows(...expected)
 }
 await click('.languages [lang=zh]')
 await until("document.documentElement.lang==='zh-CN'")
 await click('.quota-switch button:first-child')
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
 await click('.quota-switch button:last-child')
 await checkRows(codex)
 await openList()
 await checkRows(codex)
 await click('.statusbar button')
 await until("document.querySelector('.expand-all:disabled')")
 await checkRows()
 await click('.statusbar button')
 await until("document.querySelector('.expand-all:enabled')")
 await checkRows(codex)
 await click('.expand-all')
 await checkRows()
 await click('.expand-all')
 await checkRows(go,codex)
 console.log('Quota row interactions passed')
}

app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1250,height:820,webPreferences:{preload,partition:'quota-test',backgroundThrottling:false}})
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
