// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useLayoutEffect, useRef, useState} from 'react'
import {useLabels} from '../language'
import {sorts} from './mock'

type Sort = typeof sorts[number]

export function QuotaSort({sort, onChange}: {sort: Sort, onChange: (value: Sort) => void}) {
  const {t} = useLabels()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  function close() {
    setOpen(false)
    trigger.current?.focus({preventScroll:true})
  }

  useLayoutEffect(() => {
    const button = trigger.current
    const panel = menu.current
    if (!open || !button || !panel) return
    const viewport = window.visualViewport
    const shell = button.closest('.al-shell')
    const nav = shell?.querySelector(':scope > nav')
    const toolbar = panel.offsetParent!
    const place = () => {
      const rect = button.getBoundingClientRect()
      const style = getComputedStyle(panel)
      const inset = (side:string) => parseFloat(style.getPropertyValue('--safe-' + side)) || 0
      const top = viewport?.offsetTop ?? 0
      const left = viewport?.offsetLeft ?? 0
      const right = left + (viewport?.width ?? innerWidth) - inset('right') - 8
      const bottom = Math.min(top + (viewport?.height ?? innerHeight) - inset('bottom'),
        nav?.getBoundingClientRect().top ?? Infinity)
      const below = bottom - rect.bottom - 8
      const above = rect.top - top - inset('top') - 8
      const start = left + inset('left') + 8
      panel.style.maxWidth = Math.max(0, right - start) + 'px'
      const x = Math.max(start, Math.min(rect.left, right - panel.offsetWidth))
      const bounds = toolbar.getBoundingClientRect()
      panel.style.left = x - bounds.left + 'px'
      const up = below < panel.scrollHeight + 2 && above > below
      panel.style.top = up ? 'auto' : rect.bottom - bounds.top + 6 + 'px'
      panel.style.bottom = up ? bounds.bottom - rect.top + 6 + 'px' : 'auto'
      panel.style.maxHeight = Math.max(0, up ? above : below) + 'px'
    }
    const outside = (event: Event) => {
      if (!event.composedPath().includes(button) && !event.composedPath().includes(panel)) setOpen(false)
    }
    place()
    const selected = panel.querySelector<HTMLButtonElement>('[aria-checked=true]')
    selected?.focus({preventScroll:true})
    if (selected) panel.scrollTop = selected.offsetTop
    const observer = new ResizeObserver(place)
    for (const element of [button, toolbar, shell, nav, ...Array.from(panel.children)]) {
      if (element) observer.observe(element)
    }
    const events = new AbortController()
    const {signal} = events
    for (const target of [window, viewport]) {
      target?.addEventListener('resize', place, {signal})
      target?.addEventListener('scroll', place, {signal})
    }
    document.addEventListener('pointerdown', outside, {signal})
    document.addEventListener('focusin', outside, {signal})
    return () => {
      observer.disconnect()
      events.abort()
    }
  }, [open])

  return <>
    <button className="aq-sort" ref={trigger} aria-haspopup="menu" aria-expanded={open}
      aria-label={t('Sort quotas by') + ' · ' + t(sort)} onClick={() => setOpen(!open)}
      onKeyDown={event => {
        if (['ArrowDown','ArrowUp'].includes(event.key)) {
          event.preventDefault()
          setOpen(true)
        }
        if (event.key === 'Escape') close()
      }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 6h10M4 12h7M4 18h4M18 5v14m-4-4 4 4 4-4"/>
      </svg>
      <span>{t(sort)}</span>
    </button>
    {open && <div ref={menu} className="aq-options" role="menu" aria-label={t('Sort quotas by')}
      onKeyDown={event => {
        if (event.key === 'Escape') return close()
        if (event.key === 'Tab') return setOpen(false)
        const items = Array.from(event.currentTarget.querySelectorAll('button'))
        const index = items.indexOf(event.target as HTMLButtonElement)
        const next = {ArrowDown:index+1, ArrowUp:index-1, Home:0, End:items.length-1}[event.key]
        if (next === undefined) return
        event.preventDefault()
        items[(next + items.length) % items.length].focus()
      }}>
      {sorts.map(option => <button key={option} role="menuitemradio" aria-checked={sort === option}
        tabIndex={-1} onClick={() => { onChange(option); close() }}>{t(option)}</button>)}
    </div>}
  </>
}
