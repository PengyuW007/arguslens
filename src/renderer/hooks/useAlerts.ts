// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect} from 'react'
import {assess,preferences,type Alert} from '../alerts'
import {usePreference} from './useQuotaPreferences'

function dismissals(raw:string|null){
  return Object.fromEntries(Object.entries(JSON.parse(raw||'{}')??{}).filter(([,value])=>Number.isSafeInteger(value))) as Record<string,number>
}

export function useAlerts(meters?:any[]){
  const [options,configure]=usePreference('alertOptions',preferences,JSON.stringify)
  const [dismissed,save]=usePreference('dismissedAlerts',dismissals,JSON.stringify)
  const {alerts,muted}=assess(meters??[],options,dismissed,Date.now())
  useEffect(()=>{
    if(meters&&Object.keys(muted).length!==Object.keys(dismissed).length)save(muted)
  },[meters,options,dismissed])
  function dismiss(alert:Alert){
    save({...muted,[alert.key]:alert.kind!=='balance'&&alert.reset?alert.reset:Number.MAX_SAFE_INTEGER})
  }
  return {options,configure,alerts,dismiss,restore:()=>save({}),hasMuted:Object.keys(muted).length>0}
}
