import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {translate} from '../src/shared/i18n.ts'
import {meter} from '../src/main/adapters.ts'

// Use a temporary bridge and an in-memory session, never the account services.
const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-quota-'))
const preload=join(directory,'mock.cjs')
const accounts=[
 {id:'openrouter',...meter('openrouter',{data:{limit:10,limit_remaining:0,limit_reset:'monthly',usage:120.5}})},
 {id:'moonshotai-cn',...meter('moonshotai-cn',{code:0,status:true,data:{available_balance:2.25,cash_balance:-1,voucher_balance:2.25}})},
 {id:'moonshotai',error:'checkKey'},
 {id:'vercel',...meter('vercel',{balance:'9.50',total_used:'214.20'})}
].map(account=>({...account,at:1800000000000}))
const uncapped=meter('openrouter',{data:{limit:null,limit_remaining:null,limit_reset:null,usage:0}})
writeFileSync(preload,`
 const {contextBridge}=require('electron')
 const go={id:'go',left:3,rows:[3,75,100].map(value=>({
   title:'Extended subscription usage window for multiple projects',value,reset:1893456000
 }))}
 const codex={id:'codex',left:20,rows:[{period:'hours',hours:5,value:20}]}
 const error={id:'deepseek',error:'checkKey',rows:[{currency:'USD',value:'12'}]}
 const extended=location.search.includes('accounts')
 const accounts=${JSON.stringify(accounts)}
 let meters=extended?[go,codex,...accounts]:[go,codex,error]
 contextBridge.exposeInMainWorld('lens',{
   language:async next=>next||'en',
   discover:async()=>({configuration:[],history:[],plugin:[],warnings:[]}),
   catalog:async()=>({at:0,providers:{},failed:false}),
   dashboard:async()=>({sessions:[],rows:[],meters,savedKeys:{go:true,...Object.fromEntries(accounts.map(m=>[m.id,true]))}}),
   sync:async()=>{
     if(extended)meters=meters.map(m=>m.id==='openrouter'?{...m,...${JSON.stringify(uncapped)}}:m)
     else meters=meters[0].error?[go,codex,error]:[{...error,id:'go'},{id:'codex'},error]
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

 const press=selector=>run(`document.querySelector('${selector}').click()`)
 const fits=async selector=>{
   const overflow=await run(`[...document.querySelectorAll('${selector}')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)`)
   assert.deepEqual(overflow,[])
 }
 for(const [width,height] of [[940,650],[1250,820]]){
   win.setContentSize(width,height)
   await win.loadFile('../out/renderer/index.html',{query:{accounts:String(width)}})
   await until(`innerWidth===${width} && innerHeight===${height} && document.querySelector('nav')`)
   await press('nav button:nth-child(2)')
   await until("document.querySelectorAll('.quota-summary').length===6")
   if(await run("!!document.querySelector('.quota-summary[aria-expanded=true]')"))await press('.expand-all')
   await press('.expand-all')
   await until("document.querySelectorAll('.money-detail').length===3")
   for(const lang of ['en','zh']){
     const t=key=>translate(lang,key)
     await press('header [lang='+lang+']')
     await until(`document.documentElement.lang.startsWith('${lang}')`)
     for(const view of ['.quota-group','.quota-card']){
       if(view==='.quota-card')await press('.quota-switch button:first-child')
       await until(`document.querySelectorAll('${view}').length===6`)
       const texts=await run(`[...document.querySelectorAll('${view}')].map(e=>e.textContent)`)
       for(const [index,fields] of [
         [2,['OpenRouter',t('keyLimit'),t('quotaEmpty'),t('monthly'),'120.5']],
         [3,['CNY',t('cash'),'-1',t('voucher'),'2.25']],
         [4,[t('checkKey')]],
         [5,['USD',t('teamBalance'),'9.5',t('spent'),'214.2']]
       ]){
         for(const field of fields)assert.ok(texts[index].includes(field),texts[index])
         assert.doesNotMatch(texts[index],/%|undefined|NaN/)
       }
       await fits('body,.quota-line,.quota-card,.card-period,.panel-heading')
     }
     await press('.quota-switch button:last-child')
     await press('.quota-actions .primary')
     await until("document.querySelector('dialog[open] .provider-row')")
     await fits('dialog,.provider-row,.connection-scroll')
     for(const [name,help] of [['OpenRouter','openRouterHelp'],['Kimi API (China)','kimiChinaHelp'],
       ['Kimi API (Global)','kimiGlobalHelp'],['Vercel AI Gateway','gatewayHelp']]){
       await run(`[...document.querySelectorAll('.provider-row')].find(e=>e.textContent.includes('${name}')).click()`)
       await until("document.querySelector('#monitor-key')")
       const details=await run("document.querySelector('.connection-detail').textContent")
       assert.ok(details.includes(t(help))&&details.includes(t('noModels')))
       await fits('dialog,.connection-detail,.form-actions')
       await press('dialog .connection-tools button')
     }
     await press('dialog .panel-heading>button')
     await until("!document.querySelector('dialog')")
   }
   await press('.statusbar button')
   await until(`document.querySelector('.quota-list').textContent.includes('${translate('zh','noKeyLimit')}')`)
   await press('.quota-switch button:first-child')
   await until("document.querySelectorAll('.quota-card').length===6")
   assert.ok((await run("document.querySelector('.quota-card:nth-child(3)').textContent")).includes(translate('zh','noKeyLimit')))
   await press('.quota-switch button:last-child')
 }
 console.log('Bilingual monitor views and account settings passed')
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
