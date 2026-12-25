import {Buffer} from 'node:buffer'
import {verifyUpload} from './verify.ts'

type Config = {url:string, anon:string, service:string}
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
function reply(status:number, body:object={}) {
  return Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
}

export function macSync(config:Config, request=fetch) {
  const {url,anon,service}=config
  async function exchange(p:object) {
    const response=await request(url+'/rest/v1/rpc/mac_exchange',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({p})
    })
    if (!response.ok) throw response.status===403?403:503
    return response.json()
  }

  return async (req:Request)=>{
    if (req.method!=='POST') return reply(405)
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
      const {id:owner}=await auth.json()
      const {sub,session_id:session}=JSON.parse(Buffer.from(authorization.split('.')[1],'base64url').toString())
      if (!uuid.test(owner) || sub!==owner || !uuid.test(session)) return reply(401)
      const limit=1200000+4194304
      if (Number(req.headers.get('content-length'))>limit || !req.body) return reply(413)
      const chunks=[]
      let size=0
      for await (const chunk of req.body) {
        size+=chunk.length
        if (size>limit) return reply(413)
        chunks.push(chunk)
      }
      const input=JSON.parse(Buffer.concat(chunks).toString())
      const {device,key,nonce,action}=input
      if (typeof device!=='string' || !uuid.test(device) || typeof key!=='string' || !/^[a-zA-Z0-9+/]{43}=$/.test(key)) return reply(400)
      const identity={project:url,owner,session,device,key}
      if (action==='begin') {
        const issued=await exchange({...identity,action})
        return reply(200,{nonce:issued.nonce})
      }
      if (action!=='publish' || typeof nonce!=='string' || !uuid.test(nonce)) return reply(400)
      const binding={...identity,nonce}
      const state=await exchange({...binding,action:'lookup'})
      const verified=await verifyUpload(binding,state.publicKey,input)
      await exchange({...binding,...verified,action:'commit'})
      return reply(200)
    } catch (error) {
      // Do not emit tokens, proofs, snapshot bytes or database errors.
      return reply(error===503?503:403)
    }
  }
}
