// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Pure decisions. The only eligible accounts are subscriptions and a verified free model.
export const GO='opencode-go', CODEX='openai', FREE='opencode'
export const FLASH='deepseek-v4.1-flash',LUNA='gpt-6-luna',PREVIOUS='gpt-5.6-luna',PICKLE='big-pickle'
export const routingModels={[GO]:[FLASH,LUNA],[CODEX]:[LUNA,PREVIOUS],[FREE]:[PICKLE]}
export const tiers=['low','medium','high','xhigh']
const levels={'go-dev':1,'go-expert':2,'go-deep':3,'explore':0,'general':1}
export function difficulty(text='',agent='go-auto'){
  const t=String(text).toLowerCase()
  if(agent==='explore')return 0
  const floor=levels[agent]??0
  // Preserve Chinese prompt matching alongside English keywords in each tier.
  const critical=/\u5206\u5e03\u5f0f|\u4e00\u81f4\u6027\u534f\u8bae|\u65e0\u505c\u673a|\u8de8\u670d\u52a1|\u8de8\u4ed3\u5e93|\u7cfb\u7edf\u7ea7\u91cd\u6784|\u5168\u91cf\u8fc1\u79fb|distributed system|zero.downtime|cross.service|cross.repo|consensus/.test(t)
  const hard=/\u67b6\u6784|\u5e76\u53d1|\u6b7b\u9501|\u5b89\u5168\u5ba1\u67e5|\u6027\u80fd\u74f6\u9888|\u6570\u636e\u5e93\u8fc1\u79fb|\u6743\u9650\u8bbe\u8ba1|\u8de8\u6a21\u5757|\u91cd\u6784|\u6839\u56e0|\u7ebf\u4e0a\u6545\u969c|\u5185\u5b58\u6cc4\u6f0f|\u56de\u6eda|\u751f\u4ea7\u73af\u5883|race condition|architecture|refactor|migration|deadlock|root cause|incident|memory leak|concurren/.test(t)
  const routine=/\u5b9e\u73b0|\u4fee\u590d|\u589e\u52a0|\u65b0\u589e|\u6539\u9020|\u5f00\u53d1|\u8c03\u8bd5|\u5199.*\u6d4b\u8bd5|\u7f16\u5199|\u4f18\u5316|\u96c6\u6210|\u96c6\u6210\u6d4b\u8bd5|debug|implement|fix |build |write |add |bug|unit test/.test(t)
  const easy=/\u7ffb\u8bd1|\u89e3\u91ca|\u67e5\u627e|\u5217\u51fa|\u603b\u7ed3|\u53ea\u8bfb|\u53ea\u67e5\u8be2|\u67e5\u770b|git status|translate|summarize|explain|locate/.test(t)
  const tier=critical||hard&&t.length>1500?3:hard?2:routine||t.length>500?1:easy||t.length<70?0:1
  return Math.max(floor,tier)
}
export function zero(m){
  const c=m.cost
  return Array.isArray(c)&&c.length>0&&c.every(t=>t.input===0&&t.output===0&&
    (t.cache?.read??0)===0&&(t.cache?.write??0)===0&&(t.reasoning??0)===0)
}
// OpenCode 2.4.4 clears the price tiers for models covered by ChatGPT.
export function codexPricing(m){
  if(m.providerID!==CODEX)return false
  if(zero(m))return true
  return Array.isArray(m.cost)&&m.cost.length===0&&m.enabled===true&&m.type==='chat'&&
    m.modelID===m.id&&m.package==='@opencode/ai/providers/openai/responses'&&
    m.settings?.baseURL==='https://chatgpt.com/backend-api/codex'
}
export function trusted(m){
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
function enough(n){return typeof n==='number'&&n>0&&n<=100}
export function choose({tier,models,go,codex,oauth,allowFree,blocked=[]}){
  function match(providerID,id,variant){
    const m=models.find(x=>x.id===id&&x.providerID===providerID)
    if(!m||m.enabled===false||m.type&&m.type!=='chat'||blocked.includes(providerID))return
    if(providerID===FREE&&!zero(m))return
    if(providerID===CODEX&&(!oauth||!codexPricing(m)))return
    const out={providerID,id}
    if(variant){
      const choices=(m.variants||[]).map(x=>typeof x==='string'?x:x.id)
      const found=[variant,'high','medium','low'].find(x=>choices.includes(x))
      if(!found)return
      out.variant=found
    }
    return out
  }
  let model
  if(enough(go)){
    // Conserve the last 10% of any window without demoting expert work to Flash.
    const e=tiers[go<=10?Math.max(0,tier-1):tier]
    const flash=()=>match(GO,FLASH,tier>1?'high':'low')
    const luna=()=>match(GO,LUNA,e)
    model=(tier===0||go<=10&&tier===1?flash()||luna():luna()||flash())
    if(model)return {model,reason:go<=10?'go-save':'go'}
  }
  if(enough(codex)&&oauth){
    const e=tiers[codex<=10?Math.max(0,tier-1):tier]
    model=match(CODEX,LUNA,e)||match(CODEX,PREVIOUS,e)
    if(model)return {model,reason:codex<=10?'codex-save':'codex'}
  }
  if(allowFree){
    model=match(FREE,PICKLE)
    if(model)return {model,reason:'free'}
  }
  return {reason:'stop'}
}
export function quotaError(error){
  const code=error?.status
  return [402,429].includes(code)||error?.type==='provider.rate-limit'||
    ((code===403||!code)&&/quota exceeded|usage limit|rate limit reached|insufficient_quota/i.test(error?.message||''))
}
export function fresh(meter,now=Date.now()){
  return meter&&Number.isFinite(meter.at)&&now>=meter.at&&now-meter.at<60000?meter.left:null
}
