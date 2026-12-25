import {compactCount} from '../shared/count'
import {useLabels} from './language'
import {readings} from './readings'
import type {useReader} from './reader'
import Usage from './usage'
import Intelligence from './intelligence'
import Quotas from './quota'

export function Monitor({page,reader}:{page:string,reader:ReturnType<typeof useReader>}){
 const {t,locale,retry:retryText}=useLabels()
 const {data,message,now,retry}=reader
 const view=data&&readings(data.devices,now,!!message)
 const last=data?.devices[0]?.received
 return <>
   <div className="reader-bar">
     <span role="status">{t('Read only')} · {message?t(message):(!data?t('Connecting…'):!last?t('Waiting for a desktop'):
       t(now-last>180000?'Stale':'Last sync')+' · '+new Date(last).toLocaleString(locale))}</span>
     <button onClick={retry}>{retryText}</button>
   </div>
   {view&&<>
     {view.warnings.length>0&&<details className="reader-warnings"><summary>{compactCount(view.warnings.length)} sync notices</summary>
       {view.warnings.map(note=><div key={note}>{note}</div>)}</details>}
     {page==='usage'?<Usage data={view.usage} now={now}/>:
       page==='intelligence'?<Intelligence snapshot={view.snapshot}/>:<Quotas accounts={view.accounts} now={now}/>}
   </>}
 </>
}
