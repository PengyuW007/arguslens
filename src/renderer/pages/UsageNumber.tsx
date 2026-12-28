// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {formatNumber} from '../../shared/count'
export {compactCount} from '../../shared/count'
import React,{useLayoutEffect,useRef} from 'react'
import type {Display} from '../display'

export function UsageNumber({amount,ui,money=false,estimated}:{amount:number,ui:Pick<Display,'t'>,money?:boolean,estimated?:boolean}){
 const kind=money?'money':'count'
 const detail=formatNumber(amount,kind,'detail')
 const label=money&&estimated!==undefined?ui.t(estimated?'catalogPrice':'recorded')+' · '+detail:detail
 const visible=formatNumber(amount,kind,'compact')
 return <button type="button" title="" className={money&&visible.length>8?'usage-number long-price':'usage-number'} data-full={label} data-raw={formatNumber(amount,kind,'raw')}
   aria-label={ui.t('copy')+' · '+label}>{visible}</button>
}

// Dialogs need their own hint above the modal backdrop.
export function useUsageNumbers<T extends HTMLElement=HTMLElement>(ui:Display,view:string){
 const root=useRef<T>(null)
 const hint=useRef<HTMLOutputElement>(null)
 useLayoutEffect(()=>{
   const page=root.current!
   let tip=hint.current!
   let active:HTMLButtonElement|undefined
   let timer:number|undefined
   function hide(){
     window.clearTimeout(timer)
     active=undefined
     tip.hidden=true
   }
   function target(e:Event){
     return (e.target as Element).closest<HTMLButtonElement>('.usage-number,.trend-chart button,[data-tooltip]')
   }
   function show(button:HTMLButtonElement,text:string){
     window.clearTimeout(timer)
     tip.hidden=true
     tip=button.closest('dialog')?.querySelector<HTMLOutputElement>('.number-hint')??hint.current!
     active=button
     tip.textContent=text
     tip.hidden=false
     const box=button.getBoundingClientRect()
     const header=button.closest('table')?.querySelector('th')
     const floor=header?.getBoundingClientRect().bottom??0
     tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,box.left+(box.width-tip.offsetWidth)/2))+'px'
     tip.style.top=(box.top>floor+tip.offsetHeight+8?box.top-tip.offsetHeight-6:box.bottom+6)+'px'
   }
   function enter(e:Event){
     const button=target(e)
     if(!button||button===active)return
     if(button.dataset.tooltip)show(button,button.dataset.tooltip)
     else if(button.dataset.full)show(button,button.dataset.full+' · '+ui.t('copy'))
     else if(button.ariaDescription)show(button,button.ariaLabel+'\n'+button.ariaDescription)
   }
   function leave(e:Event){
     const next=(e as MouseEvent).relatedTarget
     if(target(e)===active&&!(next instanceof Node&&active?.contains(next)))hide()
   }
   async function copy(e:Event){
     const button=target(e)
     if(!button?.dataset.raw)return
     const raw=button.dataset.raw
     show(button,button.dataset.full!)
     let result='✓'
     try{await navigator.clipboard.writeText(raw)}catch{result='✕'}
     if(active!==button||button.dataset.raw!==raw)return
     show(button,result+' '+ui.t('copy')+' · '+button.dataset.full)
     timer=window.setTimeout(hide,1600)
   }
   function escape(e:KeyboardEvent){if(e.key==='Escape')hide()}
   const controller=new AbortController()
   const {signal}=controller
   page.addEventListener('mouseover',enter,{signal})
   page.addEventListener('focusin',enter,{signal})
   page.addEventListener('mouseout',leave,{signal})
   page.addEventListener('focusout',leave,{signal})
   page.addEventListener('click',copy,{signal})
   page.addEventListener('scroll',hide,{capture:true,signal})
   page.addEventListener('keydown',escape,{signal})
   window.addEventListener('resize',hide,{signal})
   return ()=>{hide();controller.abort()}
 },[ui.lang,view])
 return {root,hint}
}
