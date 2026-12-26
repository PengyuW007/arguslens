// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createContext, useEffect, useState} from 'react'
import type {Session} from '../auth-client'
import {providers, send} from './client'

export const DirectAvailable = createContext(false)

// Keep desktop onboarding intact until this session has a supported provider.
export function useDirectAvailability(session:Session|null, offline:boolean) {
  const [available,setAvailable]=useState<string>()
  useEffect(()=>{
    if (!session) {
      setAvailable(undefined)
      return
    }
    if (offline) return
    const controller=new AbortController()
    const {signal}=controller
    send(session,signal,{action:'available'}).then(result=>{
      if (!signal.aborted) setAvailable(Array.isArray(result.providers) &&
        Object.keys(providers).some(id=>result.providers.includes(id)) ? session.owner : undefined)
    }).catch(()=>{
      if (!signal.aborted) setAvailable(undefined)
    })
    return ()=>controller.abort()
  },[session,offline])
  return !!session && session.owner===available
}
