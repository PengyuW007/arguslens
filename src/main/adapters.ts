// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {bailianPlan,grokPlan,antigravityPlan,arkPlan,kiroPlan,windsurfPlan} from './plan-readings.ts'
import {cursorPlan} from './cursor-reading.ts'
import {billingAdapters} from './provider-readings.ts'
import Big from 'big.js'
import type {Monitor} from '../shared/connections.ts'

function left(used:number){
  if(!Number.isFinite(used)||used<0||used>100)throw Error('Invalid usage')
  return 100-used
}
function subscription(rows:{value:number}[]){
  if(!rows.length)throw Error('Missing quota windows')
  return {rows,left:Math.min(...rows.map(row=>row.value))}
}

export class AccountError extends Error {
  code:'invalidKey'|'permissionDenied'|'tooManyChecks'|'invalidReading'|'checkKey'|'serviceUnavailable'
  constructor(code:AccountError['code']){
    super(code)
    this.code=code
  }
}

function amount(value:unknown,negative=false){
  if(typeof value!=='number'||!Number.isFinite(value)||(!negative&&value<0))throw new AccountError('invalidReading')
  return value
}

function gatewayAmount(value:unknown,allowDebt=false){
  if(typeof value!=='string'||!/^-?\d+(?:\.\d+)?$/.test(value))throw Error('Invalid credit amount')
  return amount(Number(value),allowDebt)
}

function kimi(response:any,currency:'CNY'|'USD'){
  if(response.code!==0||response.status!==true||response.error)throw Error('Balance unavailable')
  const {available_balance,cash_balance,voucher_balance}=response.data
  // Debt can leave vouchers available. The provider supplies the spendable amount.
  const value=amount(available_balance,true)
  return {rows:[{currency,value,cash:amount(cash_balance,true),voucher:amount(voucher_balance)}],left:value>0}
}

type Remaining={
  subscription:number|null
  accountLabel:null
  connectionOnly:null
  balance:boolean
  teamBalance:boolean
  keyLimit:boolean|null
}
export function credits(data:any){
  const purchased=amount(data.data.total_credits),spent=amount(data.data.total_usage)
  return {balance:Number((purchased-spent).toFixed(12)),spent}
}

function codingPlan(response:any){
  if(response.success===false||response.code!=null&&response.code!==200)throw new AccountError('invalidReading')
  const rows=[]
  for(const item of response.data.limits){
    const token=item.type==='TOKENS_LIMIT'
    const period=token&&item.unit===3&&item.number===5?'hours':
      token&&item.unit===6?'weekly':
      item.type==='TIME_LIMIT'&&item.unit===5&&item.number===1?'mcpQuota':null
    if(period)rows.push({period,hours:period==='hours'?5:undefined,value:left(item.percentage),
      reset:Number.isSafeInteger(item.nextResetTime)?item.nextResetTime:undefined})
  }
  return subscription(rows)
}

function miniMaxPlan(response:any){
  const code=response.base_resp.status_code
  if(code===1016)throw new AccountError('invalidKey')
  if(code===1003)throw new AccountError('permissionDenied')
  if(code!==0)throw new AccountError('invalidReading')
  const pool=response.model_remains.find((item:any)=>item.model_name==='general')
  const rows=['interval','weekly'].map(window=>{
    const status=pool['current_'+window+'_status']
    const used=pool['current_'+window+'_used_percent']
    const period=window==='interval'?{period:'hours',hours:5}:{period:'weekly'}
    if(status===3)return {...period,value:null}
    if(![1,2].includes(status)||typeof used!=='string'||!/^\d+(\.\d+)?%$/.test(used))throw new AccountError('invalidReading')
    const reset=pool[window==='interval'?'end_time':'weekly_end_time']
    return {...period,value:status===2?0:left(parseFloat(used)),
      reset:Number.isSafeInteger(reset)?reset:undefined}
  })
  const limits=rows.flatMap(row=>row.value===null?[]:[row.value])
  return {rows,left:limits.length?Math.min(...limits):null}
}

