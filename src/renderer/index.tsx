// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {startTheme} from '../shared/theme'
import './ui.css'
import './usage.css'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {languageOf} from '../shared/i18n'
import type {Lens} from '../shared/ipc'
import {App} from './App'

declare global {
 interface Window {lens:Lens}
}

startTheme()
document.addEventListener('DOMContentLoaded', () => {
  const api=window.lens
  const root=createRoot(document.getElementById('root')!)
  api.language().then(languageOf,()=>languageOf(null)).then(initial=>root.render(<App initial={initial} api={api}/>))
})
