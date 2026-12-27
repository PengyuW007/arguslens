// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {OpenAICredits} from '../shared/OpenAICredits'
import {compactCount} from '../shared/count'
import {AccountIcon} from './AccountIcon'
import {useLabels} from './language'
import {readings} from './readings'
import type {useReader} from './reader'
import './toolbar.css'
import Usage from './usage'
import Intelligence from './intelligence'
import {QuotaResets} from './quota/ResetTime'
import {publicResets} from './quota/resets'
import {usePublicFeed} from './intelligence/usePublicFeed'
import Quotas from './quota'
import {DesktopEmpty, DesktopHint, ReadStatus} from './onboarding'

type Reader = ReturnType<typeof useReader>

export function RefreshButton({onRefresh,offline,busy,disabled=busy,failed=false}:{
 onRefresh:()=>void,offline:boolean,busy:boolean,disabled?:boolean,failed?:boolean
}){
 const {t,retry}=useLabels()
 const label=offline?t('Offline'):busy?t('Refreshing…'):failed?retry:t('Refresh')
 return <button className="reader-refresh" onClick={onRefresh} disabled={offline||disabled} aria-busy={busy} aria-label={label} title={label}>
   <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
     stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
     <path d="M20 10a8 8 0 0 0-14-3L3 10m0-5v5h5m-4 4a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/>
   </svg>
   {failed&&retry}
 </button>
}

export function SyncStatus({reader,usage}:{reader:Reader,usage?:boolean}){
 const {t,zone,fullStamp,syncTime}=useLabels()
 const {data,message,now,retry,pending,offline}=reader
 const last=usage&&data?.devices.reduce((time,d)=>Math.max(time,d.received),0)
 const stale=!!last&&now-last>180000
 return <div className="reader-bar">
   {!!last && <>
     <button className="sync-status" popoverTarget="sync-details" data-stale={stale}
       aria-label={t(stale?'Old desktop snapshot':'Desktop sync')+' · '+fullStamp(last)+' · '+zone}>
       <span>{t('Desktop')}</span><time dateTime={new Date(last).toISOString()}>{syncTime(last)}</time>
       <AccountIcon name="down"/>
     </button>
     <div id="sync-details" popover="auto">
       <div>{t('Desktop sync')}<small>{t('Read only')}</small></div>
       <strong>{fullStamp(last)}</strong>
       <bdi>{zone}</bdi>
     </div>
   </>}
   <RefreshButton onRefresh={retry} offline={offline} busy={pending} failed={usage&&!!message&&!offline&&!pending}/>
 </div>
}

export function Monitor({page,reader,onOpenProfile}:{
 page?:string,reader:Reader,onOpenProfile?:()=>void
}){
 const {t,zone,fullStamp:stamp}=useLabels()
 const {data,message,now,offline}=reader
 const quota=page==='quota'
 const loading=quota?'Checking desktop snapshots…':page==='usage'?'Loading desktop history…':''
 const notice=message||(offline?'Offline':!data?loading:'')
 const publicFeed=usePublicFeed(page==='quota'||page==='intelligence')
 const cloud={...publicFeed,failed:publicFeed.failed||offline}
 const notices=quota?publicResets(now,cloud.feed,cloud.failed):[]
 const summary=quota&&<QuotaResets notices={notices} now={now}/>
 const empty=data?.devices.length===0
 if(!data || !page || (empty && notice && page!=='intelligence')){
   return <>
     {notice && <ReadStatus notice={notice}/>}
     {summary}
     {page==='intelligence'&&cloud.feed&&<Intelligence snapshot={{now,items:[]}} cloud={cloud}/>}
   </>
 }
 const view=readings(data.devices,now,!!message||offline,page==='usage',zone)
 const warnings=view.warnings.filter(w=>w.page===page)
 const link=empty&&!notice&&onOpenProfile
 const noAccounts=quota&&!empty&&!notice&&
   data.devices.every(({payload})=>!payload.meters.length&&!payload.failed?.length)

 const feedback=<>
   {notice&&<p className="reader-notice" role="status">{t(notice)}</p>}
   {empty&&!onOpenProfile&&page==='usage'&&<p className="reader-notice" role="status">{t('No desktop task history yet')}</p>}
   {warnings.length>0&&<details className="reader-warnings"><summary>{t(warnings.length===1?'1 desktop notice':'{count} desktop notices',{count:compactCount(warnings.length)})}</summary>
     {warnings.map(({device,label,provider,at},index)=><div key={index}>
       {device} · {t(label,{provider:provider??''})}
       {!!at&&<> · {t(provider?'Last successful reading':'Last sync')} · {stamp(at)}</>}
     </div>)}</details>}
   {quota&&data.devices.some(({payload})=>payload.meters.some(m=>m.id==='openai-api')||
     payload.failed?.includes('openai-api'))&&<OpenAICredits/>}
 </>
 if(quota){
   if(empty || noAccounts)return <>
     {feedback}
     {summary}
     {link && <DesktopEmpty kind="quota" onOpenProfile={link}/>}
     {noAccounts && <DesktopEmpty kind="accounts"/>}
   </>
   return <Quotas key={data.owner} accounts={view.accounts} notices={notices} now={now}>
     {feedback}
   </Quotas>
 }
 if(page==='intelligence')return <>
   {feedback}
   {link&&<DesktopHint onOpenProfile={link}/>}
   <Intelligence snapshot={view.snapshot} cloud={cloud}/>
 </>
 return <>
   {feedback}
   {link ? <DesktopEmpty kind="usage" onOpenProfile={link}/> :
     <Usage data={view.usage} now={now} missing={data.devices.some(d=>!d.payload.tasks)}/>}
 </>
}
