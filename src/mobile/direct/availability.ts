// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useState} from 'react'
import type {Session} from '../auth-client'
import {providers, send, setupIssue, type SetupIssue, type Provider} from './client.ts'

export const ids = Object.keys(providers) as Provider[]

export async function discover(session:Session, signal:AbortSignal) {
  const result = await send(session,signal,{action:'available'})
  if (!Array.isArray(result.providers) || !result.providers.every((id:unknown)=>typeof id==='string')) throw 502
  return ids.filter(id=>result.providers.includes(id))
}

type Availability =
  | {status:'checking'|'disabled'|'signin'}
  | {status:'ready', enabled:Provider[]}
  | {status:'failed', issue?:SetupIssue}

export async function checkAvailability(session:Session, signal:AbortSignal):Promise<Availability> {
  try {
    return {status:'ready',enabled:await discover(session,signal)}
  } catch (reason) {
    if (reason===401) return {status:'signin'}
    if (reason==='providers_disabled') return {status:'disabled'}
    return {status:'failed',issue:setupIssue(reason)}
  }
}

// Discovery controls new authorizations only. The server rechecks each ticket.
export function useDirectAvailability(session:Session, offline:boolean) {
  const [state,setState]=useState<Availability>({status:'checking'})
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    setState({status:'checking'})
    if (offline) return
    const controller=new AbortController()
    const {signal}=controller
    checkAvailability(session,signal).then(result=>{
      if (!signal.aborted) setState(result)
    })
    return ()=>controller.abort()
  },[session,offline,attempt])
  return {state,checking:state.status==='checking'&&!offline,recheck:()=>retry(n=>n+1)}
}
