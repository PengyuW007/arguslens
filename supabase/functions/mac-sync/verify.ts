import {Buffer} from 'node:buffer'
import {createHash} from 'node:crypto'

export type Binding={platform?:string,project:string,owner:string,session:string,device:string,key:string,nonce:string}
const sha=(data:string|Buffer)=>createHash('sha256').update(data).digest()

// Never use a request-supplied public key. Only the service RPC can supply the pin.
export async function verifyUpload(binding:Binding, stored:string,
  proof:{payload:string,signature:string}) {
  const {project,owner,session,device,key,nonce}=binding
  if(typeof stored!=='string'||typeof proof.payload!=='string'||Buffer.byteLength(proof.payload)>524288+4194304+32||
    typeof proof.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(proof.signature))throw 403
  const spki=Buffer.from(stored,'base64')
  if(spki.length!==91||sha(spki).toString('base64')!==key)throw 403
  const domain=binding.platform==='Windows'?'arguslens.windows.pin.v1':'arguslens.mac.pin.v1'
  const digest=sha(JSON.stringify([domain,project,owner,session,device,key,nonce,sha(proof.payload).toString('hex')]))
  const pin=await crypto.subtle.importKey('spki',new Uint8Array(spki),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  const valid=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pin,
    new Uint8Array(Buffer.from(proof.signature,'base64')),new Uint8Array(digest))
  if(!valid)throw 403
  // A desktop headline cut at a UTF-16 boundary can end in a lone surrogate.
  // Verify the original bytes first, then normalize text for PostgreSQL JSON.
  const payload=JSON.parse(proof.payload,(_key,value)=>
    typeof value==='string'?value.replace(/[\uD800-\uDFFF]/gu,'\uFFFD'):value)
  const {taskCallsV1,...base}=payload
  if(Buffer.byteLength(JSON.stringify(base))>524288 || taskCallsV1!==undefined &&
    (typeof taskCallsV1!=='string'||taskCallsV1.length>4194304||/[^A-Za-z0-9+/=]/.test(taskCallsV1)))throw 403
  return {publicKey:stored,payload}
}
