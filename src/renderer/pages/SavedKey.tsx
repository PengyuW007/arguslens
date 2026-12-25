// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useEffect,useRef,useState} from 'react'
import type {Lens} from '../../shared/ipc'
import type {Message} from '../../shared/i18n'

export function SavedKey({api,id,t}:{
 api:Lens,id:string,t:(key:Message)=>string
}){
 const [value,reveal]=useState('')
 const [feedback,notify]=useState<Message>()
 const [waiting,setWaiting]=useState(false)
 const request=useRef(0)
 useEffect(()=>{
   function hide(){
     request.current++
     reveal('')
     setWaiting(false)
   }
   window.addEventListener('blur',hide)
   return ()=>{
     request.current++
     window.removeEventListener('blur',hide)
   }
 },[])
 useEffect(()=>{
   if(!value)return
   const timer=setTimeout(()=>reveal(''),30000)
   return ()=>clearTimeout(timer)
 },[value])
 useEffect(()=>{
   if(!feedback)return
   const timer=setTimeout(()=>notify(undefined),5000)
   return ()=>clearTimeout(timer)
 },[feedback])
 async function access(action:'copy'|'reveal'){
   notify(undefined)
   if(action==='reveal'&&value){reveal('');return}
   const current=++request.current
   setWaiting(true)
   try{
     const result=await api.savedKey({id,action})
     if(current!==request.current)return
     if(action==='copy'&&result==='copied')notify('keyCopied')
     else if(action==='reveal'&&typeof result==='object'&&result?.key)reveal(result.key)
     else notify('keyAccessFailed')
   }catch{
     if(current===request.current)notify('keyAccessFailed')
   }finally{
     if(current===request.current)setWaiting(false)
   }
 }
 const label=t(value?'hideSavedKey':'showSavedKey')
 return <div className="saved-key-block">
   <div className="saved-key-heading">
     <small id="saved-key-label">{t('apiKey')} · {t('storedLocally')}</small>
     <small role="status" className={feedback==='keyAccessFailed'?'quotaEmpty':'connected'}>{feedback&&(feedback==='keyCopied'?'✓ ':'')+t(feedback)}</small>
   </div>
   <div className="saved-key" role="group" aria-labelledby="saved-key-label">
     <code onCopy={event=>{
       event.preventDefault()
       if(value&&!waiting)access('copy')
     }}>{value||'••••••••••••••••'}</code>
     <button type="button" disabled={waiting} aria-label={label} title={label} onClick={()=>access('reveal')}>
       <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
         <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
         {value&&<path d="M3 3L21 21" strokeWidth="2.5"/>}
       </svg>
     </button>
     <button type="button" disabled={waiting} aria-label={t('copy')+' '+t('apiKey')} onClick={()=>access('copy')}>{t('copy')}</button>
   </div>
 </div>
}
