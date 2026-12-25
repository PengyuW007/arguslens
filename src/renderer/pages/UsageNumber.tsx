// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
export {compactCount} from '../../shared/count'
import React,{useLayoutEffect,useRef} from 'react'
import type {Display} from '../display'

const usd=new Intl.NumberFormat('en-US',{useGrouping:false,minimumFractionDigits:2,maximumFractionDigits:2})

export function UsageNumber({amount,ui,money=false,estimated=false}:{amount:number,ui:Pick<Display,'number'|'t'>,money?:boolean,estimated?:boolean}){
 const full=amount!==0&&Math.abs(amount)<1e-20?String(amount):ui.number(amount)
 const label=money?ui.t(estimated?'catalogPrice':'recorded')+' · '+full:full
 const visible=money?(amount>0&&amount<0.01?'<0.01':usd.format(amount)):compactCount(amount)
 return <button type="button" className={money&&visible.length>8?'usage-number long-price':'usage-number'} data-full={label} data-raw={String(amount)}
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
     return (e.target as Element).closest<HTMLButtonElement>('.usage-number')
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
     if(button&&button!==active)show(button,button.dataset.full+' · '+ui.t('copy'))
   }
   function leave(e:Event){
     const next=(e as MouseEvent).relatedTarget
     if(target(e)===active&&!(next instanceof Node&&active?.contains(next)))hide()
   }
   async function copy(e:Event){
     const button=target(e)
     if(!button)return
     const raw=button.dataset.raw!
     show(button,button.dataset.full!)
     let result='✓'
     try{await navigator.clipboard.writeText(raw)}catch{result='✕'}
     if(active!==button||button.dataset.raw!==raw)return
     show(button,result+' '+ui.t('copy')+' · '+raw)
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
