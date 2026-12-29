// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {BrowserWindow,session} from 'electron'
import {randomUUID} from 'node:crypto'
import {allowedPage,dashboardReady,sessionReading,pages} from './console-readings.ts'
import type {SessionClient} from '../shared/connections.ts'
import {AccountError} from './adapters.ts'

export function consoleAccount(id:SessionClient){
  const dashboard=pages[id]
  async function query(ses:Electron.Session,current:()=>boolean){
    return sessionReading(id,ses.fetch.bind(ses),current,async(url,name)=>{
      const cookies=await ses.cookies.get({url,name})
      if(cookies.length>1)throw new AccountError('invalidKey')
      return cookies[0]?.value
    })
  }
  let active:Electron.Session|undefined
  let login:BrowserWindow|undefined
  let initial:(Awaited<ReturnType<typeof query>>&{at:number})|undefined
  async function disconnect(){
    login?.destroy()
    const previous=active
    active=initial=undefined
    await previous?.clearStorageData()
  }
  async function read(current:()=>boolean){
    const ses=active
    if(!ses||!current())return
    if(initial){
      const result=initial
      initial=undefined
      const age=Date.now()-result.at
      if(age>=0&&age<60000&&result.rows.every(row=>!row.reset||row.reset>Date.now()))return result
    }
    try{return await query(ses,()=>current()&&active===ses)}
    catch(error){
      return {left:null,error:error instanceof AccountError&&error.code==='invalidKey'?'clientSignedOut':'clientUnavailable'}
    }
  }
  async function connect(parent:BrowserWindow){
    if(login||active)return 'failed'
    const ses=session.fromPartition(id+'-'+randomUUID(),{cache:false})
    ses.setPermissionCheckHandler(()=>false)
    ses.setPermissionRequestHandler((_wc,_permission,respond)=>respond(false))
    ses.on('will-download',event=>event.preventDefault())
    const win=new BrowserWindow({parent,modal:true,width:960,height:760,autoHideMenuBar:true,
      webPreferences:{session:ses,sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,webviewTag:false}})
    login=win
    const web=win.webContents
    web.setWindowOpenHandler(()=>({action:'deny'}))
    web.on('will-navigate',event=>{if(!allowedPage(id,event.url))event.preventDefault()})
    web.on('will-redirect',event=>{if(event.isMainFrame&&!allowedPage(id,event.url))event.preventDefault()})
    web.on('page-title-updated',event=>event.preventDefault())
    let navigation=0
    web.on('did-start-navigation',event=>{if(event.isMainFrame)navigation++})
    web.on('did-navigate',(_event,url)=>win.setTitle(new URL(url).origin+' - Private sign-in'))
    let checking=false,failed=false
    const ready=()=>!win.isDestroyed()&&!web.isLoadingMainFrame()&&dashboardReady(id,web.getURL())
    async function check(){
      if(checking||!ready())return
      checking=true
      const generation=navigation
      const current=()=>navigation===generation&&ready()
      try{
        const result=await query(ses,current)
        if(!current())return
        initial={...result,at:Date.now()}
        active=ses
        win.destroy()
      }catch(error){
        if(current()&&!(error instanceof AccountError&&error.code==='invalidKey')){
          failed=true
          // A signed-out dashboard may return HTML or a redirect while login is still in progress.
          if(error instanceof AccountError&&error.code==='tooManyChecks')win.destroy()
        }
      }finally{checking=false}
    }
    const closed=new Promise<void>(resolve=>win.once('closed',()=>resolve()))
    const timer=setInterval(check,5000)
    const timeout=setTimeout(()=>win.destroy(),300000)
    void win.loadURL(dashboard).catch(()=>{if(!win.isDestroyed()&&!web.getURL())win.destroy()})
    await closed
    clearInterval(timer)
    clearTimeout(timeout)
    login=undefined
    if(active===ses)return 'connected'
    await ses.clearStorageData()
    return failed?'invalidReading':'cancelled'
  }
  return {read,connect,disconnect}
}
