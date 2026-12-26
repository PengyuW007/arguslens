// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {go} from '../supabase/functions/provider-read/providers.ts'

const inspect='https://opencode.ai/console/api/v2/me'
const usage='https://opencode.ai/inference/go/v1/usage'

export async function verifyGo(key,request=fetch) {
  let stage='format'
  try {
    const reading=await go(async (url,init)=>{
      if (init.method!=='GET' || ![inspect,usage].includes(url)) throw 502
      stage=url===inspect?'permission':'usage'
      const response=await request(url,{...init,redirect:'error',cache:'no-store',
        credentials:'omit',signal:AbortSignal.timeout(12000)})
      if (!response.ok) {
        await response.body?.cancel()
        throw response.status
      }
      return response.json()
    },key)
    return {state:'measured',windows:reading.windows}
  } catch (error) {
    const state=error===400?'invalid':error===401?'unauthorized':error===403?'denied':
      error===429?'limited':'unavailable'
    return {state,stage}
  }
}

const page=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ArgusLens · OpenCode Go test</title>
<style>
body{background:#0b1118;color:#edf5fc;font:16px/1.5 system-ui;padding:6vh 4vw}
main{max-width:450px;margin:auto;background:#111d29;border:1px solid #294158;padding:22px;border-radius:20px}
h1{font-size:24px}small,a{color:#6bedcf}p{color:#bdcfdd}
input,button{display:block;width:100%;box-sizing:border-box;padding:12px;border:1px solid #40576b;border-radius:10px;font:inherit;margin:8px 0 18px}
input{background:#0b1118;color:white}button{background:#72ead1;color:#10242a;font-weight:650;cursor:pointer}
</style><main><small>ARGUSLENS · LOCAL TEST</small><h1>OpenCode Go quota</h1>
<p>Use a dedicated test workspace. Create a short-lived Custom key with only <b>Usage → Read</b>. This permission can include workspace usage. Never enter a model key or a full-access key.</p>
<p>This computer sends the key only to OpenCode to check permissions and read your quota once. No model calls. No key storage.</p>
<form autocomplete="off"><label>Restricted test key<input type="password" required maxlength="262" autocomplete="off" spellcheck="false" placeholder="oc_sk_…"></label><button>Verify and read quota</button></form>
<section role="status"></section>
<a rel="noreferrer" target="_blank" href="https://opencode.ai/console">Compare in Console and revoke the key ↗</a></main>
<script src="./check.js"></script></html>`

const script=`
const form=document.querySelector('form'),field=document.querySelector('input'),statusBox=document.querySelector('section')
form.onsubmit=async event=>{
  event.preventDefault()
  form.hidden=true
  statusBox.textContent='Checking…'
  try {
    const pending=fetch(location.pathname,{method:'POST',body:field.value.trim(),credentials:'omit',
      redirect:'error',cache:'no-store',headers:{'Content-Type':'text/plain','X-Quota-Test':'go'}})
    field.value=''
    const result=await (await pending).json()
    if(result.state==='measured'){
      statusBox.textContent='Remaining quota'
      result.windows.forEach(({remaining,reset},i)=>{
        const row=document.createElement('p')
        row.textContent=['5 hours','Week','Month'][i]+' · '+remaining+'% · Resets '+new Date(reset).toLocaleString()
        statusBox.append(row)
      })
    }else{
      statusBox.textContent=({invalid:'Invalid key format.',unauthorized:'OpenCode rejected the key.',
        denied:result.stage==='usage'?'The usage endpoint denied the restricted key. Do not expand permissions.':'Check the exact Usage read permission.',
        limited:'Rate limited.',unavailable:'Could not verify the response.'})[result.state]
    }
  }catch{statusBox.textContent='Test unavailable.'}
  finally{field.value=''}
}
`

export function createTest(request=fetch) {
  const path='/'+randomUUID()+'/'
  let used=false
  const server=createServer(async (req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const send=(status,type,body='')=>{
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
        'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'})
      res.end(body)
    }
    if (req.headers.host!==host || used) return send(404,'text/plain')
    if (req.method==='GET' && req.url===path) return send(200,'text/html',page)
    if (req.method==='GET' && req.url===path+'check.js') return send(200,'text/javascript',script)
    if (req.method!=='POST' || req.url!==path || req.headers.origin!=='http://'+host ||
        req.headers['x-quota-test']!=='go' || req.headers['content-type']!=='text/plain' ||
        !/^[0-9]{1,3}$/.test(req.headers['content-length']??'') || Number(req.headers['content-length'])>262)
      return send(403,'text/plain')
    used=true
    try {
      let key=''
      for await(const chunk of req) key+=chunk.toString()
      const result=await verifyGo(key,request)
      key=''
      send(200,'application/json',JSON.stringify(result))
      server.emit('checked',result.state,result.stage)
    } catch { send(400,'text/plain') }
  })
  return {server,path}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if (process.argv.length!==3 || process.argv[2]!=='--live') throw Error('Explicit --live required')
  const {server,path}=createTest()
  server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+path))
  server.once('checked',(state,stage)=>{
    console.log('OpenCode Go test',state,stage??'')
    server.close()
  })
  setTimeout(()=>server.close(),30*60000).unref()
}
