// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import * as fs from 'node:fs'
import {join} from 'node:path'
import {parse,modify,applyEdits} from 'jsonc-parser'
import {atomic,read,type userFiles} from './storage.ts'
import {openCodeHistory} from './discovery.ts'
import {GO,FREE,FLASH,routingModels,tiers,trusted,zero} from '../opencode/policy.js'
import {routingCandidates,type RoutingCheck} from '../shared/ipc.ts'

function excluded(c:any,provider:string,id:string){
 const settings=c.provider?.[provider],model=settings?.models?.[id]
 const baseURL=model?.settings?.baseURL??model?.options?.baseURL??settings?.options?.baseURL
 if(!trusted({providerID:provider,settings:{baseURL}}))return true
 if(c.disabled_providers?.includes(provider)||(Array.isArray(c.enabled_providers)&&!c.enabled_providers.includes(provider)))return true
 if(settings?.blacklist?.includes(id)||(Array.isArray(settings?.whitelist)&&!settings.whitelist.includes(id)))return true
 if(model?.enabled===false||model?.disabled===true||(model?.type&&model.type!=='chat'))return true
 if(provider!==GO&&model?.cost){
  const cost=Array.isArray(model.cost)?model.cost:[model.cost]
  if((cost.length||provider===FREE)&&!zero({cost}))return true
 }
 if(provider===FREE)return false
 // Flash requests low or high and can fall back to medium, never xhigh.
 const supported=id===FLASH?tiers.filter(t=>t!=='xhigh'):tiers
 const variants=model?.variants
 if(Array.isArray(variants))return !variants.some(v=>supported.includes(v?.id??v)&&!v?.disabled)
 return supported.every(t=>variants?.[t]?.disabled===true)
}

// Inspect only exact OpenCode references. The live plugin owns pricing, login and quota checks.
function candidates(c:any,database:string,listed:unknown,opencode:boolean):RoutingCheck{
 const sources=new Map<string,'history'|'plugin'|'configuration'>()
 let failed=false
 try{
  for(const {provider,model} of openCodeHistory(database))sources.set(provider+'/'+model,'history')
 }catch{failed=true}
 if(Array.isArray(listed))for(const item of listed){
  if(typeof item?.provider==='string'&&typeof item.model==='string')sources.set(item.provider+'/'+item.model,'plugin')
 }
 for(const [provider,definition] of Object.entries<any>(c.provider??{})){
  for(const id of Object.keys(definition?.models??{}))sources.set(provider+'/'+id,'configuration')
 }
 for(const model of [c.model,c.small_model,...Object.values<any>(c.agents??{}).map(a=>a?.model)]){
  if(typeof model==='string'&&model.includes('/'))sources.set(model.split('#')[0],'configuration')
 }
 const models=Object.entries<readonly string[]>(routingModels).flatMap(([provider,ids])=>ids.map(id=>{
  const ref=provider+'/'+id
  const blocked=sources.has(ref)&&excluded(c,provider,id)
  return {ref,free:provider===FREE,blocked,source:blocked?undefined:sources.get(ref)}
 }))
 return {models,opencode,detected:sources.size>0,error:failed&&!models.some(m=>m.source)?'checkFailed':undefined}
}

export function createRouting(files:ReturnType<typeof userFiles>,database:string,configDir:string,resources:string,runtime:{exe:string,args:string[]},hasLauncher=()=>false){
 const {path,put,get}=files
 const cfg=join(configDir,'opencode.jsonc')
 // A saved plugin list can outlive the client. It cannot establish local presence alone.
 function present(){
  return fs.existsSync(cfg)||fs.existsSync(join(configDir,'opencode.json'))||fs.existsSync(database)||hasLauncher()
 }
 function inspect(){
  if(fs.existsSync(path('installed.txt')))return 'restoreFirst'
  const exists=fs.existsSync(cfg)
  if(!exists&&fs.existsSync(join(configDir,'opencode.json')))return 'otherConfig'
  const old=exists?fs.readFileSync(cfg,'utf8'):'{}'
  const errors:any[]=[],c=parse(old.replace(/^\uFEFF/,''),errors,{allowTrailingComma:true})
  if(errors.length||!c||typeof c!=='object'||Array.isArray(c)||!Array.isArray(c.plugins??[])||c.plugins?.some((p:any)=>/quota-router|arguslens/i.test(p.package||p)))return 'conflict'
  return {exists,old,c,report:candidates(c,database,get('listed-models.json'),present())}
 }
 function check():RoutingCheck{
  const result=inspect()
  return typeof result==='string'?{error:result,opencode:present(),models:[],detected:false}:result.report
 }
 function enable(free:boolean){
  const result=inspect()
  if(typeof result==='string')return result
  const {exists,old,c,report}=result
  if(report.error)return report.error
  if(!report.opencode)return 'noModels'
  if(!routingCandidates(report,free).length)return report.detected?'noModelMatches':'noModels'
  let next=old.replace(/^\uFEFF/,'')
  const base=JSON.parse(read(join(resources,'template.json')))
  const plugin=path('quota-router')
  const edit=(keys:string[],value:any)=>{next=applyEdits(next,modify(next,keys,value,{formattingOptions:{insertSpaces:true,tabSize:2}}))}
  for(const k of Object.keys(base.agents)){
   const a={...(c.agents?.[k]||base.agents[k])}
   if(k==='go-auto')a.system=(a.system||'').replace('Do not switch to other providers automatically. On quota or model failure tell the user and ask before using a different provider.','Respect the installed quota router. Never bypass stop decisions or use paid fallback.')
   edit(['agents',k],a)
  }
  edit(['default_agent'],'go-auto')
  edit(['plugins'],[...(c.plugins||[]),{package:plugin.replaceAll('\\','/')}])
  for(const f of ['index.js','policy.js'])atomic(join(plugin,f),read(join(resources,f)))
  put('quota-router/package.json',{name:'arguslens-router',version:'0.1.0',type:'module',exports:{'.':'./index.js'}})
  put('runtime.json',runtime)
  put('routing.json',{allowFree:free===true})
  put('original.json',{exists,old})
  if(exists?fs.readFileSync(cfg,'utf8')!==old:fs.existsSync(cfg))return 'changed'
  atomic(cfg,next);atomic(path('installed.txt'),next)
  return 'enabled'
 }
 function restore(){
  if(!fs.existsSync(path('installed.txt'))||fs.readFileSync(cfg,'utf8')!==read(path('installed.txt')))return 'noRestore'
  const b=get('original.json')
  if(typeof b.old!=='string')return 'noBackup'
  if(b.exists)atomic(cfg,b.old);else fs.unlinkSync(cfg)
  fs.unlinkSync(path('installed.txt'))
  return 'restored'
 }
 return {check,enable,restore}
}
