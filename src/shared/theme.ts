// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export type Appearance = 'system' | 'light' | 'dark'
const key = 'arguslens.appearance'
let choice:Appearance = 'system'
let system:MediaQueryList
const listeners = new Set<()=>void>()

export function appearance() { return choice }

export function subscribeAppearance(listener:()=>void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function chooseAppearance(next:Appearance) {
  try {
    if (next === 'system') localStorage.removeItem(key)
    else localStorage.setItem(key, next)
  } catch { /* Retain the selection in this document when storage is unavailable. */ }
  update(next)
}

function update(value:string|null) {
  choice = value === 'light' || value === 'dark' ? value : 'system'
  paint()
  listeners.forEach(listener => listener())
}

function paint() {
  const root = document.documentElement
  root.dataset.theme = choice === 'system'
    ? (system.matches ? 'dark' : 'light') : choice
  const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (bar) bar.content = getComputedStyle(root).getPropertyValue('--bg').trim()
}

// Called once by each entry script in the head, before the body is parsed.
export function startTheme() {
  system = matchMedia('(prefers-color-scheme: dark)')
  let saved:string|null = null
  try { saved = localStorage.getItem(key) } catch { /* Follow the system. */ }
  update(saved)
  system.addEventListener('change', () => {
    if (choice === 'system') paint()
  })
  window.addEventListener('storage', event => {
    if ((event.key === key || event.key === null) && event.storageArea === localStorage) update(event.newValue)
  })
}
