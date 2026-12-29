// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {platformPreview} from './openai-window.ts'
import {isBillingPage} from '../shared/openai-billing.ts'
import {desktopOnly,codexSetupUrl} from '../shared/connections.ts'
import {desktopKeys} from './desktop-auth.ts'
import {rollups,bulletins,failedReadings} from './monitor.ts'
import {desktop,desktopConfig} from './desktop.ts'
import {project} from '../shared/desktop.ts'
import {createHmac,randomUUID} from 'node:crypto'
import {authorizeRouter,loginClient} from './account-login.ts'
import {consoleAccount} from './bailian-window.ts'
import {cursorAccount} from './cursor.ts'
import {createCatalog} from './catalog.ts'
import {discover} from './discovery.ts'
import {app,BrowserWindow,clipboard,ipcMain,dialog,Menu,safeStorage,shell} from 'electron'
import {savedKeyAccess} from './saved-key.ts'
import {createIntelligence} from './intelligence.ts'
import * as fs from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import type {Channel} from '../shared/ipc'
import {localHistory} from './local-history.ts'
import {snapshot,todayWindow} from './data.ts'
import {usageTrend,syncUsage,usageAnalysis} from './usage.ts'
import {historyWindow,validZone} from '../shared/calendar.ts'
import {intervals,ranges} from '../shared/usage.ts'
import {languageOf,translate,type Language,type Message} from '../shared/i18n.ts'
import {read,userFiles} from './storage.ts'
import {codex,createQuotas,startQuotaPolling} from './quotas.ts'
import {launcher} from './client-usage.ts'
import {createRouting} from './routing.ts'

const home=homedir(),env=process.env
const database=join(env.XDG_DATA_HOME||join(home,'.local/share'),'opencode/opencode.db')
const history=localHistory(env.CODEX_HOME||join(home,'.codex'),env.DSH_HOME||join(home,'.dsh'),
 env.QWEN_RUNTIME_DIR||env.QWEN_HOME||join(home,'.qwen'),
 env.MINIMAX_DATA_DIR?.trim()||env.MAVIS_DATA_DIR?.trim()||join(home,'.minimax'))
const files=userFiles(app.getPath('userData'))
const {path,put,get}=files
const cursor=cursorAccount(files)
const sessions={
 'trae-cn':consoleAccount('trae-cn'),doubao:consoleAccount('doubao'),bailian:consoleAccount('bailian'),workbuddy:consoleAccount('workbuddy'),
 stepfun:consoleAccount('stepfun'),qoder:consoleAccount('qoder'),'qoder-cn':consoleAccount('qoder-cn')
}
let language=languageOf(get('language.json')?.language)
const {monitoring,blocked,sync,syncRouting,save,status,refresh}=createQuotas(files,safeStorage,fetch,{
 codex,sessions,cursor:cursor.read,harnessRoot:env.DSH_HOME||join(home,'.dsh'),
 harnessClient:()=>({version:app.getVersion(),language}),clients:{home,env,appData:app.getPath('appData')}
})
const configDir=join(env.XDG_CONFIG_HOME||join(home,'.config'),'opencode')
const routing=createRouting(files,database,configDir,join(__dirname,'opencode'),{
 exe:process.execPath,args:app.isPackaged?[]:[app.getAppPath()]
},()=>!!launcher('opencode',{home,env,appData:app.getPath('appData')}))

