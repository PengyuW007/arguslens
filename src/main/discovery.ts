import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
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

export function discover(database:string,configDir:string,plugin:unknown):Discovery{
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
  try{
    const db=new DatabaseSync(database,{readOnly:true})
    try{
      result.history=db.prepare(`SELECT DISTINCT json_extract(m.data,'$.model.providerID') AS provider,
        json_extract(m.data,'$.model.id') AS model FROM session_message m
        JOIN session_v2 s ON s.id=m.session_id
        WHERE m.type='assistant' AND json_valid(m.data) AND json_type(m.data,'$.model.providerID')='text'
        AND json_type(m.data,'$.model.id')='text'`).all() as ModelRef[]
    }finally{db.close()}
  }catch{result.warnings.push('history')}
  return result
}
