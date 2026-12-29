// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {ThemeSwitch} from '../shared/ThemeSwitch'
import {TimeZonePicker} from '../shared/TimeZonePicker'
import {Legal} from '../shared/Legal'
import {type ReactNode, useEffect, useRef, useState} from 'react'
import {AccountIcon} from './AccountIcon'
import {LanguageSwitch, useLabels} from './language'
import {running} from './release'
import {ModelCatalog} from './model-catalog'
import {labels} from './model-catalog/labels'
import type {Session} from './auth-client'
import {menuIdentity} from '../shared/accountIdentity'

type Props = {pinSession?:Session, children?:ReactNode, notice?:string, enter:()=>void, restore?:boolean}

export function BrandMenu({notice, pinSession, enter, restore, children}:Props) {
  const {t, language, clock} = useLabels()
  const {avatar,address} = menuIdentity(pinSession?.email,pinSession?.initial)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const about = useRef<HTMLDialogElement>(null)
  const catalog = useRef<HTMLDialogElement>(null)
  const [showCatalog, setShowCatalog] = useState(false)
  const returning = useRef(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const panel = menu.current!
    function position() {
      const bounds = trigger.current!.getBoundingClientRect()
      panel.style.left = bounds.left + scrollX + 'px'
      panel.style.top = bounds.bottom + scrollY + 6 + 'px'
      panel.style.setProperty('--anchor', bounds.left + 'px')
    }
    // Keep browser Back on the active monitoring page while the menu is open.
    function toggle(event:ToggleEvent) {
      if (event.newState === 'open') {
        position()
        if (!history.state?.brandMenu) history.pushState({brandMenu:true}, '')
      } else if (!catalog.current?.open) {
        leaveMenu()
      }
    }
    function back() {
      // A rapid second tap can reopen the panel before history.back() finishes.
      if (returning.current) {
        returning.current = false
        if (panel.matches(':popover-open') || catalog.current?.open) history.pushState({brandMenu:true}, '')
      } else if (catalog.current?.open) {
        closeCatalog()
      } else if (panel.matches(':popover-open')) {
        panel.hidePopover()
        trigger.current?.focus()
      }
    }
    panel.addEventListener('beforetoggle', toggle)
    window.addEventListener('resize', position)
    window.addEventListener('popstate', back)
    return () => {
      panel.removeEventListener('beforetoggle', toggle)
      window.removeEventListener('resize', position)
      window.removeEventListener('popstate', back)
    }
  }, [])

  function leaveMenu() {
    if (history.state?.brandMenu && !returning.current) {
      returning.current = true
      history.back()
    }
  }

  function closeCatalog() {
    catalog.current?.close()
    setShowCatalog(false)
    trigger.current?.focus()
    leaveMenu()
  }

  function dismiss() {
    menu.current?.hidePopover()
    trigger.current?.focus()
  }

  return <header>
    <button className="brand-trigger" ref={trigger} autoFocus={restore}
      popoverTarget="brand-menu" aria-expanded={open} aria-controls="brand-menu">
      <img width="32" height="32" src="./192.png" alt=""/>ArgusLens
      <AccountIcon name={open?'up':'down'}/>
    </button>
    {children}
    <div id="brand-menu" popover="auto" ref={menu} onToggle={event=>setOpen(event.newState==='open')}>
      <button className="account-open" onClick={()=>{dismiss(); enter()}}>
        <span className="brand-avatar" aria-hidden="true">{avatar || <AccountIcon name="account"/>}</span>
        <span>{t(pinSession?'Account & devices':'Sign in to ArgusLens')}
          <small dir={address?'ltr':undefined}>{address || t(pinSession?'Signed in':'Use your ArgusLens account.')}</small>
          {notice && <small className="account-note">{t(notice)}</small>}</span>
        <AccountIcon name="right"/>
      </button>
      <div className="brand-language"><AccountIcon name="globe"/>{t('Language')}<LanguageSwitch segmented/></div>
      <ThemeSwitch language={language}/>
      {open && clock && <TimeZonePicker language={language} clock={clock}/>}
      <button aria-haspopup="dialog" onClick={()=>{dismiss(); about.current?.showModal()}}>
        <AccountIcon name="info"/>{t('About ArgusLens')}
      </button>
      {pinSession && <button aria-haspopup="dialog" aria-controls="model-catalog" onClick={()=>{
        // The dialog takes over the popover's temporary history entry.
        catalog.current?.showModal()
        menu.current?.hidePopover()
        setShowCatalog(true)
      }}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <path d="m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5"/>
        </svg>
        {labels[language].title}
      </button>}
    </div>
    <dialog className="account-panel" ref={about} aria-labelledby="about-title"
      onClick={event=>{if(event.target===event.currentTarget) about.current?.close()}}>
      <img width="54" height="54" src="./192.png" alt=""/>
      <h2 id="about-title">{t('About ArgusLens')}</h2>
      <p>{t('Running version')} <bdi>{running}</bdi></p>
      <Legal mobile/>
      <form method="dialog"><button>{t('Close')}</button></form>
    </dialog>
    {pinSession && <dialog id="model-catalog" ref={catalog} aria-label={labels[language].title}
      onCancel={event=>{event.preventDefault(); closeCatalog()}}
      onClick={event=>{if(event.target===event.currentTarget) closeCatalog()}}>
      {showCatalog && <ModelCatalog key={pinSession.owner} session={pinSession} close={closeCatalog}/>}
    </dialog>}
  </header>
}
