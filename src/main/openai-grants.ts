// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {localDay} from '../shared/calendar.ts'
import type {Grant,GrantPreview} from '../shared/openai-billing.ts'

const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

// Keep calendar dates as displayed. The table does not specify a cutoff hour.
function day(value:string){
  const match=/^([A-Z][a-z]{2}) (\d{1,2}), (20\d\d)$/.exec(value)
  const date=match?match[3]+'-'+String(months.indexOf(match[1])+1).padStart(2,'0')+'-'+match[2].padStart(2,'0'):value
  if(!/^20\d\d-\d\d-\d\d$/.test(date))return
  const time=Date.parse(date)
  if(Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date)return date
}

function amount(value:string){
  const match=/^\$(\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,2}))?$/.exec(value)
  if(match)return Number(match[1].replaceAll(',',''))*100+Number((match[2]||'').padEnd(2,'0'))
}

export function parseGrants(table:unknown,at:number):GrantPreview|undefined{
  if(!Array.isArray(table)||table.length<2||table.length>201)return
  for(const row of table){
    if(!Array.isArray(row)||row.length>5||row.some(v=>typeof v!=='string'||v.length>80))return
  }
  const [header,...rows]=table
  const labels=header.map((s:string)=>s.toLowerCase())
  const columns=['received','state','balance','expires'].map(name=>labels.indexOf(name))
  const source=labels.indexOf('type')
  if(columns.includes(-1)||labels.length!==(source<0?4:5))return
  // Validate the source page in its own system calendar. A viewer preference
  // must never extend the validity of a provider reading.
  const today=localDay(at)
  const grants:Grant[]=[]
  const seen=new Set<string>()
  for(const row of rows){
    if(row.length!==labels.length)return
    const [start,state,balance,end]=columns.map(i=>row[i])
    if(/^(Expired|Exhausted|Used|Depleted)$/i.test(state))continue
    if(!/^Available$/i.test(state))return
    const received=day(start),expires=day(end)
    const pair=balance.split(/\s*\/\s*/)
    const remaining=amount(pair[0]),granted=pair.length===2?amount(pair[1]):undefined
    if(!received||!expires||expires<received||remaining==null||granted==null||remaining>granted)return
    if(!remaining)continue
    // Do not count a stale available row as spendable or forecast a future grant.
    if(expires<today||received>today)return
    const type=row[source]||''
    const kind=/^(Purchased|Prepaid|Purchased credits)$/i.test(type)?'Purchased':
      /^(Promotional|Free|Promotional credits|ChatGPT subscription credits)$/i.test(type)?'Promotional':'Unclassified'
    // No grant IDs are displayed. Identical entries could be duplicate renderings.
    const key=[received,expires,kind,remaining,granted].join('|')
    if(seen.has(key))return
    seen.add(key)
    grants.push({received,expires,kind,remaining,granted})
  }
  return {at,grants:grants.sort((a,b)=>a.expires.localeCompare(b.expires))}
}
