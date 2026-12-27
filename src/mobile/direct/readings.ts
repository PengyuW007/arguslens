// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useEffectEvent, useRef, useState} from 'react'
import type {Session} from '../auth-client'
import {connection, readError, send, type Connection, type Provider, type SetupIssue} from './client'
import {ids} from './availability'

type State = {item?:Connection, pending?:boolean, interrupted?:boolean, error?:number|SetupIssue}
type Accounts = Partial<Record<Provider,State>>

// Mounted once per signed-in owner. No desktop snapshot or discovery result
// participates in a read, and every provider has its own cancellation boundary.
export function useProviderReads(session:Session,visible:boolean) {
  const [accounts,setAccounts] = useState<Accounts>({})
  const requests = useRef(new Map<Provider,AbortController>()).current
  useEffect(()=>{
    function abort() {
      for (const task of requests.values()) task.abort()
      requests.clear()
    }
    function interrupt() {
      abort()
      // Coming back online is not evidence of a new observation.
      setAccounts(old=>{
        const next={...old}
        for (const id of ids) {
          if (old[id]?.item) next[id]={...old[id],pending:false,interrupted:true}
          else if (old[id]?.pending) delete next[id]
        }
        return next
      })
    }
    window.addEventListener('offline',interrupt)
    return ()=>{
      window.removeEventListener('offline',interrupt)
      abort()
    }
  },[requests])

  function replace(id:Provider, state?:State) {
    requests.get(id)?.abort()
    requests.delete(id)
    setAccounts(old=>({...old,[id]:state}))
  }
  const until = Math.min(session.expires,...ids.map(id=>accounts[id]?.item?.until ?? Infinity))
  useEffect(()=>{
    function expire() {
      const now = Date.now()
      for (const id of ids) {
        const item = accounts[id]?.item
        if (item && Math.min(item.until,session.expires)<=now) replace(id,{error:410})
      }
    }
    const timer = setTimeout(expire,Math.max(0,until-Date.now()))
    document.addEventListener('visibilitychange',expire)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',expire)
    }
  },[accounts,until,session.expires])

  async function refresh(id:Provider) {
    const item = accounts[id]?.item
    if (!item || requests.has(id) || !navigator.onLine) return
    if (Math.min(item.until,session.expires)<=Date.now()) return replace(id,{error:410})
    const task = new AbortController()
    requests.set(id,task)
    setAccounts(old=>({...old,[id]:{...old[id],pending:true}}))
    try {
      const result = await send(session,task.signal,{action:'refresh',ticket:item.ticket})
      const next = connection(id,result,item)
      if (!task.signal.aborted) replace(id,{item:next})
    } catch (reason) {
      if (task.signal.aborted) return
      const error = item.until<=Date.now() ? 410 : readError(reason)
      const denied = error==='provider_unavailable' || error==='providers_disabled' ||
        typeof error==='number' && [400,401,403,410].includes(error)
      replace(id,{item:denied ? undefined : item,error})
    }
  }
  // Only the visible AI accounts page may catch up after suspension or a network
  // interruption. A desktop poll must never trigger a provider request.
  const catchUp = useEffectEvent(()=>{
    if (!visible || document.visibilityState!=='visible' || !navigator.onLine) return
    const now=Date.now()
    for (const id of ids) {
      const account=accounts[id]
      const item=account?.item
      if (!item || account.pending || account.error) continue
      const reset=item.reading.provider==='go' && item.reading.windows.some(w=>w.reset<=now)
      if (account.interrupted || now-item.at>=60000 || reset) void refresh(id)
    }
  })
  useEffect(()=>{
    if (!visible) return
    const resume=()=>catchUp()
    resume()
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('pageshow',resume)
    window.addEventListener('online',resume)
    return ()=>{
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('pageshow',resume)
      window.removeEventListener('online',resume)
    }
  },[visible])
  const connected = ids.filter(id=>accounts[id]?.item)
  return {accounts, replace, refresh, connected,
    pending:connected.filter(id=>accounts[id]?.pending).length,
    refreshAll:()=>connected.forEach(id=>void refresh(id))}
}
