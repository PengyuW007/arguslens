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

type Session={slotConsent?:boolean,callConsent?:boolean,readerConsent?:boolean,monitorConsent?:boolean,owner:string,email:string,access:string,refresh:string,expires:number,enabled:boolean,device:string}
type Options={
 t?:(key:'browserInvalid'|'browserReturn')=>string,
 revision?:()=>number,
 macDevice?:string,
 publishMac?:ReturnType<typeof import('./mac-sync.ts').macPublisher>,
 open:(url:string)=>Promise<void>,
 installationDevice:(owner:string)=>string,url:string,key:string,platform:string,request:typeof fetch,
 read:()=>Session|undefined,write:(session?:Session)=>void,
 collect:(owner:string)=>Promise<Snapshot['payload'] & {failed?:string[],taskCallsV1?:string,taskSlotsV1?:string}>
}
export function desktop(options:Options){
 const {url,key,request,platform,read,write,collect}=options
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[\w-]+$/.test(key)
 const syncMode=platform==='Windows'?'windows':platform==='Mac'&&options.publishMac?'mac':'read-only'
 let session:Session|undefined
 let devices:Snapshot[]=[],last:number|undefined,message:string|undefined
 let reviewRequired=false
 let stage=''
 let busy=false
 let browser:AbortController|undefined
 if(configured){
   try{
     session=read()
     if(session&&syncMode==='mac'&&options.macDevice&&session.device!==options.macDevice){
       session={...session,enabled:false,device:options.macDevice,monitorConsent:false,callConsent:false,slotConsent:false,readerConsent:false}
       message='Enable sync to share readings with this Mac key.'
     }
     const consent=syncMode==='read-only' ? session?.readerConsent||session?.monitorConsent : session?.callConsent&&session?.slotConsent
     if(session?.enabled&&!consent){
       session.enabled=false
       reviewRequired=true
       message='Review the expanded sharing details and enable sync again.'
     }
   }catch{message='Could not unlock the saved session.'}
 }
 function state():DesktopState{
   return {reviewRequired,configured,syncMode,email:session?.email,device:session?.device??'',enabled:!!session?.enabled,devices,last,message}
 }
 function clear(){
   write()
   reviewRequired=false
   session=undefined
   devices=[]
   last=undefined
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
 function save(data:any,previous?:Session){
   if(!data?.user?.id||!data.user.email||!data.access_token||!data.refresh_token||previous&&previous.owner!==data.user.id)throw Error()
   const next={slotConsent:previous?.slotConsent,callConsent:previous?.callConsent,readerConsent:previous?.readerConsent,monitorConsent:previous?.monitorConsent,owner:data.user.id,email:data.user.email,access:data.access_token,refresh:data.refresh_token,
     expires:Date.now()+data.expires_in*1000,enabled:previous?.enabled??false,device:previous?.device??options.macDevice??options.installationDevice(data.user.id)}
   write(next)
   session=next
 }
 async function exchange(){
   if(!session?.enabled)return
   stage='Session renewal'
   if(session.expires<Date.now()+60000){
     try{save(await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh}),session)}
     catch(error){
       if(error===400||error===401||error===403){clear();message='Session expired. Sign in again.';return}
       throw error
     }
   }
   const {owner,device,access}=session
   stage='Snapshot download'
   const {devices:rows}=await call('/rest/v1/rpc/read_monitor',undefined,access)
   const snapshots:Snapshot[]=rows.map(({device,platform,payload}:Snapshot)=>({
     device,platform,payload:project(payload.meters,payload.usage,payload.day,payload.usageSlotsV1)
   }))
   if(syncMode==='read-only'){
     devices=snapshots
     last=Date.now()
     return
   }
   const revision=options.revision?.()
   function verifySnapshot(){
     if(revision!==options.revision?.())throw Error('Monitoring preferences changed')
   }
   const prepare=async()=>{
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
     if(platform==='Mac')stage='Mac signing'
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
   // Check the Mac registration before reading local history for export.
   let payload
   if(platform==='Mac'&&options.publishMac){
     stage='Mac authorization'
     payload=await options.publishMac({owner,device,access},prepare,body=>{
       verifySnapshot()
       if(stage==='Mac signing')stage='Snapshot upload'
       return call('/functions/v1/mac-sync',body,access)
     })
   }else if(platform==='Windows'){
     payload=await prepare()
     verifySnapshot()
     stage='Snapshot upload'
     await call('/rest/v1/rpc/publish_desktop',{p_device:device,p_platform:platform,p_payload:payload},access)
   }else throw 'unsupported-mac'
   verifySnapshot()
   devices=[{device,platform,payload:project(payload.meters,payload.usage,payload.day,payload.usageSlotsV1)},...snapshots.filter(row=>row.device!==device)]
   last=Date.now()
 }
 async function run(input:Command){
   if(!configured||busy||input?.action==='status')return state()
   busy=true
   stage=''
   message=undefined
   try{
     const {action,email,password}=input
     if(!session){
       if(action==='google'||action==='github'){
         browser=new AbortController()
         const signal=AbortSignal.any([browser.signal,AbortSignal.timeout(180000)])
         const grant=await browserGrant(url,action,options.open,signal,options.t)
         const data=await call('/auth/v1/token?grant_type=pkce',grant,undefined,signal)
         signal.throwIfAborted()
         save(data)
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
           save(await call('/auth/v1/token?grant_type=password',{email,password}))
         }else throw 400
       }
     }else if(action==='logout'){
       const access=session.access
       clear()
       try{await call('/auth/v1/logout?scope=local',{},access)}
       catch{message='Signed out locally. Server revocation could not be confirmed.'}
     }else if(action==='stop'||action==='start'){
       const enabled=action==='start'
       const next={...session,enabled,readerConsent:enabled&&syncMode==='read-only',
         slotConsent:enabled&&syncMode!=='read-only',callConsent:enabled&&syncMode!=='read-only',monitorConsent:enabled&&syncMode!=='read-only'}
       write(next)
       session=next
       reviewRequired=false
       devices=[]
       last=undefined
       await exchange()
     }else if(action==='refresh')await exchange()
   }catch(error){
     if(error===401&&session)session.expires=0
     message=browser?.signal.aborted?'Sign-in canceled.':
       error==='unsupported-mac'?'Read only. Set up a device key to upload from this Mac.':
       error==='invalid-key'?'Mac verification key unavailable. Uploads paused.':
       error===403&&stage==='Snapshot download'?'Session unavailable. Sign in again.':
       error===403&&session&&platform==='Mac'?'Mac verification failed. Check the registered key and account. Upload blocked.':
       error===403&&session?'Windows approval required. Device '+session.device+' · Session '+sessionId(session.access):
       browser?'Browser sign-in failed or timed out. Check that port 48929 is available and try again.':
       error===429?'Too many requests. Try again later.':
       !session&&[400,401,403,422].includes(Number(error))?'Check your email, password and email confirmation.':
       typeof error==='number'?'Sync service unavailable. Retry later.':'Offline or local storage unavailable. Check your connection and retry.'
     if(stage)message=stage+' · '+message
   }finally{busy=false;browser=undefined}
   return state()
 }
 let pending=Promise.resolve(state())
 function enqueue(input:Command){
   if(input?.action==='cancel'){
     browser?.abort()
     return pending
   }
   if(input?.action==='status'&&browser)return Promise.resolve(state())
   return pending=pending.then(()=>run(input))
 }
 return {run:enqueue,republish:()=>session?.enabled&&syncMode!=='read-only'?enqueue({action:'refresh'}):undefined,
   tick:()=>session?.enabled&&!busy?enqueue({action:'refresh'}):undefined}
}

// The operator verifies these non-secret identifiers on the physical desktop.
function sessionId(token:string){
 try{return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).session_id}
 catch{return 'unavailable'}
}
