import {nameInitial} from '../shared/accountIdentity.ts'
import {randomUUID} from 'node:crypto'
import {browserGrant,pkce} from './desktop-auth.ts'
import {project,type Command,type DesktopState,type Snapshot} from '../shared/desktop.ts'

export function desktopConfig(env:NodeJS.ProcessEnv){
 const {ARGUSLENS_SUPABASE_URL:url,ARGUSLENS_SUPABASE_KEY:key}=env
 // Keep overrides together so credentials never cross projects.
 if(url!==undefined||key!==undefined)return {url:url??'',key:key??''}
 return {
   url:'https://wtmpbepdnrxyyvspmkpu.supabase.co',
   key:'sb_publishable_Te05c4n9LXxkPNFNfQhPxQ_gno_cCIx'
 }
}

type Session={viewOnly?:boolean,intent?:string,signed?:boolean,slotConsent?:boolean,callConsent?:boolean,readerConsent?:boolean,monitorConsent?:boolean,owner:string,email:string,initial?:string,access:string,refresh:string,expires:number,enabled:boolean,device:string}
type Options={
 t?:(key:'browserInvalid'|'browserReturn')=>string,
 revision?:()=>number,
 keyDevice?:string,
 prepareDevice?:()=>Promise<string>,
 publishDevice?:ReturnType<typeof import('./mac-sync.ts').macPublisher>,
 open:(url:string)=>Promise<void>,
 installationDevice:(owner:string)=>string,url:string,key:string,platform:string,request:typeof fetch,
 read:()=>Session|undefined,write:(session?:Session)=>void,
 collect:(owner:string)=>Promise<Snapshot['payload'] & {failed?:string[],taskCallsV1?:string,taskSlotsV1?:string}>
}
export function desktop(options:Options){
 const {url,key,request,platform,read,write,collect}=options
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[\w-]+$/.test(key)
 const available=!options.publishDevice?'read-only':platform==='Windows'?'windows':platform==='Mac'?'mac':'read-only'
 let syncMode:DesktopState['syncMode']=available
 let session:Session|undefined
 let devices:Snapshot[]=[],last:number|undefined,message:string|undefined
 let reviewRequired=false
 let stage=''
 let busy=false
 let generation=0
 let syncingLogin=false
 let browser:AbortController|undefined
 if(configured){
   try{
     session=read()
     if(session?.viewOnly)syncMode='read-only'
     if(session&&!session.viewOnly&&options.keyDevice&&session.device!==options.keyDevice){
       reviewRequired=session.enabled
       // A reader session cannot be promoted when the key reappears.
       if(options.prepareDevice)syncMode='read-only'
       session={...session,enabled:false,viewOnly:syncMode==='read-only',intent:undefined,device:options.keyDevice,
         monitorConsent:false,callConsent:false,slotConsent:false,readerConsent:false}
       message=session.signed?'Device key unavailable. Uploads paused.':'Review the expanded sharing details and enable sync again.'
     }
     const consent=syncMode==='read-only' ? session?.readerConsent :
       session?.callConsent&&session?.slotConsent&&(platform!=='Windows'||session.signed)
     if(session?.enabled&&!consent){
       session={...session,enabled:false,intent:undefined}
       reviewRequired=true
       message=session.signed&&syncMode==='read-only'?'Device key unavailable. Uploads paused.':'Review the expanded sharing details and enable sync again.'
     }
     if(session&&reviewRequired&&session.signed)write(session)
   }catch{message='Could not unlock the saved session.'}
 }
 function state():DesktopState{
   return {reviewRequired,configured,syncMode,email:session?.email,initial:session?.initial,device:session?.device??'',enabled:!!session?.enabled,devices,last,message}
 }
 function clear(){
   reviewRequired=false
   session=undefined
   syncMode=available
   devices=[]
   last=undefined
   write()
 }
 async function call(path:string,body?:unknown,access?:string,signal?:AbortSignal){
   const response=await request(url+path,{
     method:body?'POST':'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([AbortSignal.timeout(12000),...(signal?[signal]:[])]),
     headers:{apikey:key,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates',
       ...(access?{Authorization:'Bearer '+access}:{})},
     body:JSON.stringify(body)
   })
   if(!response.ok)throw response.status
   const text=await response.text()
   return text?JSON.parse(text):null
 }
 function save(data:any,previous?:Session,viewOnly=previous?.viewOnly){
   if(!data?.user?.id||!data.user.email||!data.access_token||!data.refresh_token||previous&&previous.owner!==data.user.id)throw Error()
   const next={viewOnly,intent:previous?.intent,signed:previous?.signed,slotConsent:previous?.slotConsent,callConsent:previous?.callConsent,readerConsent:previous?.readerConsent,monitorConsent:previous?.monitorConsent,owner:data.user.id,email:data.user.email,initial:nameInitial(data.user.user_metadata),access:data.access_token,refresh:data.refresh_token,
     expires:Date.now()+data.expires_in*1000,enabled:previous?.enabled??false,device:previous?.device??options.keyDevice??options.installationDevice(data.user.id)}
   write(next)
   session=next
   syncMode=next.viewOnly?'read-only':available
 }
 function setSharing(enabled:boolean,intent?:string){
   if(!session)return
   const signed=enabled&&syncMode!=='read-only'
   const next={...session,enabled,signed,intent,readerConsent:enabled&&!signed,
     slotConsent:signed,callConsent:signed,monitorConsent:signed}
   try{write(next)}catch(error){
     // If encryption is unavailable, discard the saved opt-in on stop.
     if(!enabled)clear()
     throw error
   }
   session=next
   reviewRequired=false
   devices=[]
   last=undefined
 }
 async function exchange(at:number){
   if(!session?.enabled)return
   stage='Session renewal'
   if(session.expires<Date.now()+60000){
     try{save(await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh}),session)}
     catch(error){
       if(error===400||error===401||error===403){clear();message='Session expired. Sign in again.';return}
       throw error
     }
   }
   const {owner,device,access,intent}=session
   if(at!==generation)return
   async function download(){
     stage='Snapshot download'
     const result=await call('/rest/v1/rpc/read_monitor',undefined,access)
     if(result.owner!==owner||!Array.isArray(result.devices))throw 403
     return result.devices as (Snapshot & {received:number,payload:{collected:number}})[]
   }
   const readings=(rows:Snapshot[])=>rows.map(({device,platform,payload})=>({
     device,platform,payload:{...project(payload.meters,payload.usage,payload.day,payload.usageSlotsV1),
       ...(payload.tasks===null&&{tasks:null})}
   }))
   const snapshots=readings(await download())
   if(at!==generation)return
   if(syncMode==='read-only'){
     devices=snapshots
     last=devices.length?Date.now():undefined
     return
   }
   const revision=options.revision?.()
   function verifySnapshot(){
     if(at!==generation||revision!==options.revision?.())throw Error('Monitoring preferences changed')
   }
   const prepare=async()=>{
     verifySnapshot()
     stage='Local collection'
     const payload=await collect(owner)
     // Keep the last successful observation on a failed poll. Append only so
     // forecast indices still address this collection's successful meters.
     const previous=snapshots.find(row=>row.device===device)
     for(const meter of previous?.payload.meters??[]){
       if(payload.failed?.includes(meter.id)&&!payload.meters.some(m=>m.id===meter.id)){
         payload.meters.push(meter)
       }
     }
     stage='Device signing'
     const snapshot={...payload,collected:Date.now()}
     // The 512 KiB limit excludes the V1 call stream. Allow for jsonb spaces
     // and keep the legacy hourly summary if optional detail does not fit.
     function oversized(){
       const base=JSON.stringify({...snapshot,taskCallsV1:undefined})
       return Buffer.byteLength(base)+(base.match(/[,:]/g)?.length??0)>524288
     }
     if(snapshot.usageSlotsV1&&oversized())delete snapshot.usageSlotsV1
     if(snapshot.taskSlotsV1&&oversized())delete snapshot.taskSlotsV1
     return snapshot
   }
   // Authorize before reading any local history for export.
   if(!options.publishDevice)throw 'invalid-key'
   stage='Device authorization'
   const payload=await options.publishDevice({owner,device,access,intent},prepare,body=>{
     verifySnapshot()
     if(body.action==='enroll')stage='Device registration'
     if(body.action==='publish')stage='Snapshot upload'
     return call('/functions/v1/mac-sync',body,access)
   })
   if(intent&&at===generation){
     const next={...session,intent:undefined}
     write(next)
     session=next
   }
   verifySnapshot()
   if(!last){
     // A login, an enrollment receipt and a different desktop's history
     // cannot confirm this installation's first successful publication.
     const rows=await download()
     verifySnapshot()
     devices=readings(rows)
     const received=rows.find(row=>row.device===device&&row.platform===platform&&
       Number.isSafeInteger(row.received)&&row.received>0&&row.payload.collected===payload.collected&&
       Array.isArray(row.payload.meters)&&Array.isArray(row.payload.usage))
     if(!received)return
   }else{
     devices=[...readings([{device,platform,payload}]),...snapshots.filter(row=>row.device!==device)]
   }
   last=Date.now()
 }
 async function run(input:Command,at:number){
   if(!configured||busy||input?.action==='status'||at!==generation&&!['stop','logout'].includes(input.action))return state()
   busy=true
   stage=''
   message=undefined
   try{
     const {action,email,password}=input
     if(!session){
       syncingLogin=input.sync===true&&syncMode!=='read-only'&&['login','google','github'].includes(action)
       const intent=syncingLogin?randomUUID():undefined
       const login=async (method:'pkce'|'password',grant:object,signal?:AbortSignal)=>{
         const fingerprint=intent&&options.prepareDevice?await options.prepareDevice():undefined
         signal?.throwIfAborted()
         if(at!==generation)throw Error()
         const data=fingerprint
           ?await call('/functions/v1/desktop-login',{method,...grant,device:options.keyDevice,
             platform,intent,key:fingerprint},undefined,signal)
           :await call('/auth/v1/token?grant_type='+method,grant,undefined,signal)
         signal?.throwIfAborted()
         if(at!==generation)throw Error()
         save(data,undefined,!!options.prepareDevice&&!intent)
       }
       if(action==='google'||action==='github'){
         browser=new AbortController()
         const signal=AbortSignal.any([browser.signal,AbortSignal.timeout(180000)])
         const grant=await browserGrant(url,action,options.open,signal,options.t)
         await login('pkce',grant,signal)
       }else{
         if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||
           typeof password!=='string'||!password||password.length>1024)throw 400
         if(action==='signup'){
           if(password.length<8){message='Use at least eight characters.';return state()}
           // Confirm in the browser without delivering session tokens to the landing page.
           await call('/auth/v1/signup',{email,password,...pkce().challenge})
           message='Check your email for a confirmation link, then sign in.'
           return {...state(),confirmationSent:true}
         }else if(action==='login'){
           await login('password',{email,password})
         }else throw 400
       }
       browser=undefined
       if(intent&&at===generation){
         setSharing(true,intent)
         await exchange(at)
       }
     }else if(action==='logout'){
       const access=session.access
       clear()
       try{await call('/auth/v1/logout?scope=local',{},access)}
       catch{message='Signed out locally. Server revocation could not be confirmed.'}
     }else if(action==='stop'||action==='start'){
       setSharing(action==='start')
       await exchange(at)
     }else if(action==='refresh')await exchange(at)
   }catch(error){
     if(error===401&&session)session.expires=0
     if(session?.enabled&&syncMode!=='read-only'&&(error==='invalid-key'||error===403&&stage!=='Snapshot download')){
       try{setSharing(false)}catch{message='Could not unlock the saved session.';return state()}
     }
     message=browser?.signal.aborted?'Sign-in canceled.':
       error==='invalid-key'?'Device key unavailable. Uploads paused.':
       error===403&&stage==='Snapshot download'?'Session unavailable. Sign in again.':
       error===403&&session?'Device verification failed. Upload blocked. Sign in again with the linked account.':
       browser?'Browser sign-in failed or timed out. Check that port 48929 is available and try again.':
       error===429?'Too many requests. Try again later.':
       !session&&[400,401,403,422].includes(Number(error))?'Check your email, password and email confirmation.':
       typeof error==='number'?'Sync service unavailable. Retry later.':'Offline or local storage unavailable. Check your connection and retry.'
     if(stage)message=stage+' · '+message
   }finally{busy=false;browser=undefined;syncingLogin=false}
   return state()
 }
 let pending=Promise.resolve(state())
 function enqueue(input:Command):Promise<DesktopState>{
   if(input?.action==='cancel'){
     if(syncingLogin&&!browser)return enqueue({action:'stop'})
     browser?.abort()
     return pending
   }
   if(input?.action==='status'&&browser)return Promise.resolve(state())
   if(input?.action==='stop'||input?.action==='logout'){
     generation++
     browser?.abort()
   }
   const at=generation
   return pending=pending.then(()=>run(input,at))
 }
 return {run:enqueue,republish:()=>session?.enabled&&syncMode!=='read-only'?enqueue({action:'refresh'}):undefined,
   tick:()=>session?.enabled&&!busy?enqueue({action:'refresh'}):undefined}
}
