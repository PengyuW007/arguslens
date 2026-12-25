// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import * as fs from 'node:fs'
import {join} from 'node:path'
import {parse,modify,applyEdits} from 'jsonc-parser'
import {atomic,read,type userFiles} from './storage.ts'

export function createRouting(files:ReturnType<typeof userFiles>,configDir:string,resources:string,runtime:{exe:string,args:string[]}){
 const {path,put,get}=files
 const cfg=join(configDir,'opencode.jsonc')
 function enable(free:boolean){
  if(fs.existsSync(path('installed.txt')))return 'restoreFirst'
  const exists=fs.existsSync(cfg)
  if(!exists&&fs.existsSync(join(configDir,'opencode.json')))return 'otherConfig'
  const old=exists?fs.readFileSync(cfg,'utf8'):'{}'
  let next=old.replace(/^\uFEFF/,'')
  const errors:any[]=[],c=parse(next,errors,{allowTrailingComma:true}),base=JSON.parse(read(join(resources,'template.json')))
  if(errors.length||!c||typeof c!=='object'||Array.isArray(c)||!Array.isArray(c.plugins??[])||c.plugins?.some((p:any)=>/quota-router|arguslens/i.test(p.package||p)))return 'conflict'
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
 return {enable,restore}
}
