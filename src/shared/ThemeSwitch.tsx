// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React, {useSyncExternalStore} from 'react'
import {translate, type Language} from './i18n'
import {appearance, chooseAppearance, subscribeAppearance} from './theme'

export function ThemeSwitch({language}:{language:Language}) {
  const selected = useSyncExternalStore(subscribeAppearance, appearance, appearance)
  const label = translate(language,'appearance')
  return <div className="appearance">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/>
    </svg>
    {label}
    <div className="theme-switch" role="group" aria-label={label}
      onMouseDown={event=>{if (document.activeElement instanceof HTMLInputElement) event.preventDefault()}}>
      {(['system','light','dark'] as const).map(mode=>
        <button type="button" key={mode} value={mode} aria-pressed={selected===mode}
          title={mode==='system'?translate(language,'followSystem'):undefined}
          onClick={()=>chooseAppearance(mode)}>{translate(language,mode)}</button>)}
    </div>
  </div>
}
