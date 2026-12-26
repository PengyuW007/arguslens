// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createContext, useContext, useLayoutEffect, useState, type ReactNode} from 'react'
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

function createLabels(language: Language) {
  const zh = language === 'zh'
  const locale = zh ? 'zh-CN' : 'en-US'
  const local = new Intl.DateTimeFormat(locale, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
  const utc = new Intl.DateTimeFormat(zh ? locale : 'en-GB', {
    timeZone:'UTC', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'
  })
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
  return {language, locale, t, local, stamp: (time:number) => utc.format(time) + ' UTC',
    utcDay: (iso: string) => day.format(new Date(iso + 'T00:00:00Z')),
    number: formatters(language).number, rate: (value:number) => percent.format(value / 100),
    retry: displayValue(language, 'retry')}
}

const labels = {en:createLabels('en'), zh:createLabels('zh')}
const LanguageContext = createContext(labels.en)
const SwitchContext = createContext<(language: Language) => void>(() => {})
export const useLabels = () => useContext(LanguageContext)

export function LanguageProvider({children}: {children: ReactNode}) {
  const [language, setLanguage] = useState(initialLanguage)
  const value = labels[language]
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
    onClick={() => select(next)}><bdi lang={labels[next].locale}>{next === 'zh' ? '中文' : 'English'}</bdi></button>
}
