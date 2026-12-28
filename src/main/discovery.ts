// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {DatabaseSync} from 'node:sqlite'
import type {LocalSession} from './local-history.ts'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {parseTree,findNodeAtLocation,type ParseError,type Node} from 'jsonc-parser'
import type {Discovery,ModelRef} from '../shared/connections.ts'

function properties(node?:Node){
  return node?.type==='object'?node.children||[]:[]
}

// Only copy provider and model property names. Never resolve config variables or includes.
export function declaredModels(text:string){
  const errors:ParseError[]=[]
  const root=parseTree(text.replace(/^\uFEFF/,''),errors,{allowTrailingComma:true})
  if(!root||errors.length)throw Error('Invalid configuration')
  const result:ModelRef[]=[]
  for(const property of properties(findNodeAtLocation(root,['provider']))){
    const [name,definition]=property.children!
    const provider=name.value
    result.push({provider})
    for(const model of properties(findNodeAtLocation(definition,['models']))){
      result.push({provider,model:model.children![0].value})
    }
  }
  return result
}

export function openCodeHistory(database:string){
  if(!existsSync(database))return []
  const db=new DatabaseSync(database,{readOnly:true})
  try{
    return db.prepare(`SELECT DISTINCT json_extract(m.data,'$.model.providerID') AS provider,
      json_extract(m.data,'$.model.id') AS model FROM session_message m
      JOIN session_v2 s ON s.id=m.session_id
      WHERE m.type='assistant' AND json_valid(m.data) AND json_type(m.data,'$.model.providerID')='text'
      AND json_type(m.data,'$.model.id')='text'`).all() as ModelRef[]
  }finally{db.close()}
}

export function discover(database:string,configDir:string,plugin:unknown,local?:{sessions:LocalSession[],errors:string[]}):Discovery{
  const result:Discovery={history:[],configuration:[],plugin:[],warnings:[]}
  if(Array.isArray(plugin)){
    for(const ref of plugin){
      if(typeof ref?.provider==='string'&&typeof ref.model==='string')
        result.plugin.push({provider:ref.provider,model:ref.model})
    }
  }
  for(const name of ['opencode.json','opencode.jsonc']){
    try{
      result.configuration.push(...declaredModels(readFileSync(join(configDir,name),'utf8')))
    }catch(error){
      if((error as NodeJS.ErrnoException).code!=='ENOENT')result.warnings.push(name)
    }
  }
  try{result.history=openCodeHistory(database)}catch{result.warnings.push('history')}
  if(local){
    const seen=new Set(result.history.map(ref=>JSON.stringify([ref.provider,ref.model])))
    for(const {rows} of local.sessions){
      for(const row of rows){
        if(row.kind!=='assistant'||!row.provider||!row.model)continue
        const key=JSON.stringify([row.provider,row.model])
        if(seen.has(key))continue
        seen.add(key)
        result.history.push({provider:row.provider,model:row.model})
      }
    }
    result.warnings.push(...local.errors)
  }
  return result
}
