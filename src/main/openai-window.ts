// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {BrowserWindow,dialog,Menu,session} from 'electron'
import {randomUUID} from 'node:crypto'
import {billingPages,type GrantResult} from '../shared/openai-billing.ts'
import {parseGrants} from './openai-grants.ts'

const target=billingPages[1].url
const origins=new Set(['https://platform.openai.com','https://auth.openai.com','https://auth0.openai.com',
  'https://accounts.google.com','https://appleid.apple.com','https://login.microsoftonline.com','https://login.live.com'])

export function allowedNavigation(value:string){
  try{
    const url=new URL(value)
    return !url.username&&!url.password&&origins.has(url.origin)&&url.protocol==='https:'
  }catch{return false}
}

// Runs in an isolated world, only on the visible credit grants page. During
// sign-in the host only checks the URL. Read cells once, after confirmation.
function visibleTable(path:string,read:boolean){
  if(location.origin+location.pathname!==path||document.hidden)return
  const visible=(node:HTMLElement)=>node.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
    !node.closest('[hidden],[aria-hidden=true]')&&node.getClientRects().length>0
  const tables=Array.from(document.querySelectorAll<HTMLElement>('table,[role=table],[role=grid]')).filter(visible)
  const cells=(row:HTMLElement)=>Array.from(row.querySelectorAll<HTMLElement>(
      'th,td,[role=columnheader],[role=cell],[role=gridcell]'
    )).filter(visible).map(cell=>cell.innerText.trim().replace(/\s+/g,' ').slice(0,81))
  const matches:HTMLElement[][]=[]
  for(const table of tables){
    const rows=Array.from(table.querySelectorAll<HTMLElement>('tr,[role=row]')).filter(visible)
    if(rows.length<2||rows.length>201)continue
    const header=cells(rows[0]).map(s=>s.toLowerCase())
    if(!['received','state','balance','expires'].every(name=>header.includes(name)))continue
    if(header.length!==4&&!(header.length===5&&header.includes('type')))continue
    matches.push(rows)
  }
  if(matches.length!==1)return
  return read?matches[0].map(cells):true
}

export function platformPreview(){
  let active:BrowserWindow|undefined
  return async function preview(parent:BrowserWindow):Promise<GrantResult>{
    if(active){active.focus();return 'cancelled'}
    const ses=session.fromPartition('openai-preview-'+randomUUID(),{cache:false})
    ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
    ses.setPermissionCheckHandler(()=>false)
    ses.on('will-download',event=>event.preventDefault())
    const win=new BrowserWindow({parent,modal:true,width:940,height:750,autoHideMenuBar:true,
      title:'OpenAI Platform',webPreferences:{session:ses,contextIsolation:true,sandbox:true,
        nodeIntegration:false,webviewTag:false,devTools:false,disableDialogs:true}})
    active=win
    const web=win.webContents
    web.setWindowOpenHandler(()=>({action:'deny'}))
    let result:GrantResult='cancelled'
    let checking=false,auto=true
    const finish=(value:GrantResult)=>{
      if(win.isDestroyed())return
      result=value
      win.destroy()
    }
    let recovering=false
    async function recover(message:string){
      if(recovering||win.isDestroyed())return
      recovering=true
      try{
        const {response}=await dialog.showMessageBox(win,{
          title:'OpenAI Platform',message,
          detail:'This private session is still open. If you finished signing in, open Credit grants to continue.',
          buttons:['Keep browsing','Open Credit grants','Close'],defaultId:0,cancelId:0
        })
        if(win.isDestroyed())return
        if(response===1)load()
        if(response===2)finish('cancelled')
      }catch{finish('failed')}
      finally{recovering=false}
    }
    web.on('will-navigate',event=>{
      if(!allowedNavigation(event.url)){event.preventDefault();void recover('ArgusLens blocked a destination outside the sign-in sites.')}
    })
    web.on('will-redirect',event=>{
      if(event.isMainFrame&&!allowedNavigation(event.url)){event.preventDefault();void recover('ArgusLens blocked a destination outside the sign-in sites.')}
    })
    web.on('page-title-updated',event=>event.preventDefault())
    web.on('did-navigate',(_event,url,status)=>{
      if(!allowedNavigation(url))return finish('failed')
      // A verification page can respond with HTTP 403 before sign-in completes.
      if(status>=400)result='pageError'
      win.setTitle(new URL(url).origin+' — ArgusLens private window')
    })
    web.on('render-process-gone',()=>finish('failed'))
    web.on('did-fail-load',(_event,code,_reason,_url,main)=>{
      if(main&&code!==-3)void recover('OpenAI Platform could not load the page ('+code+').')
    })
    function onGrants(){
      if(win.isDestroyed()||!web.getURL())return false
      const url=new URL(web.getURL())
      return url.origin+url.pathname===target
    }
    const table=(read:boolean)=>web.executeJavaScriptInIsolatedWorld(101,[{
      code:'('+visibleTable.toString()+')('+JSON.stringify(target)+','+read+')'
    }])
    async function check(manual=false){
      if(recovering||checking||!onGrants()||web.isLoadingMainFrame()||(!manual&&!auto))return
      checking=true
      try{
        if(!manual&&await table(false)!==true)return
        if(!onGrants())return
        auto=false
        const {response}=await dialog.showMessageBox(win,{
          title:'OpenAI API credits',message:'Preview grants for the organization shown here?',
          detail:'Check the organization first. ArgusLens will read the displayed rows once and close this window. To switch organizations, choose Keep browsing, then right-click the grants page to preview.',
          buttons:['Keep browsing','Preview grants'],defaultId:0,cancelId:0
        })
        if(response!==1||!onGrants())return
        const rows=await table(true)
        if(!onGrants())return
        const reading=parseGrants(rows,Date.now())
        if(reading)finish(reading)
        else await recover('The displayed credit rows could not be verified. Check the table and organization.')
      }catch{if(manual||!auto)await recover('The grants page changed during the preview. Please retry.')}
      finally{checking=false}
    }
    function load(){
      void win.loadURL(target).catch(error=>{if(error.code!=='ERR_ABORTED'&&error.errno!==-3)void recover('Credit grants could not load.')})
    }
    web.on('context-menu',(_event,params)=>{
      if(params.isEditable)return
      Menu.buildFromTemplate([
        {label:'Open Credit grants',click:load},
        {label:'Preview visible grants',enabled:onGrants(),click:()=>void check(true)}
      ]).popup({window:win})
    })
    const tick=setInterval(()=>void check(),1000)
    const timeout=setTimeout(()=>finish('timeout'),600000)
    const close=()=>finish('cancelled')
    parent.once('closed',close)
    const closed=new Promise<void>(resolve=>win.once('closed',()=>resolve()))
    load()
    await closed
    clearInterval(tick)
    clearTimeout(timeout)
    parent.removeListener('closed',close)
    active=undefined
    await ses.clearData()
    return result
  }
}
