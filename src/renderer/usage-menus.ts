// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Some embedded browsers resolve implicit anchors inside modal dialogs at (0, 0).
// Measure in viewport coordinates because both pickers and popovers use the top layer.
export function alignMenu(menu:HTMLSelectElement|HTMLDivElement){
 const picker=menu instanceof HTMLSelectElement
 const trigger=picker?menu:menu.previousElementSibling!
 const dialog=menu.closest('dialog')
 const events=new AbortController()
 const options={signal:events.signal}
 function place(){
   const box=trigger.getBoundingClientRect()
   if(picker){
     menu.style.setProperty('--picker-left',box.left+'px')
     menu.style.setProperty('--picker-top',box.bottom+'px')
     menu.style.setProperty('--picker-width',box.width+'px')
   }else{
     const above=menu.id==='export-formats'&&box.bottom+100>innerHeight
     menu.style.top=(above?box.top-94:box.bottom+6)+'px'
     menu.style.right=Math.max(8,innerWidth-box.right)+'px'
   }
 }
 function follow(){
   if(menu.matches(picker?':open':':popover-open'))place()
 }
 if(picker){
   menu.addEventListener('pointerdown',place,options)
   menu.addEventListener('keydown',place,options)
   menu.addEventListener('focus',place,options)
   dialog?.addEventListener('scroll',follow,options)
 }else menu.addEventListener('beforetoggle',place,options)
 window.addEventListener('resize',follow,options)
 return ()=>events.abort()
}
