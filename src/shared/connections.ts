// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const codexSetupUrl='https://developers.openai.com/codex/cli'
export const museSubscriptionsUrl='https://dev.meta.ai/docs/muse-code/subscriptions'

// Only open fixed vendor documentation from account setup.
export const clientGuides:Partial<Record<Monitor['id'],string>>={
  grok:'https://docs.grok.com/build/agents-window/help/getting-started/install',
  'meta-muse':'https://dev.meta.ai/docs/muse-code',
  antigravity:'https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli',
  'antigravity-credits':'https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli',
  aihubmix:'https://docs.aihubmix.com/en/api/aihubmix-cli'
}

// Only these monitors can query accounts. Discovered IDs never select a URL or key file.
export const monitors = [
  {id:'go', provider:'opencode-go', name:'OpenCode Go', auth:'key', metric:'subscription'},
  {id:'codex', provider:'openai', name:'Codex', auth:'cli', metric:'subscription'},
  {id:'claude-code',provider:'claude-code',name:'Claude Code',auth:'client',metric:'subscription',help:'claudeHelp'},
  {id:'copilot',provider:'github-copilot',name:'GitHub Copilot',auth:'client',metric:'subscription',help:'copilotHelp'},
  {id:'kimi-code',provider:'kimi-for-coding',name:'Kimi Code',auth:'client',metric:'subscription',help:'kimiCodeHelp'},
  {id:'cursor',provider:'cursor',name:'Cursor',auth:'client',metric:'subscription',help:'cursorHelp'},
  {id:'grok',provider:'xai',name:'Grok Build (shared)',auth:'client',metric:'subscription',optIn:true},
  {id:'muse-app',provider:'muse.ai',name:'Meta Muse App',auth:'client',metric:'subscription',sessionOnly:true,rememberSession:true},
  {id:'meta-muse',provider:'meta-muse',name:'Meta Muse Code',auth:'client',metric:'subscription',optIn:true},
  {id:'trae-cn',provider:'trae',name:'TRAE China',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'antigravity',provider:'google-antigravity',name:'Google Antigravity',auth:'client',metric:'subscription',optIn:true},
  {id:'bailian',provider:'alibaba-cn',name:'Bailian Coding Plan (CN)',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'ark-coding-plan',provider:'volcengine',name:'Volcengine Ark Coding Plan',auth:'client',metric:'subscription',optIn:true},
  {id:'kiro',provider:'kiro',name:'Kiro',auth:'client',metric:'subscription',optIn:true},
  {id:'windsurf',provider:'windsurf',name:'Windsurf',auth:'client',metric:'subscription',optIn:true},
  {id:'mimo-plan',provider:'xiaomi',name:'Xiaomi MiMo Token Plan',auth:'key',metric:'subscription',desktop:true},
  {id:'mimo',provider:'xiaomi',name:'Xiaomi MiMo API',auth:'key',metric:'balance',desktop:true},
  {id:'tokenhub',provider:'tencent',name:'Tencent TokenHub Personal',auth:'client',metric:'subscription',optIn:true},
  {id:'tokenhub-hunyuan',provider:'tencent',name:'Tencent TokenHub Hunyuan',auth:'client',metric:'subscription',optIn:true},
  {id:'poe',provider:'poe',name:'Poe',auth:'key',metric:'balance',desktop:true},
  {id:'huggingface',provider:'huggingface',name:'Hugging Face',auth:'key',metric:'balance',desktop:true},
  {id:'huggingface-org',provider:'huggingface',name:'Hugging Face Organization',auth:'key',metric:'balance',desktop:true},
  {id:'synthetic',provider:'synthetic',name:'Synthetic',auth:'key',metric:'subscription',desktop:true},
  {id:'novita',provider:'novita-ai',name:'Novita AI',auth:'key',metric:'balance',desktop:true},
  {id:'fal',provider:'fal',name:'fal.ai',auth:'key',metric:'balance',desktop:true},
  {id:'antigravity-credits',provider:'google-antigravity',name:'Antigravity Model Credits',auth:'client',metric:'balance',optIn:true},
  {id:'ollama-cloud',provider:'ollama',name:'Ollama Cloud',auth:'key',metric:'subscription',desktop:true},
  {id:'venice',provider:'venice',name:'Venice AI',auth:'key',metric:'balance',desktop:true},
  {id:'aihubmix',provider:'aihubmix',name:'AIHubMix',auth:'client',metric:'balance',optIn:true},
  {id:'qoder',provider:'qoder',name:'Qoder Global',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'qoder-cn',provider:'qoder',name:'Qoder China',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'stepfun',provider:'stepfun',name:'StepFun Step Plan (CN)',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'doubao',provider:'doubao',name:'Doubao Membership',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'workbuddy',provider:'codebuddy',name:'WorkBuddy / CodeBuddy',auth:'client',metric:'subscription',sessionOnly:true},
  {id:'xai',provider:'xai',name:'xAI API prepaid',auth:'key',metric:'teamBalance'},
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
export type OptionalClient=Extract<Monitor,{optIn:true}>['id']
export type SessionClient=Extract<Monitor,{sessionOnly:true}>['id']
// App names are search and installation hints only. No name selects a
// launcher, account, region or source of credentials.
export const desktopApps:Partial<Record<Monitor['id'],string[]>>={
  codex:['ChatGPT','Codex'],'claude-code':['Claude','Claude Desktop'],
  grok:['Grok Build','Grok','Grok Bot'],'muse-app':['Muse','Muse App'],'meta-muse':['Muse Code'],
  antigravity:['Antigravity','Antigravity IDE'],cursor:['Cursor'],harness:['DeepSeek Harness'],
  kiro:['Kiro','Kiro CLI'],windsurf:['Devin','Windsurf'],'kimi-code':['Kimi','Kimi Code'],
  'trae-cn':['TRAE CN','TRAE China'],qoder:['Qoder'],'qoder-cn':['Qoder CN'],
  workbuddy:['WorkBuddy','CodeBuddy'],doubao:['Doubao','\u8c46\u5305'],stepfun:['StepFun']
}
export function desktopOnly(id:string){
  return id==='xai'||monitors.some(m=>m.id===id&&('desktop' in m||'optIn' in m||'sessionOnly' in m))
}

// A desktop billing reading must still be valid when displayed, including after a failed dashboard poll.
export function currentReading(m:any,now=Date.now()){
  const open=(deadline:unknown)=>deadline==null||typeof deadline==='number'&&Number.isFinite(deadline)&&deadline>now
  if(!m||m.error||m.notice||!Number.isSafeInteger(m.at)||m.at>now||now-m.at>=60000||
    !open(m.expires)||!open(m.refill)||!Array.isArray(m.rows)||!m.rows.length)return false
  // Zero capacity has an absolute balance but no meaningful percentage.
  const zero=m.id==='ollama-cloud'&&m.includedUSD===0&&m.allowanceUSD===0||
    m.id==='trae-cn'&&m.creditsLeft===0&&m.creditsTotal===0
  return m.rows.every((r:any)=>r&&open(r.reset)&&(Number.isFinite(r.value)||zero&&r.value===null))
}

// A confirmed Muse response can include a catalog even without a quota.
// Never run a client for a directory suggestion, stale login or disabled pool.
export type CatalogClient='codex'|'copilot'|'grok'|'meta-muse'
export function canListClient(id:unknown,meter:any,enabled:boolean,now=Date.now()):id is CatalogClient{
  if(id!=='codex'&&id!=='copilot'&&(!(id==='grok'||id==='meta-muse')||!enabled))return false
  if(meter?.id!==id||!Number.isSafeInteger(meter.at)||meter.at>now||now-meter.at>=60000)return false
  if(id==='meta-muse'&&meter.error==='museNoAllowance')return !meter.usageFailed
  // Codex reports Unix seconds. Copilot uses null for unlimited entitlements.
  if(id==='copilot'||id==='codex'){
    if(meter.error||meter.notice||!Array.isArray(meter.rows)||!meter.rows.length)return false
    return meter.rows.every((r:any)=>{
      if(!r||!(Number.isFinite(r.value)||id==='copilot'&&r.value===null))return false
      return r.reset==null||Number.isSafeInteger(r.reset)&&(id==='codex'&&r.reset<1e11?r.reset*1000:r.reset)>now
    })
  }
  return currentReading(meter,now)
}

export function xaiKey(key:string){
  return /^xai-[a-zA-Z0-9_-]{16,256}$/.test(key)
}

export type ModelRef = {provider:string, model?:string}
export type Source = "configuration"|"history"|"plugin"|"clientListing"
export type Installations=Record<string,{app?:boolean,cli?:boolean,release?:string}>
export type Discovery = {installations?:Installations,history:ModelRef[], configuration:ModelRef[], plugin:ModelRef[], warnings:string[]}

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

export function directory(data:Discovery,providers:ProviderModels={},retained:string[]=[],registry:readonly Monitor[]=monitors){
  const entries=new Map<string,Entry>()
  function entry(provider:string){
    if(!entries.has(provider))entries.set(provider,{provider,models:new Map(),sources:new Set(),online:false})
    return entries.get(provider)!
  }
  for(const monitor of registry)entry(monitor.provider)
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
    const accounts:(Monitor|undefined)[]=registry.filter(m=>m.provider===e.provider)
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

// Keep client catalogs separate from other accounts sharing a provider ID.
export function clientListings(directory:Map<string,ListedModel>,ids:string[]){
  const models=new Map<string,ListedModel>()
  for(const id of ids){
    const entry=directory.get(id)
    models.set(id,{id,info:entry?.info,sources:new Set<Source>(entry?.sources).add('clientListing')})
  }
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
  if(entry.monitor&&matchesClient(entry.monitor,query))return true
  // Recognize Chinese product names for the desktop connections.
  const aliases:Record<string,string[]>={
    doubao:['\u8c46\u5305'],xiaomi:['\u5c0f\u7c73'],tencent:['\u817e\u8baf','\u6df7\u5143'],
    'google-antigravity':['\u53cd\u91cd\u529b'],stepfun:['\u9636\u8dc3\u661f\u8fb0']
  }
  if(Object.hasOwn(aliases,entry.provider)&&aliases[entry.provider].some(s=>s.includes(query)))return true
  if(entry.monitor?.id==='windsurf'&&'devin desktop'.includes(query))return true
  if(entry.monitor?.id==='grok'&&'supergrok'.includes(query))return true
  // Recognize the Chinese name for Volcengine Ark.
  if(entry.monitor?.id==='ark-coding-plan'&&'\u706b\u5c71\u65b9\u821f'.includes(query))return true
  // Recognize the Chinese Qwen, Tongyi and Bailian names in either interface language.
  if(entry.monitor?.id==='bailian'&&['aliyun','\u767e\u70bc'].some(alias=>alias.includes(query)))return true
  if(isDashScope(entry.monitor?.id)&&['qwen','dashscope','bailian','aliyun','\u901a\u4e49\u5343\u95ee','\u767e\u70bc'].some(alias=>alias.includes(query)))return true
  return [entry.provider,entry.name,entry.onlineName].some(value=>value?.toLowerCase().includes(query))
}

export function matchesClient(monitor:Monitor,query:string){
  const id=monitor.id==='antigravity-credits'?'antigravity':monitor.id
  if(id==='muse-app'&&monitor.provider.includes(query))return true
  return [monitor.name,monitor.id,...desktopApps[id]??[]].some(name=>name.toLowerCase().includes(query))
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

export function hubOrganization(value:unknown):value is string{
  return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(value)
}

export function validProviderKey(id:unknown,key:string){
  if(id==='mimo-plan')return /^tp-[!-~]+$/.test(key)
  if(id==='mimo')return /^sk-[!-~]+$/.test(key)
  if(id==='huggingface'||id==='huggingface-org')return /^hf_[a-zA-Z0-9]+$/.test(key)
  if(id==='venice')return /^VENICE_INFERENCE_KEY_[!-~]+$/.test(key)
  return true
}

export function keyChange(input:unknown){
  if(!input||typeof input!=='object')return
  const {id,key,remove}=input as Record<string,unknown>
  const monitor=monitors.find(m=>m.id===id&&m.auth==='key')
  if(!monitor||monitor.auth!=='key')return
  if(remove===true&&key===undefined)return {id:monitor.id,remove:true as const}
  if(remove!==undefined||typeof key!=='string'||!/^[!-~]{1,4096}$/.test(key.trim()))return
  if(!validProviderKey(id,key.trim()))return
  if(id==='xai'&&!xaiKey(key.trim()))return
  if(id==='huggingface-org'){
    const workspace=(input as Record<string,unknown>).workspace
    if(!hubOrganization(workspace))return
    return {id:monitor.id,key:key.trim(),workspace}
  }
  if(isDashScope(id)){
    const workspace=(input as Record<string,unknown>).workspace
    if(!workspaceId(workspace)||key.trim().startsWith('sk-sp-'))return
    return {id,key:key.trim(),workspace}
  }
  return {id:monitor.id,key:key.trim()}
}
