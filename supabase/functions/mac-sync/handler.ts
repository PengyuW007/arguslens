import {type Config,exchangeWith,identity,input as readInput,reply,uuid} from '../_shared/desktop.ts'
import {verifyEnrollment,type Platform} from './enrollment.ts'
import {verifyUpload} from './verify.ts'

export function macSync(config:Config, request=fetch) {
  const {url,anon,service}=config
  const exchange=exchangeWith(config,request)
  const readHeaders={
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type','Cache-Control':'no-store'
  }
  return async (req:Request)=>{
    if(req.method==='OPTIONS'&&req.headers.get('access-control-request-method')==='GET'){
      return new Response(null,{status:204,headers:readHeaders})
    }
    if (req.method!=='POST'&&req.method!=='GET') return reply(405)
    if (!service || !anon || !url) return reply(503)
    const authorization=req.headers.get('authorization')??''
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return reply(401)
    try {
      // GoTrue must authenticate this exact token before using its session claim.
      const auth=await request(url+'/auth/v1/user',{
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{apikey:anon,authorization}
      })
      if (!auth.ok) return reply(auth.status>=500?503:401)
      const {owner,session}=identity(authorization.slice(7),(await auth.json()).id)
      if(req.method==='GET'){
        const selfEnrollment:Partial<Record<Platform,true>>={}
        for(const os of ['Mac','Windows'] as const)if(config.released?.[os]===true)selfEnrollment[os]=true
        if(Object.keys(selfEnrollment).length){
          const ready=await exchange({action:'capabilities',owner,session})
          if(ready.version!==2)return reply(503)
        }
        return Response.json({selfEnrollment},{headers:readHeaders})
      }
      const input=await readInput(req,1200000+4194304)
      const {device,key,nonce,action}=input
      if (typeof device!=='string' || !uuid.test(device) || typeof key!=='string' || !/^[a-zA-Z0-9+/]{43}=$/.test(key)) return reply(400)
      const platform:Platform=input.platform===undefined?'Mac':input.platform
      if(platform!=='Mac'&&platform!=='Windows')return reply(400)
      const deviceIdentity={project:url,owner,session,device,key,platform}
      const intent=typeof input.intent==='string'&&uuid.test(input.intent)?input.intent:undefined
      if (action==='begin') {
        const issued=await exchange({...deviceIdentity,action,intent})
        if(intent&&issued.registration)return reply(200,{registration:issued.registration})
        return reply(200,{nonce:issued.nonce})
      }
      if(action==='enroll'){
        if(!intent||typeof nonce!=='string'||!uuid.test(nonce))return reply(403)
        const binding={...deviceIdentity,nonce,intent}
        const verified=await verifyEnrollment(binding,input)
        await exchange({...binding,...verified,action})
        return reply(200)
      }
      if (action!=='publish' || typeof nonce!=='string' || !uuid.test(nonce)) return reply(400)
      const binding={...deviceIdentity,nonce}
      const state=await exchange({...binding,action:'lookup'})
      const verified=await verifyUpload(binding,state.publicKey,input)
      await exchange({...binding,...verified,action:'commit'})
      return reply(200)
    } catch (error) {
      // Do not emit tokens, proofs, snapshot bytes or database errors.
      return reply(error===413||error===400||error===503?error:403)
    }
  }
}
