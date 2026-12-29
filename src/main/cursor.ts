// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {BrowserWindow,net,session} from 'electron'
import {cursorReading,type CursorPath} from './cursor-reading.ts'
import type {userFiles} from './storage.ts'

const origin='https://cursor.com'
const dashboard=origin+'/dashboard?tab=usage'
const partition='persist:arguslens-cursor'
const store=()=>session.fromPartition(partition)

function query(path:CursorPath){
  const post=path==='/api/dashboard/get-sand-usage-status'
  return new Promise<any>((resolve,reject)=>{
    const request=net.request({url:origin+path,method:post?'POST':'GET',session:store(),useSessionCookies:true,redirect:'manual'})
    const timer=setTimeout(()=>{reject();request.abort()},10000)
    request.on('close',()=>clearTimeout(timer))
    request.on('error',()=>reject())
    request.on('redirect',()=>{reject('expired');request.abort()})
    request.on('response',res=>{
      if(res.statusCode!==200){
        reject([401,403].includes(res.statusCode)?'expired':'unavailable')
        request.abort()
        return
      }
      let size=0
      const chunks:Buffer[]=[]
      res.on('error',()=>reject())
      res.on('data',chunk=>{
        size+=chunk.length
        if(size>1024*1024){reject();request.abort();return}
        chunks.push(chunk)
      })
      res.on('end',()=>{
        try{resolve(JSON.parse(Buffer.concat(chunks).toString()))}catch{reject()}
      })
    })
    request.setHeader('Cache-Control','no-cache')
    if(post){
      request.setHeader('Content-Type','application/json')
      request.setHeader('Origin',origin)
      request.write('{}')
    }
    request.end()
  })
}

export function cursorAccount(files:ReturnType<typeof userFiles>){
  let login:BrowserWindow|undefined
  let generation=0
  const enabled=()=>files.get('cursor-sync.json').enabled===true
  async function read(current=()=>true){
    if(!enabled())return
    const version=generation
    const result=await cursorReading(path=>current()&&version===generation?query(path):Promise.reject('expired'))
    if(version!==generation)return
    return {...result,cursorEnabled:true}
  }
  async function connect(parent:BrowserWindow,refresh:()=>Promise<unknown>){
    if(login){login.focus();return 'cursorOpening'}
    const ses=store()
    ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
    ses.setPermissionCheckHandler(()=>false)
    const denyDownload=(event:Electron.Event)=>event.preventDefault()
    ses.on('will-download',denyDownload)
    const win=new BrowserWindow({parent,width:900,height:780,autoHideMenuBar:true,
      webPreferences:{session:ses,contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:false}})
    login=win
    const web=win.webContents
    web.setWindowOpenHandler(()=>({action:'deny'}))
    const guard=(event:Electron.Event,url:string)=>{
      const u=new URL(url)
      if(u.protocol!=='https:'||u.username||u.password||u.port||!['cursor.com','www.cursor.com','api.workos.com','authenticate.cursor.sh','accounts.spacexsi.com','authenticator.cursor.sh','authenticator.cursor.com','auth.cursor.com','github.com','accounts.google.com','appleid.apple.com','login.microsoftonline.com'].includes(u.hostname))event.preventDefault()
    }
    web.on('will-navigate',guard)
    web.on('will-redirect',guard)
    let checking=false,authorized=false
    const finish=async()=>{
      if(checking||win.isDestroyed())return
      const u=new URL(web.getURL()||'about:blank')
      if(u.origin!==origin||u.pathname.startsWith('/api/auth/'))return
      checking=true
      try{
        const profile=await query('/api/auth/me')
        if(win.isDestroyed()||!profile?.email)return
        await ses.cookies.flushStore()
        if(win.isDestroyed())return
        generation++
        files.put('cursor-sync.json',{enabled:true})
        authorized=true
        win.destroy()
      }catch{}finally{checking=false}
    }
    const timer=setInterval(finish,4000)
    web.on('did-finish-load',finish)
    const closed=new Promise<void>(resolve=>win.once('closed',()=>{
      clearInterval(timer)
      ses.removeListener('will-download',denyDownload)
      login=undefined
      resolve()
    }))
    void win.loadURL(dashboard).catch(()=>{})
    await closed
    if(!authorized)return 'cancelled'
    return refresh()
  }
  async function disconnect(){
    generation++
    login?.destroy()
    files.put('cursor-sync.json',{enabled:false})
    await store().clearStorageData()
    await store().clearCache()
  }
  return {connect,disconnect,read}
}
