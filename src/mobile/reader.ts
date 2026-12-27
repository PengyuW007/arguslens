import {usePolling} from './polling.ts'
import {useEffect,useRef,useState} from 'react'
import type {Device} from './readings.ts'

declare const SERVICE:string
declare const PUBLIC_KEY:string

export type ReaderSession={owner:string,access:string,expires:number}
export type ReaderInput={session:ReaderSession|null,refresh:()=>Promise<void>}
type Snapshot={owner:string,now:number,at:number,devices:Device[]}

// A malformed desktop response must not tear down the signed-in provider view.
function validDevice(device:Device) {
 const payload=device?.payload
 return typeof device?.device==='string' && typeof device.platform==='string' &&
   Number.isSafeInteger(device.received) && device.received>0 && Number.isFinite(new Date(device.received).getTime()) &&
   Array.isArray(payload?.meters) && payload.meters.every(m=>Array.isArray(m?.rows) &&
     (!m.account || typeof m.account==='string') && m.rows.every(r=>r && typeof r==='object')) &&
   (payload.failed==null || Array.isArray(payload.failed)) &&
   (payload.tasks==null || Array.isArray(payload.tasks)) &&
   (payload.forecasts==null || Array.isArray(payload.forecasts))
}

// The account layer owns token rotation and sign-out. This hook never persists data.
export function useReader({session,refresh}:ReaderInput){
 const owner=session?.owner
 const access=session?.access
 const expires=session?.expires
 const rotate=useRef(refresh)
 const rotating=useRef<Promise<void>|undefined>(undefined)
 const [data,setData]=useState<Snapshot>()
 const [pending,setPending]=useState(false)
 const [message,setMessage]=useState('')
 const [now,setNow]=useState(Date.now)
 const [tick,update]=useState(0)
 function retry(){setNow(Date.now());update(n=>n+1)}

 useEffect(()=>{rotate.current=refresh},[refresh])
 useEffect(()=>{
   setData(undefined)
   setMessage('')
   rotating.current=undefined
 },[owner])
 usePolling(owner,expires,retry,setNow)
 useEffect(()=>{
   if(!owner||!access||expires===undefined){setPending(false);return}
   if(expires<=Date.now())setData(undefined)
   const validUntil=expires
   const controller=new AbortController()
   const {signal}=controller
   async function renew(){
     const task=rotating.current??=rotate.current()
     try{await task}finally{if(rotating.current===task)rotating.current=undefined}
   }
   async function read(){
     setPending(true)
     try{
       if(!navigator.onLine)throw Error()
       if(validUntil<=Date.now()+60000){
         await renew()
         return
       }
       const response=await fetch(SERVICE+'/rest/v1/rpc/read_monitor',{
         method:'GET',cache:'no-store',redirect:'error',credentials:'omit',
         signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
         headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+access}
       })
       if(signal.aborted)return
       if(response.status===401||response.status===403){
         setData(undefined)
         setMessage('Desktop access denied. Check your sign-in.')
         if(response.status===401)await renew()
         return
       }
       if(!response.ok)throw Error()
       const result=await response.json()
       if(signal.aborted)return
       if(result?.owner!==owner||!Array.isArray(result.devices)||!result.devices.every(validDevice)||
          !Number.isFinite(new Date(result.now).getTime())||!Number.isFinite(result.now)){
         setData(undefined)
         setMessage('Invalid desktop response')
         return
       }
       const at=Date.now()
       setNow(at)
       setData({owner:result.owner,now:result.now,devices:result.devices,at})
       setMessage('')
     }catch{
       if(!signal.aborted)setMessage(navigator.onLine?'Couldn’t load desktop snapshots. Tap Refresh to retry.':'Checking desktop snapshots…')
     }finally{
       if(!signal.aborted)setPending(false)
     }
   }
   void read()
   return ()=>controller.abort()
 },[owner,access,expires,tick])

 const expired=!!session&&(!expires||Math.max(now,Date.now())>=expires)
 const visible=owner&&access&&!expired&&data?.owner===owner?data:undefined
 const offline=!navigator.onLine
 return {pending,offline,data:visible,now:visible?visible.now+Math.max(0,now-visible.at):now,
   message:expired?'Session expired · reconnect to refresh':offline?'Offline':message,retry}
}
