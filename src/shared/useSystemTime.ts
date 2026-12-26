// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useLayoutEffect, useState, useCallback, useMemo} from 'react'
import {localDay, systemZone, validZone} from './calendar'

const preference = 'arguslens.timeZone'

function readChoice() {
  try {
    const saved = localStorage.getItem(preference)
    if (validZone(saved)) return saved
  } catch { /* Storage may be disabled. */ }
  return ''
}

function current(choice:string) {
  const system = systemZone()
  const zone = choice || system
  const now = Date.now()
  const offset = new Intl.DateTimeFormat('en', {timeZone:zone, timeZoneName:'shortOffset'})
    .formatToParts(now).find(p => p.type === 'timeZoneName')?.value
  return {choice, system, zone, day:localDay(now,0,zone), offset}
}

export function useSystemTime() {
  const [clock, setClock] = useState(() => current(readChoice()))
  const select = useCallback((choice:string) => {
    if (choice && !validZone(choice)) return
    setClock(current(choice))
    try {
      if (choice) localStorage.setItem(preference, choice)
      else localStorage.removeItem(preference)
    } catch { /* Keep the in-memory choice. */ }
  }, [])
  useLayoutEffect(() => {
    const refresh = () => {
      if (document.hidden) return
      const next = current(clock.choice)
      setClock(old => old.system === next.system && old.day === next.day && old.offset === next.offset ? old : next)
    }
    const sync = (event:StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === preference || event.key === null))
        setClock(current(readChoice()))
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 30000)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [clock.choice])
  return useMemo(() => ({...clock, select}), [clock, select])
}

export type ViewerClock = ReturnType<typeof useSystemTime>
