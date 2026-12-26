// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useEffect, useRef, useState} from 'react'
import type {Session} from '../auth-client'
import {connection, readError, send, type Connection, type Provider, type SetupIssue} from './client'
import {ids} from './availability'

type State = {item?:Connection, pending?:boolean, error?:number|SetupIssue}
type Accounts = Partial<Record<Provider,State>>

// Mounted once per signed-in owner. No desktop snapshot or discovery result
// participates in a read, and every provider has its own cancellation boundary.
export function useProviderReads(session:Session) {
  const [accounts,setAccounts] = useState<Accounts>({})
  const requests = useRef(new Map<Provider,AbortController>()).current
  useEffect(()=>()=>{ for (const task of requests.values()) task.abort() },[requests])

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
    if (item.until<=Date.now()) return replace(id,{error:410})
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
      const denied = typeof error==='number' && [400,401,403,410].includes(error)
      replace(id,{item:denied ? undefined : item,error})
    }
  }
  const connected = ids.filter(id=>accounts[id]?.item)
  return {accounts, replace, refresh, connected,
    pending:connected.some(id=>accounts[id]?.pending),
    refreshAll:()=>connected.forEach(id=>void refresh(id))}
}
