// Pure decisions. The only eligible accounts are subscriptions and a verified free model.
export const GO='opencode-go', CODEX='openai', FREE='opencode'
export const tiers=['low','medium','high','xhigh']
const levels={'go-dev':1,'go-expert':2,'go-deep':3,'explore':0,'general':1}
export function difficulty(text='',agent='go-auto'){
  const t=String(text).toLowerCase()
  if(agent==='explore')return 0
  const floor=levels[agent]??0
  const critical=/分布式|一致性协议|无停机|跨服务|跨仓库|系统级重构|全量迁移|distributed system|zero.downtime|cross.service|cross.repo|consensus/.test(t)
  const hard=/架构|并发|死锁|安全审查|性能瓶颈|数据库迁移|权限设计|跨模块|重构|根因|线上故障|内存泄漏|回滚|生产环境|race condition|architecture|refactor|migration|deadlock|root cause|incident|memory leak|concurren/.test(t)
  const routine=/实现|修复|增加|新增|改造|开发|调试|写.*测试|编写|优化|集成|集成测试|debug|implement|fix |build |write |add |bug|unit test/.test(t)
  const easy=/翻译|解释|查找|列出|总结|只读|只查询|查看|git status|translate|summarize|explain|locate/.test(t)
  const tier=critical||hard&&t.length>1500?3:hard?2:routine||t.length>500?1:easy||t.length<70?0:1
  return Math.max(floor,tier)
}
export function zero(m){
  const c=m.cost
  return Array.isArray(c)&&c.length>0&&c.every(t=>t.input===0&&t.output===0&&
    (t.cache?.read??0)===0&&(t.cache?.write??0)===0&&(t.reasoning??0)===0)
}
function enough(n){return typeof n==='number'&&n>0&&n<=100}
export function choose({tier,models,go,codex,oauth,allowFree,blocked=[]}){
  function match(providerID,id,variant){
    const m=models.find(x=>x.id===id&&x.providerID===providerID)
    if(!m||m.enabled===false||m.type&&m.type!=='chat'||blocked.includes(providerID))return
    if(providerID===FREE&&!zero(m))return
    if(providerID===CODEX&&(!oauth||!zero(m)))return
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
    const flash=()=>match(GO,'deepseek-v4.1-flash',tier>1?'high':'low')
    const luna=()=>match(GO,'gpt-6-luna',e)
    model=(tier===0||go<=10&&tier===1?flash()||luna():luna()||flash())
    if(model)return {model,reason:go<=10?'go-save':'go'}
  }
  if(enough(codex)&&oauth){
    const e=tiers[codex<=10?Math.max(0,tier-1):tier]
    model=match(CODEX,'gpt-6-luna',e)||match(CODEX,'gpt-5.6-luna',e)
    if(model)return {model,reason:codex<=10?'codex-save':'codex'}
  }
  if(allowFree){
    model=match(FREE,'big-pickle')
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
