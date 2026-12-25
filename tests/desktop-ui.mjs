import {app,BrowserWindow} from 'electron'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const dir=mkdtempSync(join(app.getPath('temp'),'desktop-ui-'))
const preload=join(dir,'mock.cjs')
writeFileSync(preload,`
 const payload={day:Math.floor(Date.now()/86400000),usage:[{hour:0,provider:'openai',calls:2,tokens:300,usd:1}],
 meters:[{id:'go',at:Date.now()-600000,rows:[{period:'weekly',value:25,reset:Date.now()+60000}]}]}
 const devices=['Mac','Windows'].map((platform,i)=>({platform,device:i?'2ed43a':'91c7fa',payload}))
 let cancel,firstBrowser=true,firstLogin=true
 let state={syncMode:'mac',configured:true,enabled:false,devices:[],device:'91c7fa'}
 require('electron').contextBridge.exposeInMainWorld('lens',{
 language:async()=>'en',dashboard:async()=>({rows:[],sessions:[],events:[],meters:[]}),intelligence:async()=>[],
 desktop:async({action})=>{
   if(action==='github'&&firstBrowser){
     firstBrowser=false
     return new Promise(resolve=>{cancel=()=>resolve({...state,message:'Sign-in canceled.'})})
   }
   if(action==='cancel'){cancel();return {...state,message:'Sign-in canceled.'}}
   if(action==='login'&&firstLogin){firstLogin=false;return {...state,message:'Check your password.'}}
   if(action==='signup')return {...state,confirmationSent:true,message:'Check your email for a confirmation link, then sign in.'}
   if(['login','github','google'].includes(action))Object.assign(state,{email:'abc'.repeat(65)+'@example.org',message:''})
   if(action==='google')state.syncMode='read-only'
   if(action==='start')state.enabled=true
   if(action==='refresh')Object.assign(state,{devices,message:'Offline. Retry later.',last:Date.now()})
   if(action==='stop')Object.assign(state,{enabled:false,devices:[],message:''})
   if(action==='logout')state.email=''
   return state
 }})
`)
app.disableHardwareAcceleration()
app.whenReady().then(async()=>{
const win=new BrowserWindow({show:false,frame:false,webPreferences:{preload,partition:'desktop-test',offscreen:true,backgroundThrottling:false}})
const run=code=>win.webContents.executeJavaScript(code)
try{
 for(const [width,height] of [[940,650],[1250,820]]){
   win.setContentSize(width,height)
   await win.loadFile(join(process.cwd(),'out/renderer/index.html'))
   await delay(300)
   await run("document.querySelector('.brand-account').click()")
   await delay(120)
   async function click(label,expected){
     await run(`[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='${label}').click()`)
     await delay(100)
     assert.ok(await run("Array.from(document.querySelectorAll('.access-body,.access-step')).every(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1)"),label)
     const content=await run("document.querySelector('dialog').innerText")
     assert.ok(content.includes(expected),content)
     assert.ok(await run("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth && document.querySelector('dialog').getBoundingClientRect().bottom<=innerHeight"))
   }
   async function credentials(){
     await run(`[...document.querySelectorAll('.access input')].forEach(i=>{
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,i.type==='email'?'demo@example.org':'synthetic-test')
       i.dispatchEvent(new Event('input',{bubbles:true}))
     })`)
     await delay(60)
   }
   assert.equal(await run("document.querySelectorAll('.access input').length"),0)
   await click('Continue with GitHub','Waiting for GitHub')
   await click('Cancel','Sign-in canceled.')
   await click('Create account','Create your account')
   await click('Continue with email','Back to sign in')
   await credentials()
   await click('Show','Hide')
   await click('Back to sign in','Sign in with email')
   assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
   await click('Create account','eight characters')
   await credentials()
   await click('Create account','confirmation link')
   assert.equal(await run("document.querySelectorAll('.access input').length"),0)
   await click('Back to sign in','Sign in with email')
   assert.equal(await run("document.querySelector('.access input[type=email]').value"),'demo@example.org')
   await credentials()
   await click('Sign in','Check your password.')
   assert.equal(await run("document.querySelector('.access input[type=password]').value"),'')
   await credentials()
   await click('Sign in','You’re signed in')
   await click('Manage account','Enable sync')
   assert.ok(await run("document.querySelector('.desktop').innerText.includes('This Mac signs each upload automatically. The first sync links its key to this account.')"))
   await click('Enable sync','No readings')
   await click('Refresh','Stale')
   assert.equal(await run("document.querySelectorAll('.desk-meter').length"),2)
   assert.equal(await run("document.querySelector('.desktop tfoot td:nth-child(2)').textContent"),'2')
   await run("document.querySelectorAll('.desk-meter summary').forEach(el=>el.click())")
   await delay(60)
   const bounds=await run(`(()=>{
     const foot=document.querySelector('.desktop footer'),body=document.querySelector('.desk-scroll')
     const top=foot.getBoundingClientRect().top
     body.scrollTop=body.scrollHeight
     return [top===foot.getBoundingClientRect().top,body.getBoundingClientRect().bottom<=top+1,
       foot.getBoundingClientRect().bottom<=innerHeight,foot.innerText.includes('Offline')]
   })()`)
   assert.deepEqual(bounds,[true,true,true,true])
   await click('Windows','Stale')
   assert.equal(await run("document.querySelectorAll('.desk-meter').length"),1)
   await click('Stop sync','Confirm stop')
   await click('Cancel','Retry')
   await click('Stop sync','Confirm stop')
   await click('Confirm stop','Local only')
   for(const method of ['GitHub','Google']){
     await click('Sign out','Confirm sign out')
     await click('Confirm sign out','Continue with '+method)
     await click('Continue with '+method,'Local only')
     await click('Manage account',method==='Google'?'View synced data':'Enable sync')
   }
   await click('View synced data','Read only · Refreshes every minute')
   console.log('Desktop layout passed',width,height)
 }
}finally{win.destroy();rmSync(dir,{recursive:true,force:true})}
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