// A successful empty list verifies the endpoint, but promises no model access.
function models(ids:unknown[],partial=false){
  if(ids.length>5000)throw new AccountError('invalidReading')
  const names=new Set<string>()
  for(const id of ids){
    if(typeof id!=='string'||!id.trim()||id.length>512||/[\x00-\x1f\x7f]/.test(id))throw new AccountError('invalidReading')
    names.add(id)
  }
  return {left:null,rows:[{models:[...names],partial}]}
}
// DashScope reports ceilings per period. No remaining credit or usage is implied.
function dashScopeLimits(data:any){
  const {total,quotas}=data?.output??{}
  if(data?.success!==true||!Number.isSafeInteger(total)||!Array.isArray(quotas)||total<quotas.length||
     (total>0&&!quotas.length))throw new AccountError('invalidReading')
  const ids=quotas.map(item=>item.model)
  const result=models(ids,total>ids.length)
  if(result.rows[0].models.length!==ids.length)throw new AccountError('invalidReading')
  function rates(limit:any){
    if(limit===null)return []
    if(!limit||typeof limit!=='object'||Array.isArray(limit))throw new AccountError('invalidReading')
    const values=[]
    for(const name of ['request','usage']){
      const amount=limit[name+'_limit']
      const period=limit[name+'_limit_period']
      if(amount==null)continue
      if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(period)||period<=0)throw new AccountError('invalidReading')
      if(name==='usage'&&limit.usage_limit_field!=='total_tokens')continue
      values.push({amount,period,unit:name==='usage'?'tokens':'requests'})
    }
    return values
  }
  const limits=quotas.map(item=>({account:rates(item.model_limit),workspace:rates(item.workspace_limit)}))
  return {left:null,rows:[{...result.rows[0],limits}]}
}

function list(data:any){
  if(data.error||data.base_resp&&data.base_resp.status_code!==0)throw new AccountError('invalidReading')
  return models(data.data.map((m:any)=>m.id),!!(data.has_more||data.next_page))
}

type Adapter<M extends Monitor>={
  parse:(data:any)=>{rows:unknown[],left:Remaining[M['metric']]}
} & (M['auth'] extends 'key'?{url:string,header?:'fal'|'raw'|'anthropic'|'google'}:
  M['id'] extends 'kimi-code'?{cn:string,global:string}:
  M['auth'] extends 'client'?{client:M['id']}:
  M['auth'] extends 'desktop'?{profile:string,wallet:string}:{command:'codex'})

function windows(rows:{period:string,value:number|null,reset?:number,hours?:number}[]){
  if(!rows.length)throw new AccountError('invalidReading')
  const values=rows.flatMap(r=>r.value===null?[]:[r.value])
  return {rows,left:values.length?Math.min(...values):null}
}
function resetDate(value:unknown){
  if(value==null)return
  if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))throw new AccountError('invalidReading')
  return Date.parse(value)
}

