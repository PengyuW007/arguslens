// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {monitors} from '../shared/connections.ts'

export const defaults={balance:true,reset:true,resetAmount:24,resetUnit:'hours' as 'minutes'|'hours',quota:true,percent:10,USD:5,CNY:30}
export type Options=typeof defaults
type QuotaWindow={
  period:'hours'|'daily'|'weekly'|'monthly'|'mcpQuota'|'premium_interactions'|'chat'|'completions'|'subscription'
  hours?:number
}
export type Alert={key:string,name:string,value:number} & (
  {kind:'balance',currency:'USD'|'CNY'} |
  (QuotaWindow & {kind:'quota',reset?:number}) |
  (QuotaWindow & {kind:'reset',reset:number})
)

export function preferences(raw:string|null){
  const input=JSON.parse(raw||'{}')
  const result={...defaults}
  for(const key of ['balance','reset','quota'] as const){
    if(typeof input?.[key]==='boolean')result[key]=input[key]
  }
  for(const unit of ['USD','CNY'] as const){
    if(Number.isFinite(input?.[unit])&&input[unit]>=0)result[unit]=input[unit]
  }
  if(Number.isInteger(input?.percent)&&input.percent>=0&&input.percent<100)result.percent=input.percent
  // Earlier desktop versions stored a single whole-hour value.
  const legacy=input?.resetAmount===undefined&&input?.resetUnit===undefined
  const amount=legacy?input?.resetHours:input?.resetAmount
  const unit=legacy?'hours':input?.resetUnit
  if(Number.isSafeInteger(amount)&&amount>0&&(unit==='minutes'||unit==='hours')){
    result.resetAmount=amount
    result.resetUnit=unit
  }
  return result
}

export function resetTimestamp(value:unknown){
  if(typeof value==='number'&&Number.isSafeInteger(value))return value<1e11?value*1000:value
  if(typeof value==='string'&&/^\d{4}-\d\d-\d\dT/.test(value))return Date.parse(value)
  return NaN
}

// Dismissed balances stay quiet across failed polls until a fresh recovery.
export function assess(meters:any[],options:Options,dismissed:Record<string,number>,now:number){
  const resetDeadline=now+options.resetAmount*(options.resetUnit==='minutes'?60000:3600000)
  const active=new Map<string,Alert>()
  const muted={...dismissed}
  for(const [key,until] of Object.entries(muted)){
    if(until<=now||!meters.some(m=>key.startsWith(m.id+':')&&m.error!=='noKey'))delete muted[key]
  }
  for(const meter of meters){
    const monitor=monitors.find(m=>m.id===meter.id)
    if(!monitor||meter.error||!Number.isSafeInteger(meter.at)||meter.at>now||now-meter.at>=60000)continue
    const {id,name,metric}=monitor
    function check(currency:unknown,raw:unknown){
      if(currency!=='USD'&&currency!=='CNY')return
      const value=typeof raw==='string'&&/^-?\d+(\.\d+)?$/.test(raw)?Number(raw):raw
      if(typeof value!=='number'||!Number.isFinite(value))return
      const key=id+':'+currency
      if(value>options[currency])delete muted[key]
      else if(options.balance&&!muted[key])active.set(key,{key,name,kind:'balance',currency,value})
    }
    if((meter.refill??Infinity)<=now||(meter.expires??Infinity)<=now)continue
    if(metric==='keyLimit'&&!meter.creditError)check('USD',meter.account?.balance)
    for(const row of meter.rows??[]){
      if(metric==='balance'||metric==='teamBalance')check(row.currency,row.value)
      if(metric!=='subscription'||!Number.isFinite(row.value)||row.value<0||row.value>100)continue
      const reset=resetTimestamp(row.reset)
      if(reset<=now)continue
      const period=['hours','daily','weekly','monthly','mcpQuota','premium_interactions','chat','completions'].includes(row.period)?row.period:'subscription'
      const hours=period==='hours'&&Number.isFinite(row.hours)?row.hours:undefined
      const scope=row.group?[row.group]:[]
      const key=[id,...scope,period,hours,reset].join(':')
      const quotaKey=[id,'quota',...scope,period,hours,Number.isFinite(reset)?reset:''].join(':')
      const details={name:row.group?name+' · '+row.group:name,period,hours,value:row.value}
      if(row.value>options.percent)delete muted[quotaKey]
      else if(options.quota&&!muted[quotaKey])active.set(quotaKey,{...details,kind:'quota',reset:Number.isFinite(reset)?reset:undefined,key:quotaKey})
      if(options.reset&&row.value<100&&reset<=resetDeadline&&!muted[key]){
        active.set(key,{...details,kind:'reset',reset,key})
      }
    }
  }
  return {alerts:[...active.values()],muted}
}
