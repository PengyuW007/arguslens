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

type Session={owner:string,email:string,access:string,refresh:string,expires:number,enabled:boolean,device:string}
type Options={
 open:(url:string)=>Promise<void>,
 installationDevice:(owner:string)=>string,url:string,key:string,platform:string,request:typeof fetch,
 read:()=>Session|undefined,write:(session?:Session)=>void,
 collect:(owner:string)=>Promise<Snapshot['payload']>
}
export function desktop(options:Options){
 const {url,key,request,platform,read,write,collect}=options
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[\w-]+$/.test(key)
 let session:Session|undefined
 let devices:Snapshot[]=[],last:number|undefined,message:string|undefined
 let busy=false
 let browser:AbortController|undefined
 if(configured){
   try{session=read()}catch{message='Could not unlock the saved session.'}
 }
 function state():DesktopState{
   return {configured,email:session?.email,device:session?.device??'',enabled:!!session?.enabled,devices,last,message}
 }
 function clear(){
   write()
   session=undefined
   devices=[]
   last=undefined
 }
 async function call(path:string,body?:unknown,access?:string,signal?:AbortSignal){
   const response=await request(url+path,{
     method:body?'POST':'GET',redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(12000),...(signal?[signal]:[])]),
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
   const next={owner:data.user.id,email:data.user.email,access:data.access_token,refresh:data.refresh_token,
     expires:Date.now()+data.expires_in*1000,enabled:previous?.enabled??false,device:previous?.device??options.installationDevice(data.user.id)}
   write(next)
   session=next
 }
 async function exchange(){
   if(!session?.enabled)return
   if(session.expires<Date.now()+60000){
     try{save(await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh}),session)}
     catch(error){
       if(error===400||error===401||error===403){clear();message='Session expired. Sign in again.';return}
       throw error
     }
   }
   const {owner,device,access}=session
   const path='/rest/v1/desktop_snapshots'
   const payload=await collect(owner)
   const rows=await call(path+'?select=device,platform,payload',undefined,access)
   const snapshots:Snapshot[]=rows.map(({device,platform,payload}:Snapshot)=>({
     device,platform,payload:project(payload.meters,payload.usage,payload.day)
   }))
   const previous=snapshots.find(row=>row.device===device)
   if(JSON.stringify(previous?.payload)!==JSON.stringify(payload)){
     await call(path,{owner,device,platform,payload},access)
   }
   devices=[{device,platform,payload},...snapshots.filter(row=>row.device!==device)]
   last=Date.now()
 }
 async function run(input:Command){
   if(!configured||busy||input?.action==='status')return state()
   busy=true
   message=undefined
   try{
     const {action,email,password}=input
     if(!session){
       if(action==='google'||action==='github'){
         browser=new AbortController()
         const signal=AbortSignal.any([browser.signal,AbortSignal.timeout(180000)])
         const grant=await browserGrant(url,action,options.open,signal)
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
       const next={...session,enabled:action==='start'}
       write(next)
       session=next
       devices=[]
       last=undefined
       await exchange()
     }else if(action==='refresh')await exchange()
   }catch(error){
     if(error===401&&session)session.expires=0
     message=browser?.signal.aborted?'Sign-in canceled.':
       browser?'Browser sign-in failed or timed out. Check that port 48929 is available and try again.':
       error===429?'Too many requests. Try again later.':
       !session&&[400,401,403,422].includes(Number(error))?'Check your email, password and email confirmation.':
       typeof error==='number'?'Sync service unavailable. Retry later.':'Offline or local storage unavailable. Check your connection and retry.'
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
 return {run:enqueue,tick:()=>session?.enabled&&!busy?enqueue({action:'refresh'}):undefined}
}