const t=(key:Message)=>translate(language,key)
function updateMenu(){
 const item=(role:Message & NonNullable<Electron.MenuItemConstructorOptions['role']>)=>({role,label:t(role)})
 const mac=process.platform==='darwin'
 Menu.setApplicationMenu(Menu.buildFromTemplate([
   ...(mac?[{role:'appMenu' as const}]:[{label:t('file'),submenu:[item('quit')]}]),
   {label:t('edit'),submenu:[item('undo'),item('redo'),{type:'separator'},item('cut'),item('copy'),item('paste'),item('selectAll')]},
   {label:t('view'),submenu:[item('reload'),item('forceReload'),item('toggleDevTools'),{type:'separator'},item('resetZoom'),item('zoomIn'),item('zoomOut'),item('togglefullscreen')]},
   {label:t('window'),submenu:[item('minimize'),item('close')]}
 ]))
}
function setLanguage(value?:Language){
 if((value==='en'||value==='zh')&&value!==language){
   put('language.json',{language:value})
   language=value
   updateMenu()
 }
 return language
}
function enable(free:boolean){
 if(dialog.showMessageBoxSync({type:'warning',title:'ArgusLens',message:t('warning'),detail:free?t('freeWarning'):'',buttons:[t('cancel'),t('confirm')],defaultId:0,cancelId:0})!==1)return 'cancelled'
 return routing.enable(free===true)
}
async function dashboard(view:unknown,catalog:ReturnType<typeof createCatalog>){
 let period:ReturnType<typeof historyWindow>
 let zone:string|undefined
 if(view && typeof view==='object'){
   if(!('zone' in view) || !validZone(view.zone) || !('interval' in view))return 'failed'
   zone=view.zone
   if('from' in view||'to' in view){
     if(!('from' in view&&'to' in view))return 'failed'
     period=historyWindow(view.from,view.to,zone)
     if(!period||(view.interval!=='tasks'&&view.interval!==period.days))return 'failed'
   }
   view=view.interval
 }
 const tasks=view==='tasks'?period:zone&&view==='today'?todayWindow(zone):undefined
 const days=period?(!tasks&&period.days):zone&&ranges.find(value=>value===view)
 const interval=intervals.find(value=>value===view)
 if(!tasks && !days && !interval && (zone || typeof view!=='boolean'))return 'failed'
 const local=await history()
 if(days)return {...usageAnalysis(database,days,catalog.read().providers,period?.through??Date.now(),local.sessions,zone),historyErrors:local.errors}
 if(interval)return {...usageTrend(database,interval,catalog.read().providers,Date.now(),local.sessions,zone),historyErrors:local.errors}
 const data=snapshot(database,tasks??(view===true),local.sessions,catalog.read().providers)
 let events=[]
 try{events=read(path('decisions.jsonl')).trim().split('\n').slice(-200).map(x=>JSON.parse(x))}catch{}
 return {...data,historyErrors:local.errors,events,catalog:catalog.status(),...status(),installed:fs.existsSync(path('installed.txt')),free:get('routing.json').allowFree}
}
app.whenReady().then(async()=>{
 if(process.argv.includes('--refresh-quotas')){try{await syncRouting()}finally{app.quit()}return}
 if(!app.requestSingleInstanceLock()){app.quit();return}
 updateMenu()
 const w=new BrowserWindow({width:1250,height:820,minWidth:940,minHeight:650,show:false,autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}})
 w.once('ready-to-show',()=>w.show())
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',e=>e.preventDefault())
 app.on('second-instance',()=>{w.restore();w.show();w.focus()})
 const catalog=createCatalog(files)
 void catalog.refresh()
 setInterval(()=>void catalog.refresh(),60*60*1000)
 const {url,key}=desktopConfig(env)
 let keysForSync:ReturnType<typeof desktopKeys>={}
 try{
   keysForSync=desktopKeys(home,app.getPath('userData'),app.isPackaged?process.resourcesPath:__dirname,url,safeStorage)
 }catch{
   // Locked, missing or damaged keys never authorize a replacement.
 }
 const news=createIntelligence()
 let revision=0
 const cloud=desktop({
   t,
   revision:()=>revision,
   open:target=>shell.openExternal(target),
   url,key,...keysForSync,platform:process.platform==='win32'?'Windows':'Mac',request:fetch,
   installationDevice(owner){
     const name='desktop-'+owner+'.json'
     const id=get(name).id??randomUUID()
     put(name,{id})
     return id
   },
   read(){
     const saved=get('desktop.json')
     if(saved.url===url)return JSON.parse(safeStorage.decryptString(Buffer.from(saved.data,'base64')))
   },
   write(session){
     if(!session)return fs.rmSync(path('desktop.json'),{force:true})
     if(!safeStorage.isEncryptionAvailable())throw Error()
     put('desktop.json',{url,data:safeStorage.encryptString(JSON.stringify(session)).toString('base64')})
   },
   async collect(owner){
     // Use the current preference-filtered read, including the first poll on startup.
     const sources=await news.snapshot()
     const local=await history()
     const now=Date.now()
     const costs=local.errors.length?undefined:syncUsage(database,catalog.read().providers,now,local.sessions)
     const {meters:all,savedKeys}=status()
     const meters=all.filter(m=>!desktopOnly(m.id)&&!m.sharedGrok)
     const payload=project(meters.map(m=>{
       if(!savedKeys[m.id])return m
       let secret
       try{secret=safeStorage.decryptString(fs.readFileSync(path(m.id+'.key')))}
       catch{return {...m,error:true}}
       const account=createHmac('sha256',secret).update(owner+':'+m.id).digest('hex')
       const rows=m.id==='openrouter'&&m.account&&m.rows?
         [...m.rows,{currency:'USD',value:m.account.balance,credit:true}]:m.rows
       return {...m,account,rows}
     }),[],Math.floor(now/86400000),costs)
     const historyPayload=!costs?{tasks:null}:rollups(database,local.sessions,catalog.read().providers,now,owner)
     const failed=failedReadings(meters,payload.meters)
     return {...payload,...historyPayload,failed,...bulletins(sources,payload.meters,now)}
   }
 })
 w.once('closed',()=>void cloud.run({action:'cancel'}))
 const keys=savedKeyAccess(files,safeStorage,clipboard)
 app.once('will-quit',keys.clearCopy)
 let login:AbortController|undefined
 w.once('closed',()=>login?.abort())
 const preview=platformPreview()
 const handlers:Record<Channel,(arg:any)=>unknown>={
   monitoring:async input=>{
     if(!w.isFocused()||login)return 'failed'
     const id=typeof input?.uid==='string'&&input.uid.startsWith('monitor:')?input.uid.slice(8):''
     const account=Object.hasOwn(sessions,id)?sessions[id as keyof typeof sessions]:undefined
     if(account&&input.state==='connect'){
       if(blocked(id))return 'failed'
       const outcome=await account.connect(w)
       if(outcome!=='connected')return outcome
     }
     const result=monitoring(input)
     if(account&&(result!=='monitorUpdated'&&input.state==='connect'||
       result==='monitorUpdated'&&input.state!=='connect'))await account.disconnect()
     if(result==='monitorUpdated'){
       revision++
       news.invalidate()
       const outcome=input.state==='connect'?await refresh(id):undefined
       void cloud.republish()
       if(outcome&&outcome!=='synced')return outcome
     }
     return result
   },
   previewGrants:()=>w.isFocused()?preview(w):'failed',
   desktop:input=>cloud.run(input),
   savedKey:input=>w.isFocused()?keys.access(input):'failed',
   intelligence:async disabled=>{
     const started=revision
     const result=await news.read(status(),disabled)
     if(started!==revision)return []
     return result
   },
   openBulletin:async value=>{
     const url=isBillingPage(value)||value==='https://cursor.com/dashboard?tab=usage'||value===codexSetupUrl
       ?value:news.link(value)
     if(!url)return false
     await shell.openExternal(url)
     return true
   },
   language:setLanguage,dashboard:all=>dashboard(all,catalog),
   routingCheck:routing.check,
   discover:async()=>discover(database,configDir,get('listed-models.json'),await history()),
   catalog:async force=>{
     if(force===true)await catalog.refresh(true)
     return {...catalog.read(),failed:catalog.status().failed}
   },
   cancelLogin:()=>{login?.abort();return 'cancelled'},
   accountLogin:async id=>{
     if(!w.isFocused()||login||!['openrouter','codex','claude-code'].includes(id)||blocked(id))return 'failed'
     const controller=login=new AbortController()
     const timeout=setTimeout(()=>controller.abort('timeout'),180000)
     try{
       if(id==='openrouter'){
         if(!safeStorage.isEncryptionAvailable())return 'encryptionError'
         if(status().savedKeys.openrouter)return 'failed'
         const key=await authorizeRouter(url=>shell.openExternal(url),controller.signal)
         controller.signal.throwIfAborted()
         if(status().savedKeys.openrouter)return 'failed'
         return await save({id,key})
       }
       await loginClient(id,{home,env,appData:app.getPath('appData')},controller.signal)
       return await refresh(id)
     }catch{
       return controller.signal.aborted&&controller.signal.reason!=='timeout'?'cancelled':'loginFailed'
     }finally{
       clearTimeout(timeout)
       login=undefined
     }
   },
   cursorConnect:()=>blocked('cursor')?'failed':cursor.connect(w,()=>refresh('cursor')),
   cursorDisconnect:async()=>{
     await cursor.disconnect()
     await refresh('cursor')
     return 'cursorDisconnected'
   },
   sync:refresh,enable,restore:routing.restore,save
 }
 for(const [k,f] of Object.entries(handlers))ipcMain.handle(k,async(e,a)=>{if(e.senderFrame!==w.webContents.mainFrame)return;try{return await f(a)}catch{return 'failed'}})
 await w.loadFile(join(__dirname,'renderer','index.html'))
 const stopPolling=startQuotaPolling(sync,()=>void cloud.tick())
 w.once('closed',stopPolling)
})
app.on('window-all-closed',()=>app.quit())
