// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {OpenAICredits} from '../shared/OpenAICredits'
import {compactCount} from '../shared/count'
import {useLabels} from './language'
import {readings} from './readings'
import type {useReader} from './reader'
import './toolbar.css'
import Usage from './usage'
import Intelligence from './intelligence'
import Quotas from './quota'

export function Monitor({page,reader}:{page:string,reader:ReturnType<typeof useReader>}){
 const {t,locale,retry:retryText}=useLabels()
 const {data,message,now,retry,pending,offline}=reader
 const failed=!!message&&!offline&&!pending
 const label=offline?t('Offline'):pending?t('Refreshing…'):failed?retryText:t('Refresh')
 const view=data&&readings(data.devices,now,!!message||offline,page==='usage')
 const quota=page==='quota'
 const last=data?.devices.reduce((time,d)=>Math.max(time,d.received),0)
 const warnings=view?.warnings??[]
 const stamp=(at:number)=>new Date(at).toLocaleString(locale)
 return <>
   <div className="reader-bar">
     <span role="status">{t('Read only')} · {message?t(message)+(last?' · '+t('Last sync')+' · '+stamp(last):''):(!data?t('Connecting…'):!last?t('Waiting for a desktop'):
       t(now-last>180000?'Stale':'Last sync')+' · '+stamp(last))}</span>
     <button onClick={retry} disabled={pending||offline} aria-busy={pending} aria-label={label} title={label}>
       <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
         <path d="M20 10a8 8 0 0 0-14-3L3 10m0-5v5h5m-4 4a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/>
       </svg>
       {failed&&retryText}
     </button>
   </div>
   {view&&<>
     {warnings.length>0&&<details className="reader-warnings"><summary>{t(warnings.length===1?'1 sync notice':'{count} sync notices',{count:compactCount(warnings.length)})}</summary>
       {warnings.map(({device,label,provider,at},index)=><div key={index}>
         {device} · {t(label,{provider:provider??''})}
         {!!at&&<> · {t(provider?'Last successful reading':'Last sync')} · {stamp(at)}</>}
       </div>)}</details>}
     {quota&&data?.devices.some(({payload})=>payload.meters.some(m=>m.id==='openai-api')||
       payload.failed?.includes('openai-api'))&&<OpenAICredits/>}
     {page==='usage'?<Usage data={view.usage} now={now} missing={data?.devices.some(d=>!d.payload.tasks)}/>:
       page==='intelligence'?<Intelligence snapshot={view.snapshot}/>:<Quotas key={data?.owner} warned={message.endsWith(' · stale')} accounts={view.accounts} now={now}/>}
   </>}
 </>
}
