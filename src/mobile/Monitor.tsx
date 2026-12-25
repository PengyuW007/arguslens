import {compactCount} from '../shared/count'
import {useLabels} from './language'
import {readings} from './readings'
import type {useReader} from './reader'
import Usage from './usage'
import Intelligence from './intelligence'
import Quotas from './quota'

export function Monitor({page,reader}:{page:string,reader:ReturnType<typeof useReader>}){
 const {t,locale,retry:retryText}=useLabels()
 const {data,message,now,retry,pending,offline}=reader
 const failed=!!message&&!offline&&!pending
 const label=offline?t('Offline'):pending?t('Refreshing…'):failed?retryText:t('Refresh')
 const view=data&&readings(data.devices,now,!!message,page==='usage')
 const last=data?.devices[0]?.received
 return <>
   <div className="reader-bar">
     <span role="status">{t('Read only')} · {message?t(message):(!data?t('Connecting…'):!last?t('Waiting for a desktop'):
       t(now-last>180000?'Stale':'Last sync')+' · '+new Date(last).toLocaleString(locale))}</span>
     <button onClick={retry} disabled={pending||offline} aria-busy={pending} aria-label={label} title={label}>
       <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
         <path d="M20 10a8 8 0 0 0-14-3L3 10m0-5v5h5m-4 4a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/>
       </svg>
       {failed&&retryText}
     </button>
   </div>
   {view&&<>
     {view.warnings.length>0&&<details className="reader-warnings"><summary>{compactCount(view.warnings.length)} sync notices</summary>
       {view.warnings.map(note=><div key={note}>{note}</div>)}</details>}
     {page==='usage'?<Usage data={view.usage} now={now} missing={data?.devices.some(d=>!d.payload.tasks)}/>:
       page==='intelligence'?<Intelligence snapshot={view.snapshot}/>:<Quotas accounts={view.accounts} now={now}/>}
   </>}
 </>
}
