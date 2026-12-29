// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {isDashScope,keyChange,monitors} from '../shared/connections.ts'
import type {SavedKeyResult} from '../shared/ipc.ts'
import type {userFiles} from './storage.ts'

type Clipboard=Pick<Electron.Clipboard,'writeText'|'readText'|'availableFormats'|'clear'>
const digest=(text:string)=>createHash('sha256').update(text).digest('hex')

// Keep a billing namespace and its key together in one encrypted file.
export function readCredential(id:string,value:string):{key:string,workspace?:string}{
 if(id!=='huggingface-org'&&!isDashScope(id))return {key:value}
 const {key,workspace}=JSON.parse(value)
 const change=keyChange({id,key,workspace})
 if(!change?.key)throw Error('Invalid workspace credentials')
 return {key:change.key,workspace}
}

export function savedKeyAccess(files:ReturnType<typeof userFiles>,
 storage:Pick<Electron.SafeStorage,'decryptString'>,clipboard:Clipboard){
 let pending:{hash:string,formats?:string,timer:ReturnType<typeof setTimeout>}|undefined
 const formats=()=>JSON.stringify(clipboard.availableFormats().sort())
 function clearCopy(){
   if(!pending)return
   const copy=pending
   pending=undefined
   clearTimeout(copy.timer)
   try{
     if((!copy.formats||formats()===copy.formats)&&digest(clipboard.readText())===copy.hash)clipboard.clear()
   }catch{
     // The clipboard may be locked by another application.
   }
 }
 function access(input:unknown):SavedKeyResult{
   if(!input||typeof input!=='object')return 'failed'
   const {id,action}=input as Record<string,unknown>
   const monitor=monitors.find(m=>m.auth==='key'&&m.id===id)
   if(!monitor||(action!=='reveal'&&action!=='copy'))return 'failed'
   try{
     const {key}=readCredential(monitor.id,storage.decryptString(readFileSync(files.path(monitor.id+'.key'))))
     if(!key)return 'failed'
     if(action==='reveal')return {key}
     clipboard.writeText(key)
     if(pending)clearTimeout(pending.timer)
     // Schedule cleanup even if the clipboard becomes unreadable after the write.
     pending={hash:digest(key),timer:setTimeout(clearCopy,30000)}
     pending.formats=formats()
     return clipboard.readText()===key?'copied':'failed'
   }catch{return 'failed'}
 }
 return {access,clearCopy}
}
