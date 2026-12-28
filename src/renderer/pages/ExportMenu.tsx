// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React from 'react'
import type {Display} from '../display'
import type {Dates} from '../../shared/calendar'
import {exportFile,type Format} from '../usage-export'
import {alignMenu} from '../usage-menus'

const formats=['csv','json'] as const

export function ExportMenu({ui,dates,detail=false,disabled,contents}:{
 ui:Display,dates:Dates,detail?:boolean,disabled:boolean,
 contents:()=>{headings:string[],rows:Record<string,string|number|null>[]}
}){
 const title=ui.t(detail?'detailExportHelp':'analyticsExport')
 function download(format:Format){
   const {rows,headings}=contents()
   const file=exportFile(rows,headings,format,ui.lang==='zh')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(file)
   a.download=['ArgusLens',detail?'calls':'daily',dates.from,dates.to,ui.clock.zone.replaceAll('/','-')].join('-')+'.'+format
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <>
   <button className="export-trigger" popoverTarget="export-formats" title={title} aria-label={title} disabled={disabled}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
       <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>
     </svg>
     {ui.t(detail?'detailExport':'dailyExport')}
     <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3h8L5 7z" fill="currentColor"/></svg>
   </button>
   {!disabled&&<div id="export-formats" popover="auto" ref={alignMenu} role="group" aria-label={title}>
     {formats.map(format=><button key={format} popoverTarget="export-formats" popoverTargetAction="hide"
       onClick={()=>download(format)}>
       <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
         <path d={format==='csv'?'M2 3h16v14H2zM2 8h16M2 12.5h16M8 8v9':'M8 2Q5 2 5 5v2q0 3-3 3 3 0 3 3v2q0 3 3 3M12 2q3 0 3 3v2q0 3 3 3-3 0-3 3v2q0 3-3 3'}/>
       </svg>
       {ui.t('exportFormat').replace('{format}',format.toUpperCase())}
     </button>)}
   </div>}
 </>
}