// Each local monitor must supply a transport and a parser for its declared metric.
export const adapters={
  ...billingAdapters,
  go:{
    url:'https://opencode.ai/inference/go/v1/usage',
    parse(data){
      return subscription(['rolling','weekly','monthly'].map((period,i)=>{
        const v=data.usage[period]
        return {period:i===0?'hours':period,hours:i===0?5:undefined,
          value:v.status==='ok'?left(v.percent):0,reset:v.resetsAt,state:v.status}
      }))
    }
  },
  codex:{
    command:'codex',
    parse(data){
      const c=data.rateLimitsByLimitId?.codex||data.rateLimits
      if(c.limitId&&c.limitId!=='codex')throw Error('Unexpected quota account')
      return subscription([c.primary,c.secondary].filter(Boolean).map(v=>({
        period:v.windowDurationMins?'hours':'subscription',
        hours:v.windowDurationMins?v.windowDurationMins/60:undefined,
        value:c.rateLimitReachedType?0:left(v.usedPercent),reset:v.resetsAt,state:c.rateLimitReachedType
      })))
    }
  },
  bailian:{client:'bailian',parse:bailianPlan},
  grok:{client:'grok',parse:grokPlan},
  antigravity:{client:'antigravity',parse:antigravityPlan},
  'ark-coding-plan':{client:'ark-coding-plan',parse:arkPlan},
  kiro:{client:'kiro',parse:kiroPlan},
  windsurf:{client:'windsurf',parse:windsurfPlan},
  xai:{
    url:'https://management-api.x.ai/auth/management-keys/validation',
    parse(data){
      const cents=data?.total?.val
      if(data?.error||data?.success===false||typeof cents!=='string'||!/^-?\d{1,14}$/.test(cents))throw new AccountError('invalidReading')
      // The prepaid ledger records credit purchases as negative USD cents.
      const value=-Number(cents)/100||0
      return {rows:[{currency:'USD',value}],left:value>0}
    }
  },
  cursor:{client:'cursor',parse:cursorPlan},
  'claude-code':{
    client:'claude-code',
    parse(data){
      return windows(['five_hour','seven_day'].flatMap(key=>{
        const row=data?.[key]
        if(!row)return []
        const reset=row.resets_at
        if(reset!=null&&(!Number.isSafeInteger(reset)||reset<=0||reset>9999999999))throw Error()
        return [{period:key==='five_hour'?'hours':'weekly',hours:key==='five_hour'?5:undefined,
          value:left(row.used_percentage),reset:reset==null?undefined:reset*1000}]
      }))
    }
  },
  copilot:{
    client:'copilot',
    parse(data){
      return windows(['premium_interactions','chat','completions'].flatMap(period=>{
        const row=data?.quotaSnapshots?.[period]
        if(!row)return []
        if(typeof row.isUnlimitedEntitlement!=='boolean')throw Error()
        const value=row.isUnlimitedEntitlement?null:amount(row.remainingPercentage)
        if(value!==null&&value>100)throw Error()
        return [{period,value,reset:resetDate(row.resetDate)}]
      }))
    }
  },
  'kimi-code':{
    cn:'https://api.kimi.com/coding/v1',global:'https://api.kimi.ai/coding/v1',
    parse(data){
      const usage=data?.usages
      return windows(['limit_5h','limit_7d','limit_month_total'].flatMap((key,i)=>{
        const row=usage?.[key]
        if(!row)return []
        const ratio=row.used_ratio
        if(typeof ratio!=='number'&&!(typeof ratio==='string'&&/^\d+(?:\.\d+)?$/.test(ratio)))throw Error()
        return [{period:['hours','weekly','monthly'][i],hours:i===0?5:undefined,
          value:Number(left(Number(ratio)*100).toFixed(6)),reset:resetDate(row.reset_time)}]
      }))
    }
  },
  harness:{
    profile:'https://platform.deepseek.com/auth-api/v0/users/current',
    wallet:'https://platform.deepseek.com/api/v0/users/get_user_summary',
    parse(data){
      const wallets=new Map<string,{paid:Big,bonus:Big}>()
      function collect(items:unknown,kind:'paid'|'bonus'){
        if(!Array.isArray(items))throw new AccountError('invalidReading')
        for(const item of items){
          const {currency,balance}=item??{}
          if(!['USD','CNY'].includes(currency)||typeof balance!=='string'||balance.length>64||
            !/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,2})?$/i.test(balance))throw new AccountError('invalidReading')
          const wallet=wallets.get(currency)??{paid:new Big(0),bonus:new Big(0)}
          wallet[kind]=wallet[kind].plus(balance)
          wallets.set(currency,wallet)
        }
      }
      collect(data?.normal_wallets,'paid')
      collect(data?.bonus_wallets,'bonus')
      if(!wallets.size)throw new AccountError('invalidReading')
      const rows=Array.from(wallets,([currency,{paid,bonus}])=>({
        currency,value:paid.plus(bonus).toFixed(),paid:paid.toFixed(),bonus:bonus.toFixed()
      }))
      return {rows,left:rows.some(row=>Number(row.value)>0)}
    }
  },
  deepseek:{
    url:'https://api.deepseek.com/user/balance',
    parse(data){
      if(!Array.isArray(data.balance_infos)||data.balance_infos.some((row:any)=>
        ![row?.total_balance,row?.topped_up_balance??'0',row?.granted_balance??'0'].every(value=>
          typeof value==='string'&&/^-?\d{1,18}(?:\.\d{1,18})?$/.test(value))))throw new AccountError('invalidReading')
      const rows=data.balance_infos.map((v:any)=>({
        currency:v.currency,value:v.total_balance,paid:v.topped_up_balance,bonus:v.granted_balance
      }))
      if(!rows.length)throw Error('Missing balances')
      return {rows,left:rows.some((v:any)=>Number(v.value)>0)}
    }
  },
  openrouter:{
    url:'https://openrouter.ai/api/v1/key',
    parse(response){
      if(response.error)throw Error('Key information unavailable')
      const {limit,limit_remaining,limit_reset,usage}=response.data
      const spent=amount(usage)
      const optional=(v:unknown)=>v==null?undefined:amount(v)
      const {usage_daily,usage_weekly,usage_monthly,effective_budget,free_model_daily_requests}=response.data
      const details={daily:optional(usage_daily),weekly:optional(usage_weekly),monthly:optional(usage_monthly),
        effective:optional(effective_budget?.remaining_usd),freeRequests:optional(free_model_daily_requests?.remaining)}
      if(limit===null&&limit_remaining===null){
        return {rows:[{currency:'USD',value:null,spent,...details}],left:null}
      }
      // All-time spend may span multiple cap windows. Never subtract it from the cap.
      const value=amount(limit_remaining)
      const cap=amount(limit)
      if(value>cap||![null,'daily','weekly','monthly'].includes(limit_reset))throw Error('Invalid key limit')
      return {rows:[{currency:'USD',value,cap,window:limit_reset??'allTime',spent,...details}],left:value>0}
    }
  },
  'moonshotai-cn':{
    url:'https://api.moonshot.cn/v1/users/me/balance',
    parse:data=>kimi(data,'CNY')
  },
  moonshotai:{
    url:'https://api.moonshot.ai/v1/users/me/balance',
    parse:data=>kimi(data,'USD')
  },
  vercel:{
    url:'https://ai-gateway.vercel.sh/v1/credits',
    parse(data){
      if(data.error)throw Error('Team credits unavailable')
      const value=gatewayAmount(data.balance,true)
      return {rows:[{currency:'USD',value,spent:gatewayAmount(data.total_used)}],left:value>0}
    }
  },
  zen:{
    url:'https://opencode.ai/console/api/v1/models',
    parse({opencode}:any){
      if(opencode.id!=='opencode'||!opencode.models||Array.isArray(opencode.models)||typeof opencode.models!=='object')throw new AccountError('invalidReading')
      return models(Object.keys(opencode.models).map(id=>opencode.models[id]?.id===id?id:null))
    }
  },
  'openai-api':{url:'https://api.openai.com/v1/models',parse:list},
  anthropic:{url:'https://api.anthropic.com/v1/models?limit=1000',header:'anthropic',parse:list},
  gemini:{
    url:'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',header:'google',
    parse(data){
      return models(data.models.map((m:any)=>m.name?.startsWith('models/')?m.name.slice(7):null),!!data.nextPageToken)
    }
  },
  'zhipuai-coding-plan':{url:'https://open.bigmodel.cn/api/monitor/usage/quota/limit',header:'raw',parse:codingPlan},
  'zai-coding-plan':{url:'https://api.z.ai/api/monitor/usage/quota/limit',header:'raw',parse:codingPlan},
  'minimax-cn-coding-plan':{url:'https://api.minimax.cn/backend/account/token_plan/remains_percent',parse:miniMaxPlan},
  'minimax-coding-plan':{url:'https://api.minimax.io/backend/account/token_plan/remains_percent',parse:miniMaxPlan},
  'qwen-cn':{url:'https://{workspace}.cn-beijing.maas.aliyuncs.com/api/v1/models/limits',parse:dashScopeLimits},
  'qwen-sg':{url:'https://{workspace}.ap-southeast-1.maas.aliyuncs.com/api/v1/models/limits',parse:dashScopeLimits},
  'minimax-cn':{url:'https://api.minimax.cn/v1/models',parse:list},
  minimax:{url:'https://api.minimax.io/v1/models',parse:list}
} satisfies {[M in Monitor as M['id']]:Adapter<M>}

export function meter(id:Monitor['id'],data:unknown){
  if(!Object.hasOwn(adapters,id))throw Error('Unknown monitor')
  if(!data||typeof data!=='object'||'success' in data&&data.success===false||
    'error' in data&&(data.error||Object.hasOwn(billingAdapters,id)&&data.error!=null))
    throw new AccountError('invalidReading')
  return adapters[id].parse(data)
}
