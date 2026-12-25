// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useState} from 'react'
import {quotaView} from '../quota-view'

// Keep the in-memory choice if local storage is unavailable.
export function usePreference<T>(key:string,decode:(raw:string|null)=>T,encode:(value:T)=>string){
 const [value,setValue]=useState<T>(()=>{
   try{return decode(localStorage.getItem(key))}catch{return decode(null)}
 })
 function save(next:T){
   setValue(next)
   try{localStorage.setItem(key,encode(next))}catch{/* Session only. */}
 }
 return [value,save] as const
}

export function useQuotaPreferences(){
 const [layout,switchLayout]=usePreference('quotaView',quotaView,value=>value)
 const [preferences,setPreferences]=usePreference<Record<string,boolean>>(
   'quotaExpansion',raw=>JSON.parse(raw||'{}')||{},JSON.stringify
 )
 function expand(names:string[],open:boolean){
   const next={...preferences}
   for(const name of names)next[name]=open
   setPreferences(next)
 }
 return {layout,switchLayout,preferences,expand}
}
