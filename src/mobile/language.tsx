// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {calendarIn, systemZone} from '../shared/calendar'
import {useSystemTime, type ViewerClock} from '../shared/useSystemTime'
import {createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode} from 'react'
import {translate, formatters, displayValue, type Language} from '../shared/i18n'
import {chinese} from './translations'

const preference = 'arguslens.mobile.language'

export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(preference)
    if (saved === 'zh' || saved === 'en') return saved
  } catch { /* Storage may be disabled. */ }
  return /^zh(-|$)/i.test(navigator.language) ? 'zh' : 'en'
}

function createLabels(language: Language, zone: string, clock?:ViewerClock) {
  const zh = language === 'zh'
  const locale = zh ? 'zh-CN' : 'en-US'
  const local = new Intl.DateTimeFormat(locale, {timeZone:zone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
  const dayInZone = calendarIn(zone)
  const monthDay = new Intl.DateTimeFormat(locale, {timeZone:zone, month:'short', day:'numeric'})
  const relative = new Intl.RelativeTimeFormat(locale, {numeric:'auto'})
  const today = relative.format(0, 'day')
  const tomorrow = relative.format(1, 'day')
  function forecastDay(at:number, now:number) {
    const day = dayInZone(at)
    if (day === dayInZone(now)) return today
    if (day === dayInZone(now, 1)) return tomorrow
    return monthDay.format(at)
  }
  const syncTime = new Intl.DateTimeFormat(locale, {timeZone:zone, hourCycle:'h23', hour:'2-digit', minute:'2-digit'})
  const time = zh ? syncTime : new Intl.DateTimeFormat(locale, {timeZone:zone, hour:'numeric', minute:'2-digit'})
  const full = new Intl.DateTimeFormat(locale, {
    timeZone:zone, dateStyle:'medium', timeStyle:'medium'
  })
  // A date input already names a day in the viewer's calendar. Keep its fields intact.
  const day = new Intl.DateTimeFormat(locale, {timeZone:'UTC', dateStyle:'medium'})
  const percent = new Intl.NumberFormat(locale, {style:'percent', minimumFractionDigits:2})
  const news:Record<string,string> = {
    'Open original':translate(language,'newsOriginal'),
    'Connect an account to match public sources automatically.':translate(language,'newsConnect'),
    'Unavailable':displayValue(language,'unavailable'),
    'Sources':translate(language,'newsSources'),
    'Paused':translate(language,'newsOff'),
    'Expand all':translate(language,'expandAll'),
  }
  const t = (key: string, values: Record<string, string | number> = {}) => {
    const label = zh && Object.hasOwn(chinese, key) ? chinese[key] : Object.hasOwn(news,key) ? news[key] : key
    return label.replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match))
  }
  return {language, locale, t, zone, clock, local, syncTime:syncTime.format, stamp: local.format, fullStamp: full.format,
    timeOfDay: time.format, forecastDay,
    calendarDate: (iso: string) => day.format(new Date(iso + 'T00:00:00Z')),
    number: formatters(language,zone).number, rate: (value:number) => percent.format(value / 100),
    retry: displayValue(language, 'retry')}
}

const LanguageContext = createContext(createLabels('en', systemZone()))
const SwitchContext = createContext<(language: Language) => void>(() => {})
export const useLabels = () => useContext(LanguageContext)

export function LanguageProvider({children}: {children: ReactNode}) {
  const [language, setLanguage] = useState(initialLanguage)
  const clock = useSystemTime()
  const value = useMemo(() => createLabels(language, clock.zone, clock), [language, clock])
  useLayoutEffect(() => {
    document.documentElement.lang = value.locale
    document.title = value.t('ArgusLens Mobile')
  }, [value])
  return <SwitchContext.Provider value={setLanguage}>
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  </SwitchContext.Provider>
}

export function LanguageSwitch({segmented = false}: {segmented?:boolean} = {}) {
  const {language, t} = useLabels()
  const change = useContext(SwitchContext)
  function select(next:Language) {
    change(next)
    try { localStorage.setItem(preference, next) } catch { /* Keep the in-memory selection. */ }
  }
  if (segmented) return <div className="auth-languages" role="group" aria-label={t('Language')}
    onMouseDown={event => {
      // Keep the keyboard and caret in place when switching during text entry.
      if (document.activeElement instanceof HTMLInputElement) event.preventDefault()
    }}>
    <button type="button" lang="zh-CN" aria-pressed={language === 'zh'}
      onClick={() => select('zh')}>中文</button>
    <button type="button" lang="en" aria-pressed={language === 'en'}
      onClick={() => select('en')}>English</button>
  </div>
  const next = language === 'zh' ? 'en' : 'zh'
  return <button type="button" className="al-language" aria-label={t('Switch to Simplified Chinese (中文)')}
    onClick={() => select(next)}><bdi lang={next === 'zh' ? 'zh-CN' : 'en-US'}>{next === 'zh' ? '中文' : 'English'}</bdi></button>
}
