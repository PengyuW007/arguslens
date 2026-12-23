// Only these monitors can query accounts. Discovered IDs never select a URL or key file.
export const monitors = [
  {id:'go', provider:'opencode-go', name:'OpenCode Go', auth:'key', metric:'subscription'},
  {id:'codex', provider:'openai', name:'Codex', auth:'cli', metric:'subscription'},
  {id:'deepseek', provider:'deepseek', name:'DeepSeek API', auth:'key', metric:'balance'},
  {id:'openrouter', provider:'openrouter', name:'OpenRouter', auth:'key', metric:'keyLimit', help:'openRouterHelp'},
  {id:'moonshotai-cn', provider:'moonshotai-cn', name:'Kimi API (China)', auth:'key', metric:'balance', help:'kimiChinaHelp'},
  {id:'moonshotai', provider:'moonshotai', name:'Kimi API (Global)', auth:'key', metric:'balance', help:'kimiGlobalHelp'},
  {id:'vercel', provider:'vercel', name:'Vercel AI Gateway', auth:'key', metric:'teamBalance', help:'gatewayHelp'}
] as const

// Directory entries are informational until an explicit monitor exists.
const suggestions = new Map([
  ['anthropic','Anthropic'], ['google','Google'],
  ['opencode','OpenCode'], ['mistral','Mistral'], ['xai','xAI'], ['groq','Groq']
])

export type Monitor = typeof monitors[number]
export type ModelRef = {provider:string, model?:string}
export type Source = "configuration"|"history"|"plugin"
export type Discovery = {history:ModelRef[], configuration:ModelRef[], plugin:ModelRef[], warnings:string[]}

export type Model={
  id:string,name?:string,reasoning?:boolean,tool_call?:boolean,
  limit:{context?:number,output?:number},cost:{input?:number,output?:number},
  modalities:{input?:string[],output?:string[]}
}
export type ProviderModels=Record<string,{id:string,name?:string,models:Record<string,Model>}>
export type Catalog={at:number,providers:ProviderModels}
export type ListedModel={id:string,info?:Model,sources:Set<Source>}
type Entry={
  provider:string,monitor?:Monitor,models:Map<string,ListedModel>,sources:Set<Source>,
  online:boolean,onlineName?:string
}

export function directory(data:Discovery,providers:ProviderModels={}){
  const entries=new Map<string,Entry>()
  function entry(provider:string){
    if(!entries.has(provider))entries.set(provider,{provider,models:new Map(),sources:new Set(),online:false})
    return entries.get(provider)!
  }
  for(const monitor of monitors)entry(monitor.provider).monitor=monitor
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
  return Array.from(entries.values(),e=>({
    ...e,name:e.monitor?.name||e.onlineName||suggestions.get(e.provider)||e.provider
  }))
}

export function matchesModel(model:ListedModel,query:string){
  return model.id.toLowerCase().includes(query)||!!model.info?.name?.toLowerCase().includes(query)
}

export function matchesProvider(entry:Entry & {name:string},query:string){
  return [entry.provider,entry.name,entry.onlineName].some(value=>value?.toLowerCase().includes(query))
}

export function connectionState(monitor:Monitor|undefined, saved:boolean, meter:any){
  if(!monitor)return 'detectedOnly'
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
  if(remove===undefined&&typeof key==='string'&&key.trim())return {id:monitor.id,key:key.trim()}
}
