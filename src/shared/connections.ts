// Only these monitors can query accounts. Discovered IDs never select a URL or key file.
export const monitors = [
  {id:'go', provider:'opencode-go', name:'OpenCode Go', auth:'key', metric:'subscription'},
  {id:'codex', provider:'openai', name:'Codex', auth:'cli', metric:'subscription'},
  {id:'deepseek', provider:'deepseek', name:'DeepSeek API', auth:'key', metric:'balance'}
] as const

// Directory entries are informational until an explicit monitor exists.
export const catalog = new Map([
  ['anthropic','Anthropic'], ['google','Google'], ['openrouter','OpenRouter'],
  ['opencode','OpenCode'], ['mistral','Mistral'], ['xai','xAI'], ['groq','Groq']
])

export type Monitor = typeof monitors[number]
export type ModelRef = {provider:string, model?:string}
export type Source = "configuration"|"history"|"plugin"
export type Discovery = {history:ModelRef[], configuration:ModelRef[], plugin:ModelRef[], warnings:string[]}

export function directory(data:Discovery) {
  const entries = new Map<string, {provider:string, monitor?:Monitor, models:Set<string>, sources:Set<Source>}>()
  for(const monitor of monitors){
    entries.set(monitor.provider,{provider:monitor.provider, monitor, models:new Set(), sources:new Set()})
  }
  for(const source of ['configuration','plugin','history'] as const){
    for(const item of data[source]){
      const provider=item?.provider
      if(typeof provider!=='string'||!provider.trim())continue
      if(!entries.has(provider))entries.set(provider,{provider,models:new Set(),sources:new Set()})
      const entry=entries.get(provider)!
      entry.sources.add(source)
      if(typeof item.model==='string'&&item.model.trim())entry.models.add(item.model)
    }
  }
  for(const provider of catalog.keys()){
    if(!entries.has(provider))entries.set(provider,{provider,models:new Set(),sources:new Set()})
  }
  return Array.from(entries.values())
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
