// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createContext, useEffect, useState} from 'react'
import type {Session} from '../auth-client'
import {providers, send, setupIssue, type SetupIssue, type Provider} from './client'

export const DirectAvailable = createContext(false)
export const ids = Object.keys(providers) as Provider[]

export async function discover(session:Session, signal:AbortSignal) {
  const result = await send(session,signal,{action:'available'})
  if (!Array.isArray(result.providers)) throw 502
  return ids.filter(id=>result.providers.includes(id))
}

// Discovery controls new authorizations only. The server rechecks each ticket.
export function useDirectAvailability(session:Session, offline:boolean) {
  const [enabled,setEnabled]=useState<Provider[]>()
  const [issue,setIssue]=useState<SetupIssue>()
  const [checking,setChecking]=useState(false)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if (offline) return
    const controller=new AbortController()
    const {signal}=controller
    setChecking(true)
    discover(session,signal).then(result=>{
      if (signal.aborted) return
      setIssue(undefined)
      setEnabled(result)
    }).catch(reason=>{
      if (signal.aborted) return
      setIssue(setupIssue(reason))
      setEnabled(undefined)
    }).finally(()=>{
      if (!signal.aborted) setChecking(false)
    })
    return ()=>controller.abort()
  },[session,offline,attempt])
  return {enabled,issue,checking:checking&&!offline,recheck:()=>retry(n=>n+1)}
}
