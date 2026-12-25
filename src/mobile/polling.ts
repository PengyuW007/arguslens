// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect} from 'react'

export function usePolling(owner:string|undefined,expires:number|undefined,retry:()=>void,setNow:(now:number)=>void){
 useEffect(()=>{
   if(!owner||expires===undefined)return
   const clock=setInterval(()=>setNow(Date.now()),5000)
   const timer=setInterval(retry,30000)
   const expiry=expires-Date.now()
   const timeout=expiry>0?setTimeout(retry,expiry):undefined
   const resume=()=>{if(document.visibilityState==='visible')retry()}
   document.addEventListener('visibilitychange',resume)
   window.addEventListener('online',retry)
   window.addEventListener('offline',retry)
   window.addEventListener('pageshow',retry)
   return ()=>{
     clearInterval(clock)
     clearInterval(timer)
     clearTimeout(timeout)
     document.removeEventListener('visibilitychange',resume)
     window.removeEventListener('online',retry)
     window.removeEventListener('offline',retry)
     window.removeEventListener('pageshow',retry)
   }
 },[owner,expires])
}
