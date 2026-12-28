// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {TimelineEntry} from '../shared/task.ts'

export type Format='csv'|'json'
type Cell=string|number|null

// Only include explicitly selected fields. Task events can contain prompt previews.
export function callRows(rows:TimelineEntry[],sessions:ReadonlyMap<string,{title:string}>){
 return rows.filter(row=>row.kind==='assistant').sort((a,b)=>b.at-a.at).map(row=>{
   const [input,output,reasoning,cacheRead,cacheWrite]=row.tokens??[]
   return {
     timestamp:new Date(row.at).toISOString(),session:sessions.get(row.session)?.title??'',sessionId:row.session,
     agent:row.agent??'',provider:row.provider??'',model:row.model??'',variant:row.variant??'',
     input:input??null,output:output??null,reasoning:reasoning??null,cacheRead:cacheRead??null,
     cacheWrite:row.missingWrite?null:cacheWrite??null,
     totalTokens:(row.tokens??[]).reduce((sum,n)=>sum+(n||0),0),
     estimatedUsd:row.cost??null,priceSource:row.priceSource??'',status:row.status??''
   }
 })
}

function csvCell(value:Cell){
 if(typeof value!=='string')return value??''
 // Prevent spreadsheet applications from evaluating user-controlled text as formulas.
 const text=/^\s*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value
 return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text
}

export function exportFile(rows:Record<string,Cell>[],headings:string[],format:Format,bom:boolean){
 if(format==='json')return new Blob([JSON.stringify(rows,null,2)],{type:'application/json'})
 const csv=[headings.map(csvCell).join(','),...rows.map(row=>Object.values(row).map(csvCell).join(','))].join('\r\n')
 return new Blob([bom?'\uFEFF':'',csv],{type:'text/csv;charset=utf-8'})
}
