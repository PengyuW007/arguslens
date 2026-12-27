// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Money} from './NumberDetail'
import {compactCount} from './count'
import React,{useEffect,useState} from 'react'
import type {ViewerClock} from './useSystemTime'
import {billingPages,type Grant,type GrantPreview,type GrantResult} from './openai-billing'

const messages={
  pageError:'The site returned an error or verification page. No grant preview was received.',
  failed:'Could not open the private session or complete sign-in. Try the official links below.',
  timeout:'The private window timed out. Sign in again to retry.',
  unsupported:'The visible table could not be verified. Check the amounts on Credit grants.',
  cancelled:'Preview cancelled.',
  stale:'Preview cleared after five minutes. Sign in again for a new reading.'
}
const usd=(cents:number)=><Money prefix="$" value={cents/100}/>
type GrantDisplay={time:(at:number)=>string,clock:Pick<ViewerClock,'day'|'zone'>}

function Preview({reading,display}:{reading:GrantPreview,display:GrantDisplay}){
  const {grants,at}=reading
  const {time,clock}=display
  // Provider dates have no time of day. Only the viewer's reference day changes.
  const today=Date.parse(clock.day)
  const next=grants[0]?.expires
  const days=next?(Date.parse(next)-today)/86400000:undefined
  function subtotal(kind?:Grant['kind']){
    const rows=grants.filter(row=>!kind||row.kind===kind)
    return rows.length?usd(rows.reduce((sum,row)=>sum+row.remaining,0)):'—'
  }
  return <>
    <p>Visible rows only · {time(at)} · {clock.zone}. This organization may differ from the API key’s organization.</p>
    {!grants.length?<p>No available grant with a positive displayed balance.</p>:<>
      <div className="card-period">Visible subtotal<b>{subtotal()}</b></div>
      {(['Purchased','Promotional','Unclassified'] as const).map(kind=>
        <div className="card-period" key={kind}>{kind}<b>{subtotal(kind)}</b></div>)}
      <div className="card-period">Earliest expiry<b>{next}</b></div>
      {days!=null&&days<=7&&<div className="quotaLow">{days<0?'The listed expiry date has passed in this time zone.':
        days===0?'Expiry date is today.':'A grant expires within seven days.'}</div>}
      <details><summary>Grant details ({compactCount(grants.length)})</summary>
        {grants.map((row,i)=><p key={i}>{row.kind} · {usd(row.remaining)} left of {usd(row.granted)}
          <br/>Received {row.received} · Expires {row.expires}</p>)}
      </details>
    </>}
  </>
}

export function OpenAICredits({open,preview,display,compact=false}:{display?:GrantDisplay,compact?:boolean,open?:(url:string)=>Promise<unknown>,preview?:()=>Promise<GrantResult>}){
  const [failed,setFailed]=useState(false)
  const [result,setResult]=useState<GrantResult|'stale'|'pending'>()
  useEffect(()=>{
    if(typeof result!=='object')return
    const timer=setTimeout(()=>setResult('stale'),Math.max(0,result.at+300000-Date.now()))
    return ()=>clearTimeout(timer)
  },[result])
  async function visit(url:string){
    try{setFailed(await open!(url)!==true)}
    catch{setFailed(true)}
  }
  async function signIn(){
    setFailed(false)
    setResult('pending')
    try{setResult(await preview!())}catch{setResult('failed')}
  }
  return <div className="api-credits">
    <strong>OpenAI API credits</strong>
    {typeof result==='object'&&display?<Preview reading={result} display={display}/>:!compact&&<>
      <p>API keys cannot show balances or expiry dates. No background alerts.</p>
      {['Total remaining','Purchased remaining','Free remaining','Next expiry'].map(label=>
        <div className="card-period" key={label}>{label}<b aria-label="Unavailable">—</b></div>)}
    </>}
    {preview?<div className="grant-preview">
      <button className="primary" disabled={result==='pending'} onClick={signIn}>
        {result==='pending'?'Waiting for OpenAI…':'Sign in to preview grants'}</button>
      {typeof result==='object'&&<button onClick={()=>setResult(undefined)}>Clear</button>}
      {result&&typeof result==='string'&&result!=='pending'&&<p role="status">{messages[result]}</p>}
      <p>Experimental · Confirm your organization in the private window. Right-click to open Credit grants or retry. The preview clears within five minutes.</p>
    </div>:<p>Select the linked organization. Check each grant’s amount and expiry separately. A grant amount may differ from the remaining balance.</p>}
    <div className="billing-links">{billingPages.map(({url,label})=>open?
      <button key={url} onClick={()=>visit(url)}>{label} ↗</button>:
      <a key={url} href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a>)}</div>
    {failed&&<p role="alert">Could not open OpenAI billing.</p>}
  </div>
}
