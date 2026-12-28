// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const codexSetupUrl='https://developers.openai.com/codex/cli'

// Only these monitors can query accounts. Discovered IDs never select a URL or key file.
export const monitors = [
  {id:'go', provider:'opencode-go', name:'OpenCode Go', auth:'key', metric:'subscription'},
  {id:'codex', provider:'openai', name:'Codex', auth:'cli', metric:'subscription'},
  {id:'claude-code',provider:'claude-code',name:'Claude Code',auth:'client',metric:'subscription',help:'claudeHelp'},
  {id:'copilot',provider:'github-copilot',name:'GitHub Copilot',auth:'client',metric:'subscription',help:'copilotHelp'},
  {id:'kimi-code',provider:'kimi-for-coding',name:'Kimi Code',auth:'client',metric:'subscription',help:'kimiCodeHelp'},
  {id:'cursor',provider:'cursor',name:'Cursor',auth:'client',metric:'subscription',help:'cursorHelp'},
  {id:'harness', provider:'deepseek-account', name:'DeepSeek Harness', auth:'desktop', metric:'balance'},
  {id:'deepseek', provider:'deepseek', name:'DeepSeek API', auth:'key', metric:'balance'},
  {id:'openrouter', provider:'openrouter', name:'OpenRouter', auth:'key', metric:'keyLimit', help:'openRouterHelp'},
  {id:'moonshotai-cn', provider:'moonshotai-cn', name:'Kimi API (China)', auth:'key', metric:'balance', help:'kimiChinaHelp'},
  {id:'moonshotai', provider:'moonshotai', name:'Kimi API (Global)', auth:'key', metric:'balance', help:'kimiGlobalHelp'},
  {id:'vercel', provider:'vercel', name:'Vercel AI Gateway', auth:'key', metric:'teamBalance', help:'gatewayHelp'},
  {id:'zen', provider:'opencode', name:'OpenCode Zen', auth:'key', metric:'connectionOnly'},
  {id:'openai-api', provider:'openai', name:'OpenAI API', auth:'key', metric:'connectionOnly'},
  {id:'anthropic', provider:'anthropic', name:'Anthropic', auth:'key', metric:'connectionOnly'},
  {id:'gemini', provider:'google', name:'Google Gemini', auth:'key', metric:'connectionOnly'},
  {id:'zhipuai-coding-plan', provider:'zhipuai-coding-plan', name:'Zhipu AI Coding Plan', auth:'key', metric:'subscription'},
  {id:'zai-coding-plan', provider:'zai-coding-plan', name:'Z.AI Coding Plan', auth:'key', metric:'subscription'},
  {id:'qwen-cn', provider:'alibaba-cn', name:'Qwen DashScope (Beijing)', auth:'key', metric:'connectionOnly'},
  {id:'qwen-sg', provider:'alibaba', name:'Qwen DashScope (Singapore)', auth:'key', metric:'connectionOnly'},
  {id:'minimax-cn-coding-plan', provider:'minimax-cn-coding-plan', name:'MiniMax M Plan (CN)', auth:'key', metric:'subscription'},
  {id:'minimax-coding-plan', provider:'minimax-coding-plan', name:'MiniMax M Plan (Global)', auth:'key', metric:'subscription'},
  {id:'minimax-cn', provider:'minimax-cn', name:'MiniMax API (CN)', auth:'key', metric:'connectionOnly'},
  {id:'minimax', provider:'minimax', name:'MiniMax API (Global)', auth:'key', metric:'connectionOnly'}
] as const

// Directory entries are informational until an explicit monitor exists.
const suggestions = new Map([
  ['zhipuai','Zhipu AI'], ['zai','Z.AI'], ['mistral','Mistral'], ['xai','xAI'], ['groq','Groq']
])

export type Monitor = typeof monitors[number]
export type ModelRef = {provider:string, model?:string}
export type Source = "configuration"|"history"|"plugin"
export type Discovery = {history:ModelRef[], configuration:ModelRef[], plugin:ModelRef[], warnings:string[]}

export type Model={
  id:string,name?:string,reasoning?:boolean,tool_call?:boolean,
  limit:{context?:number,output?:number},cost:{input?:number,output?:number,cache_read?:number,cache_write?:number},
  modalities:{input?:string[],output?:string[]}
}
export type ProviderModels=Record<string,{id:string,name?:string,models:Record<string,Model>}>
export type Catalog={at:number,providers:ProviderModels}
export type ListedModel={id:string,info?:Model,sources:Set<Source>,visible?:boolean}
type Entry={
  provider:string,monitor?:Monitor,models:Map<string,ListedModel>,sources:Set<Source>,
  online:boolean,onlineName?:string
}

