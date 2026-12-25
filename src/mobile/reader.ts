import {useEffect,useRef,useState} from 'react'
import type {Device} from './readings.ts'

declare const SERVICE:string
declare const PUBLIC_KEY:string

export type ReaderSession={owner:string,access:string,expires:number}
export type ReaderInput={session:ReaderSession|null,refresh:()=>Promise<void>}
type Snapshot={owner:string,now:number,at:number,devices:Device[]}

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
 useEffect(()=>{
   if(!owner||expires===undefined)return
   const clock=setInterval(()=>setNow(Date.now()),5000)
   const timer=setInterval(retry,30000)
   const expiry=expires-Date.now()
   const timeout=expiry>0?setTimeout(retry,expiry):undefined
   const resume=()=>{if(document.visibilityState==='visible')retry()}
   document.addEventListener('visibilitychange',resume)
   window.addEventListener('online',retry)
   window.addEventListener('offline',retry)
   window.addEventListener('pageshow',retry)
   return ()=>{
     clearInterval(clock)
     clearInterval(timer)
     clearTimeout(timeout)
     document.removeEventListener('visibilitychange',resume)
     window.removeEventListener('online',retry)
     window.removeEventListener('offline',retry)
     window.removeEventListener('pageshow',retry)
   }
 },[owner,expires])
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
         setMessage('Session unavailable')
         if(response.status===401)await renew()
         return
       }
       if(!response.ok)throw Error()
       const result=await response.json()
       if(signal.aborted)return
       if(result.owner!==owner||!Array.isArray(result.devices)||!Number.isFinite(result.now)){
         setData(undefined)
         setMessage('Invalid sync response')
         return
       }
       const at=Date.now()
       setNow(at)
       setData({owner:result.owner,now:result.now,devices:result.devices,at})
       setMessage('')
     }catch{
       if(!signal.aborted)setMessage(navigator.onLine?'Sync unavailable · stale':'Offline · stale')
     }finally{
       if(!signal.aborted)setPending(false)
     }
   }
   void read()
   return ()=>controller.abort()
 },[owner,access,expires,tick])

 const expired=!!session&&(!expires||Math.max(now,Date.now())>=expires)
 const visible=owner&&access&&!expired&&data?.owner===owner?data:undefined
 return {pending,offline:!navigator.onLine,data:visible,now:visible?visible.now+Math.max(0,now-visible.at):now,
   message:expired?'Session expired · reconnect to refresh':message,retry}
}
