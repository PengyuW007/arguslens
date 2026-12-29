// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Built in memory by the loopback test. Never part of the mobile entry point.
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Monitor,SyncStatus} from '../src/mobile/Monitor'
import {useReader,type ReaderSession} from '../src/mobile/reader'
import '../src/mobile/shell.css'

declare global {
 interface Window {
   refreshes:number
   inject:(session:ReaderSession|null)=>void
 }
}

function Harness(){
 const [session,setSession]=useState<ReaderSession|null>(null)
 const [page,setPage]=useState('quota')
 const reader=useReader({session,refresh:async()=>{window.refreshes++}})
 window.inject=setSession
 return <div className="al-shell">
   <header>ArgusLens{session&&<SyncStatus reader={reader}/>}</header>
   {!session?<p>Signed out</p>:<Monitor page={page} reader={reader}/>}
   <nav>{['Usage','Intelligence','Quotas'].map(label=>
     <a key={label} href={'#'+label} onClick={()=>setPage(label==='Quotas'?'quota':label.toLowerCase())}>{label}</a>)}</nav>
 </div>
}
window.refreshes=0
document.addEventListener('DOMContentLoaded', () => createRoot(document.getElementById('root')!).render(<Harness/>))
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