export function directory(data:Discovery,providers:ProviderModels={},retained:string[]=[]){
  const entries=new Map<string,Entry>()
  function entry(provider:string){
    if(!entries.has(provider))entries.set(provider,{provider,models:new Map(),sources:new Set(),online:false})
    return entries.get(provider)!
  }
  for(const monitor of monitors)entry(monitor.provider)
  for(const provider of retained)entry(provider)
  for(const source of ['configuration','plugin','history'] as const){
    for(const item of data[source]){
      const provider=item?.provider
      if(typeof provider!=='string'||!provider.trim())continue
      const local=entry(provider)
      local.sources.add(source)
      const id=item.model
      if(typeof id!=='string'||!id.trim())continue
      if(!local.models.has(id))local.models.set(id,{id,sources:new Set()})
      local.models.get(id)!.sources.add(source)
    }
  }
  for(const p of Object.values(providers)){
    const remote=entry(p.id)
    remote.online=true
    remote.onlineName=p.name
    for(const info of Object.values(p.models)){
      const sources=remote.models.get(info.id)?.sources??new Set<Source>()
      remote.models.set(info.id,{id:info.id,info,sources})
    }
  }
  for(const id of suggestions.keys())entry(id)
  // Codex and OpenAI API share catalog evidence, never credentials or readings.
  return Array.from(entries.values()).flatMap(e=>{
    const accounts:(Monitor|undefined)[]=monitors.filter(m=>m.provider===e.provider)
    if(!accounts.length)accounts.push(undefined)
    return accounts.map(monitor=>({
      ...e,monitor,uid:monitor?'monitor:'+monitor.id:'provider:'+e.provider,
      name:monitor?.name||suggestions.get(e.provider)||e.onlineName||e.provider
    }))
  })
}

export function matchesModel(model:ListedModel,query:string){
  return model.id.toLowerCase().includes(query)||!!model.info?.name?.toLowerCase().includes(query)
}

// Keep key-specific visibility out of the shared directory and local filters.
export function accountModels(directory:Map<string,ListedModel>,ids?:string[]){
  if(!ids?.length)return directory
  const models=new Map<string,ListedModel>()
  for(const id of ids)models.set(id,{id,sources:new Set(),...directory.get(id),visible:true})
  for(const [id,model] of directory)if(!models.has(id))models.set(id,model)
  return models
}

export function isDashScope(id:unknown):id is 'qwen-cn'|'qwen-sg'{
  return id==='qwen-cn'||id==='qwen-sg'
}

export function workspaceId(value:unknown):value is string{
  return typeof value==='string'&&/^llm-[a-z0-9]{1,59}$/.test(value)
}

export function matchesProvider(entry:Entry & {name:string},query:string){
  // Recognize the Chinese Qwen, Tongyi and Bailian names in either interface language.
  if(isDashScope(entry.monitor?.id)&&['qwen','dashscope','bailian','aliyun','\u901a\u4e49\u5343\u95ee','\u767e\u70bc'].some(alias=>alias.includes(query)))return true
  return [entry.provider,entry.name,entry.onlineName].some(value=>value?.toLowerCase().includes(query))
}

export function connectionState(monitor:Monitor|undefined, saved:boolean, meter:any){
  if(!monitor)return 'detectedOnly'
  if(monitor.auth==='client'&&!meter)return 'providerDirectory'
  if(monitor.auth==='client'&&meter.notice)return 'detectedOnly'
  if(monitor.auth==='key'&&!saved)return 'canConnect'
  if(meter?.error&&meter.error!=='noKey')return 'checkFailed'
  if(!meter?.error&&meter?.rows?.length)return 'connected'
  return 'pendingCheck'
}

export function keyChange(input:unknown){
  if(!input||typeof input!=='object')return
  const {id,key,remove}=input as Record<string,unknown>
  const monitor=monitors.find(m=>m.id===id&&m.auth==='key')
  if(!monitor)return
  if(remove===true&&key===undefined)return {id:monitor.id,remove:true as const}
  if(remove!==undefined||typeof key!=='string'||!/^[!-~]{1,4096}$/.test(key.trim()))return
  if(isDashScope(id)){
    const workspace=(input as Record<string,unknown>).workspace
    if(!workspaceId(workspace)||key.trim().startsWith('sk-sp-'))return
    return {id,key:key.trim(),workspace}
  }
  return {id:monitor.id,key:key.trim()}
}
