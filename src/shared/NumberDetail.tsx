// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React,{useLayoutEffect,useRef,useState} from 'react'
import {formatNumber,type Amount,type NumberKind} from './count'
import {translate} from './i18n'
import './numbers.css'

// Use the top layer so scroll containers and dialogs cannot clip the detail or its copy action.
function NumberDetail({text,detail,raw,inline}:{text:React.ReactNode,detail:string,raw:string,inline?:boolean}) {
  const button = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const [open,setOpen] = useState(false)
  const [result,setResult] = useState('')
  const timer = useRef<number | undefined>(undefined)
  function show() {
    window.clearTimeout(timer.current)
    setOpen(true)
  }
  function hide() {
    window.clearTimeout(timer.current)
    setOpen(false)
    setResult('')
  }
  function leave() {
    // Allow the pointer to cross the small gap between the value and the popover.
    timer.current = window.setTimeout(()=>{
      if (!button.current?.matches(':focus') && !tip.current?.matches(':focus-within')) hide()
    },180)
  }
  function blur(event:React.FocusEvent) {
    const next = event.relatedTarget
    if (next !== button.current && !(next instanceof Node && tip.current?.contains(next))) hide()
  }
  function escape(event:React.KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    event.stopPropagation()
    button.current?.focus({preventScroll:true})
    hide()
  }
  async function copy() {
    const el = tip.current
    let feedback = '✓'
    try { await navigator.clipboard.writeText(raw) } catch { feedback = '✕' }
    if (tip.current === el) setResult(feedback)
  }
  useLayoutEffect(() => {
    if (!open) return
    if (inline) {
      tip.current!.scrollIntoView({block:'nearest',inline:'nearest'})
      return
    }
    const anchor = button.current!
    const box = anchor.getBoundingClientRect()
    const el = tip.current!
    el.showPopover()
    el.style.left = Math.max(6,Math.min(innerWidth-el.offsetWidth-6,box.left+(box.width-el.offsetWidth)/2))+'px'
    el.style.top = (box.top > el.offsetHeight+8 ? box.top-el.offsetHeight-5 : box.bottom+5)+'px'
    function outside(event:PointerEvent) {
      if (event.target !== anchor && !el.contains(event.target as Node)) hide()
    }
    function scroll(event:Event) {
      if (!(event.target instanceof Node && el.contains(event.target))) hide()
    }
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('scroll',scroll,true)
    window.addEventListener('resize',hide)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('scroll',scroll,true)
      window.removeEventListener('resize',hide)
    }
  },[open,detail,inline])
  const content = open && <>
    <bdi>{detail}</bdi>
    <button type="button" className="number-copy" onMouseDown={event=>event.preventDefault()} onBlur={inline?undefined:blur} onClick={copy}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="8" y="8" width="13" height="13" rx="3"/>
        <path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/>
      </svg>
      {translate(document.documentElement.lang.startsWith('zh')?'zh':'en','copy')}
      <span aria-live="polite">{result}</span>
    </button>
  </>
  if (inline) return <>
    <button ref={button} className="number-detail number-toggle" type="button" aria-label={detail} aria-expanded={open}
      onClick={open?hide:show} onKeyDown={escape}>{text}</button>
    {open && <span ref={tip} className="number-inline" onKeyDown={escape}>{content}</span>}
  </>
  return <>
    <button ref={button} className="number-detail" type="button" title="" aria-label={detail} aria-expanded={open}
      onPointerEnter={event=>{if(event.pointerType==='mouse')show()}}
      onPointerLeave={event=>{if(event.pointerType==='mouse')leave()}}
      onFocus={show} onBlur={blur} onClick={show} onKeyDown={escape}>{text}</button>
    {open && <span ref={tip} className="number-detail-tip" popover="manual" onKeyDown={escape}
      onPointerEnter={show} onPointerLeave={event=>{if(event.pointerType==='mouse')leave()}}>{content}</span>}
  </>
}

type MetricProps = {
  value:Amount, kind:NumberKind, currency?:string, prefix?:string, summary?:boolean, inline?:boolean
}

function Metric({value,kind,currency,prefix='',summary=false,inline=false}:MetricProps) {
  const text = formatNumber(value,kind,'compact',currency)
  if (text === '—') return text
  const detail = formatNumber(value,kind,'detail',currency)
  const label = inline && prefix ? <><span className="number-unit">{prefix.trim()}</span> {text}</> : prefix+text
  const className = kind === 'money' ? 'money' : undefined
  // Account headings already have their own button. The expanded row offers copying.
  if (summary) return <span className={className} title={prefix+detail}>{label}</span>
  const raw = formatNumber(value,kind,'raw',currency)
  const digits = text.replace(/%$/,'')
  if (text === detail && (digits === raw || typeof value === 'number' && Number(digits) === value)) {
    return className ? <span className={className}>{label}</span> : label
  }
  return <NumberDetail key={raw} inline={inline} text={label} detail={prefix+detail} raw={raw}/>
}

export function Money({currency='USD',prefix=currency+' ',...props}:Omit<MetricProps,'kind'>) {
  return <Metric {...props} kind="money" currency={currency} prefix={prefix}/>
}

export function Count({value}:{value?:number|string}) {
  return <Metric kind="count" value={value}/>
}

export function Percent({value,fixed=false,summary=false,inline=false}:{value?:number|null,fixed?:boolean,summary?:boolean,inline?:boolean}) {
  return <Metric kind={fixed?'hitRate':'percent'} value={value} summary={summary} inline={inline}/>
}

export function PercentChange({value}:{value:number|null}) {
  return <Metric kind="change" value={value}/>
}

export function Price({value}:{value?:number}) {
  return <Metric kind="price" value={value}/>
}
