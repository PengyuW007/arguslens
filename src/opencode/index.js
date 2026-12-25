// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { readFileSync, writeFileSync, appendFileSync, renameSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { choose, codexPricing, difficulty, fresh, quotaError, tiers, GO, CODEX, FREE, zero } from './policy.js'

const root=dirname(dirname(fileURLToPath(import.meta.url)))
const routed=new Set(['go-auto','go-dev','go-expert','go-deep'])
function read(name){
  try{return JSON.parse(readFileSync(join(root,name),'utf8').replace(/^\uFEFF/,''))}catch{return {}}
}
// This plugin runs separately in OpenCode. Read the preference when reporting an error.
function stopped(zh,en){
  return new Error(read('language.json')?.language==='en'?'OpenCode Monitor: '+en:'OpenCode Monitor：'+zh)
}
function trace(obj){
  try{
    const path=join(root,'decisions.jsonl')
    try{if(statSync(path).size>512000)renameSync(path,path+'.old')}catch{}
    appendFileSync(path,JSON.stringify({at:Date.now(),...obj})+'\n')
  }catch{}
}
let update
function refresh(){
  if(!update)update=new Promise(resolve=>{
    const {exe,args}=read('runtime.json')
    if(!exe)return resolve()
    execFile(exe,[...args,'--refresh-quotas'],{cwd:root,windowsHide:true,timeout:22000},
      (err)=>{if(err)trace({reason:'refresh-error'});resolve()})
  }).finally(()=>{update=null})
  return update
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function meters(blocked){
  const get=()=>{
    const prefs=read('monitoring.json')
    return Object.fromEntries(['go','codex','deepseek'].map(k=>{
      const meter=read(k+'.meter')
      const active=!prefs?.excluded?.['monitor:'+k]&&meter?.version===prefs?.versions?.[k]
      return [k,active?fresh(meter):null]
    }))
  }
  let q=get()
  // Briefly cache explicit failures to avoid launching helpers in a tight loop.
  const due=k=>{
    if(read('monitoring.json')?.excluded?.['monitor:'+k])return false
    const info=read(k+'.meter')
    return !(info.left===null&&Date.now()>=info.at&&Date.now()-info.at<15000)
  }
  const needed=()=>q.go==null&&due('go')||((!q.go||blocked.includes(GO))&&q.codex==null&&due('codex'))
  if(needed()){
    let done=false
    refresh().then(()=>{done=true})
    for(let i=0;i<165&&!done&&needed();i++){await sleep(100);q=get()}
    q=get()
  }
  return q
}
function same(x,y){return x?.providerID===y.providerID&&x.id===y.id&&(x.variant||'default')===(y.variant||'default')}
function ref(m){return m.providerID+'/'+m.id+(m.variant?'#'+m.variant:'')}
function trusted(m){
  if(!m)return false
  const base=m.settings?.baseURL
  if(!base)return true
  try{
    const url=new URL(base)
    if(m.providerID===CODEX)return url.origin==='https://chatgpt.com'||url.origin==='https://chat.openai.com'
    if(url.origin!=='https://opencode.ai')return false
    return m.providerID!==GO||/\/go(\/|$)/.test(url.pathname)
  }catch{return false}
}
async function isSubscription(ctx){
  try{
    const active=await ctx.integration.connection.active('openai')
    if(!active)return false
    const type=(await ctx.integration.connection.resolve(active))?.type
    return type==='oauth'
  }catch{return false}
}
export default {id:'monitor.quota-router',async setup(ctx){
  const cooldown=new Map(),sessions=new Map()
  trace({reason:'loaded',version:ctx.app.version})
  let lastList
  function rememberModels(models){
    try{
      const refs=models.filter(m=>typeof m?.providerID==='string'&&typeof m.id==='string')
        .map(m=>({provider:m.providerID,model:m.id}))
      const json=JSON.stringify(refs)
      if(json===lastList)return
      const file=join(root,'listed-models.json')
      writeFileSync(file+'.'+process.pid+'.tmp',json,{mode:0o600})
      renameSync(file+'.'+process.pid+'.tmp',file)
      lastList=json
    }catch{/* Discovery must never interrupt routing. */}
  }
  async function select(sessionID,agent,tier,kind){
    const blocked=[...cooldown].filter(([,until])=>until>Date.now()).map(([p])=>p)
    const q=await meters(blocked)
    const listed=(await ctx.model.list()).data
    rememberModels(listed)
    const models=listed.filter(trusted)
    const oauth=q.codex>0&&await isSubscription(ctx)
    const cfg=read('routing.json')
    const result=choose({tier,models,...q,oauth,allowFree:cfg.allowFree===true,blocked})
    const skip=blocked.includes(GO)?'Go rate limit reached':q.go==null?'Go quota unknown':q.go<=0?'Go quota exhausted':result.model?.providerID!==GO?'No eligible Go model':''
    const why=blocked.includes(CODEX)?'Codex rate limit reached':q.codex==null?'Codex quota unknown':q.codex<=0?'Codex quota exhausted':!oauth?'Codex subscription sign-in unverified':'Codex model or pricing unverified'
    const note=result.model?.providerID===GO?'':result.model?.providerID===CODEX?skip:[skip,why].filter(Boolean).join(' / ')
    trace({session:sessionID.slice(-8),agent,kind,note,tier:tiers[tier],reason:result.reason,go:q.go,codex:q.codex,
      deepseek:q.deepseek,blocked,model:result.model?ref(result.model):null})
    return result.model
  }
  function remember(id,agent,tier){
    if(sessions.size>1024)sessions.delete(sessions.keys().next().value)
    sessions.set(id,{agent,tier})
  }
  async function managed(s){
    if(s.parentID){
      const p=await ctx.session.get({sessionID:s.parentID})
      const parentAgent=p.agent||sessions.get(s.parentID)?.agent||(await ctx.agent.list()).data[0]?.id
      return parentAgent==='go-auto'?s.agent:null
    }
    const agent=s.agent||(await ctx.agent.list()).data[0]?.id
    return routed.has(agent)?agent:null
  }
  await ctx.session.hook('prompt',async e=>{
    const sessionID=e.sessionID,s=await ctx.session.get({sessionID})
    const agent=await managed(s)
    if(!agent){sessions.delete(sessionID);return}
    const tier=difficulty(e.prompt.text,agent)
    const model=await select(sessionID,agent,tier,s.parentID?'child':'prompt')
    if(!model)throw stopped('没有可确认的订阅额度或已授权的免费模型。已停止，未使用按量 API。请查看调度日志。','No verified subscription quota or authorized free model is available. Stopped without using a metered API. Check the routing log.')
    if(!same(s.model,model))await ctx.session.switchModel({sessionID,model})
    remember(sessionID,agent,tier)
  })
  await ctx.tool.hook('execute.before',async e=>{
    if(e.tool!=='subagent'||e.agent!=='go-auto'||e.input.sessionID)return
    const tier=difficulty(e.input.prompt,e.input.agent)
    const model=await select(e.sessionID,e.input.agent,tier,'delegate')
    if(!model)throw stopped('无可用订阅或已授权免费模型，已停止委派。','Delegation stopped. No subscription or authorized free model is available.')
    e.input.model=ref(model)
  })
  // At tool boundaries OpenCode can still switch across providers without replaying a tool.
  await ctx.tool.hook('execute.after',async e=>{
    const rec=sessions.get(e.sessionID)
    if(!rec||rec.agent!==e.agent)return
    const s=await ctx.session.get({sessionID:e.sessionID})
    const p=s.model?.providerID
    const blocked=[...cooldown].filter(([,until])=>until>Date.now()).map(([id])=>id)
    const q=await meters(p===CODEX?[GO]:blocked)
    if(!blocked.includes(p)&&((p===GO&&q.go>0)||(p===CODEX&&q.codex>0)||(p===FREE&&read('routing.json').allowFree)))return
    const model=await select(e.sessionID,e.agent,rec.tier,'continue')
    if(model&&!same(s.model,model))await ctx.session.switchModel({sessionID:e.sessionID,model})
  })
  await ctx.session.hook('retry',async e=>{
    if(!quotaError(e.error))return
    const prior=sessions.get(e.sessionID)
    if(!prior&&!routed.has(e.agent))return
    if(prior&&prior.agent!==e.agent&&!routed.has(e.agent))return
    e.decision={retry:false}
    const failed=e.model.providerID
    if(![GO,CODEX,FREE].includes(failed))return
    cooldown.set(failed,Date.now()+60000)
    if(e.attempt>=3)return
    const tier=prior?.tier??difficulty('',e.agent)
    const model=await select(e.sessionID,e.agent,tier,'retry')
    if(!model||model.providerID===failed)return
    await ctx.session.switchModel({sessionID:e.sessionID,model})
    e.decision={retry:true,delay:0}
  })
  // Request-time check also covers titles, context summaries and tool continuations.
  await ctx.session.hook('experimental.model.resolve',async e=>{
    const record=sessions.get(e.sessionID)
    if(!routed.has(e.agent)&&(!record||record.agent!==e.agent&&e.kind==='primary'))return
    const m=e.model
    const models=(await ctx.model.list()).data
    const listed=models.find(x=>x.providerID===m.providerID&&x.id===m.id)
    const q=await meters(m.providerID===CODEX?[GO]:[])
    let ok=false
    if(listed&&trusted(listed)&&listed.enabled!==false){
      if(m.providerID===GO)ok=q.go>0&&['deepseek-v4.1-flash','gpt-6-luna'].includes(m.id)
      if(m.providerID===CODEX)ok=q.codex>0&&codexPricing(listed)&&['gpt-6-luna','gpt-5.6-luna'].includes(m.id)&&await isSubscription(ctx)
      if(m.providerID===FREE)ok=m.id==='big-pickle'&&zero(listed)&&read('routing.json').allowFree===true
    }
    if(ok&&(cooldown.get(m.providerID)||0)<=Date.now())return
    const model=await select(e.sessionID,e.agent,record?.tier??0,'guard')
    if(model&&model.providerID===m.providerID){e.model=model;return}
    if(model&&e.kind==='primary')await ctx.session.switchModel({sessionID:e.sessionID,model})
    // OpenCode disallows switching providers in this particular hook. Never issue the original unsafe request.
    throw stopped('请求已停止。额度或授权已变化，请查看调度记录并确认任务进度。','Request stopped because quota or authorization changed. Check the routing log and task progress.')
  })
}}
