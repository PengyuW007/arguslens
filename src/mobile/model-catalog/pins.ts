// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useCallback, useEffect, useRef, useState} from 'react'
import {accountPins, PinLimit, type Change, type PinSession} from './account-pins'

// The previous browser list has no owner. Only an explicit import may use it.
export function legacyPins():string[] {
  try {
    const value:unknown = JSON.parse(localStorage.getItem('arguslens.mobile.catalog.pins') ?? '[]')
    if (!Array.isArray(value)) return []
    return [...new Set(value.filter(id=>typeof id === 'string'))]
  } catch {
    return []
  }
}

type Status = 'loadingPins' | 'savingPins' | 'ready' | 'loadError' | 'saveError' | 'limitError'

export function usePins({owner,access,expires}:PinSession) {
  const [pinned,setPinned] = useState<string[]>([])
  const [status,setStatus] = useState<Status>('loadingPins')
  const active = useRef<AbortController | null>(null)
  const failed = useRef<Change | undefined>(undefined)

  const sync = useCallback(async (change?:Change)=>{
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    failed.current = undefined
    setStatus(change ? 'savingPins' : 'loadingPins')
    try {
      const result = await accountPins({owner,access,expires},controller.signal,change)
      if (controller.signal.aborted) return
      setPinned(result)
      setStatus('ready')
    } catch (error) {
      if (controller.signal.aborted) return
      if (change && error instanceof PinLimit) {
        setStatus('limitError')
      } else {
        failed.current = change
        setStatus(change ? 'saveError' : 'loadError')
      }
    } finally {
      if (active.current === controller) active.current = null
    }
  },[owner,access,expires])

  useEffect(()=>{
    function refresh() {
      if (!document.hidden && !failed.current) void sync()
    }
    void sync()
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      active.current?.abort()
      active.current = null
      window.removeEventListener('focus',refresh)
      window.removeEventListener('online',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[sync])

  const toggle = useCallback((id:string)=>{
    void sync(pinned.includes(id) ? {remove:id} : {add:[id]})
  },[sync,pinned])
  const busy = status === 'loadingPins' || status === 'savingPins'
  return {pinned,status,busy,locked:busy || status === 'loadError',toggle,
    retry:()=>sync(failed.current),importPins:(ids:string[])=>sync({add:ids})}
}
