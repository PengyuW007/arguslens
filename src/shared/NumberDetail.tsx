// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useLayoutEffect,useRef,useState} from 'react'
import {compactCount,formatMoney,percentage,unitPrice,type Amount} from './count'
import './numbers.css'

// Use the top layer so scroll containers and modal dialogs cannot clip the exact value.
export function NumberDetail({text,exact}:{text:string,exact:string}) {
  const [anchor,setAnchor] = useState<HTMLButtonElement|null>(null)
  const tip = useRef<HTMLSpanElement>(null)
  function show(event:React.SyntheticEvent<HTMLButtonElement>) {
    setAnchor(event.currentTarget)
  }
  function hide() {
    setAnchor(null)
  }
  useLayoutEffect(() => {
    if (!anchor) return
    const box = anchor.getBoundingClientRect()
    const el = tip.current!
    el.showPopover()
    el.style.left = Math.max(6,Math.min(innerWidth-el.offsetWidth-6,box.left+(box.width-el.offsetWidth)/2))+'px'
    el.style.top = (box.top > el.offsetHeight+8 ? box.top-el.offsetHeight-5 : box.bottom+5)+'px'
    function outside(event:PointerEvent) {
      if (event.target !== anchor) hide()
    }
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('scroll',hide,true)
    window.addEventListener('resize',hide)
    return () => {
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('scroll',hide,true)
      window.removeEventListener('resize',hide)
    }
  },[anchor,exact])
  return <>
    <button className="number-detail" type="button" aria-label={exact}
      onPointerEnter={event=>{if(event.pointerType==='mouse')show(event)}}
      onPointerLeave={event=>{if(event.pointerType==='mouse')hide()}}
      onFocus={show} onBlur={hide}
      onClick={show} onKeyDown={event=>{
        if (event.key === 'Escape' && anchor) {
          event.preventDefault()
          event.stopPropagation()
          hide()
        }
      }}>{text}</button>
    {anchor && <span ref={tip} className="number-detail-tip" popover="manual" aria-hidden="true">{exact}</span>}
  </>
}

export function Money({value,currency='USD',prefix=currency+' ',summary=false}:{
  value:Amount,currency?:string,prefix?:string,summary?:boolean
}) {
  const text = formatMoney(value,currency)
  if (text === '—') return text
  const label = prefix+text
  // Expandable account headings already have their own button. The expanded row exposes details.
  if (summary) return <span className="money" title={prefix+value}>{label}</span>
  return (typeof value === 'number' && Number(text) === value) || text === String(value)
    ? <span className="money">{label}</span>
    : <NumberDetail text={label} exact={prefix+value}/>
}

export function Count({value}:{value?:number}) {
  if (value == null) return '—'
  const text = compactCount(value)
  return text === '—' || text === String(value) ? text : <NumberDetail text={text} exact={String(value)}/>
}

export function Percent({value}:{value:number}) {
  const text = percentage(value)
  const exact = value+'%'
  return text === exact || text === '—' ? text : <NumberDetail text={text} exact={exact}/>
}

export function Price({value}:{value?:number}) {
  const text = unitPrice(value)
  return text === '—' || value == null || text === String(value) ? text : <NumberDetail text={text} exact={String(value)}/>
}
