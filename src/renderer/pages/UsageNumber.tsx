import React,{useLayoutEffect,useRef} from 'react'
import type {Display} from '../display'

const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})

export function UsageNumber({amount,ui}:{amount:number,ui:Display}){
 const full=amount!==0&&Math.abs(amount)<1e-20?String(amount):ui.number(amount)
 const short=Math.abs(amount)>=100000?compact.format(amount):undefined
 return <button type="button" className="usage-number" data-short={short} data-raw={String(amount)}
   aria-label={ui.t('copy')+' · '+full}><span>{full}</span></button>
}

// A single floating hint serves the whole table and stays outside its scroll area.
export function useUsageNumbers(ui:Display,view:string,data:unknown){
 const root=useRef<HTMLElement>(null)
 const hint=useRef<HTMLOutputElement>(null)
 useLayoutEffect(()=>{
   const page=root.current!
   const table=page.querySelector<HTMLElement>('.timeline')
   const cards=Array.from(page.querySelectorAll<HTMLElement>('.token-summary b'))
   function fit(){
     // Measure the full values before deciding whether abbreviations are needed.
     const left=table?.scrollLeft||0
     for(const el of cards)el.classList.remove('abbreviate')
     table?.classList.remove('abbreviate')
     const narrow=table&&table.scrollWidth>table.clientWidth
     const overflowing=cards.filter(el=>el.scrollWidth>el.clientWidth)
     if(table){
       table.classList.toggle('abbreviate',!!narrow)
       table.scrollLeft=left
     }
     for(const el of overflowing)el.classList.add('abbreviate')
   }
   fit()
   const observer=new ResizeObserver(fit)
   if(table)observer.observe(table)
   for(const card of cards)observer.observe(card)
   return ()=>observer.disconnect()
 },[data,view,ui.lang])

 useLayoutEffect(()=>{
   const page=root.current!,tip=hint.current!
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
     if(button&&button!==active)show(button,button.textContent+' · '+ui.t('copy'))
   }
   function leave(e:Event){
     const next=(e as MouseEvent).relatedTarget
     if(target(e)===active&&!(next instanceof Node&&active?.contains(next)))hide()
   }
   async function copy(e:Event){
     const button=target(e)
     if(!button)return
     const raw=button.dataset.raw!
     show(button,button.textContent!)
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
