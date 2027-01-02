// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import Big from 'big.js'

function numeric(raw:unknown,signed=false){
  const n=typeof raw==='string'&&/^-?\d{1,15}(?:\.\d{1,12})?$/.test(raw)?Number(raw):raw
  if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER||(!signed&&n<0))throw Error()
  return n
}

function count(raw:unknown){
  if(!Number.isSafeInteger(raw))throw Error()
  return numeric(raw)
}

function time(raw:unknown){
  if(typeof raw==='number'&&Number.isSafeInteger(raw)&&raw>0&&raw<=8640000000000000)return raw<1e10?raw*1000:raw
  if(typeof raw==='string'&&/^\d{10}$/.test(raw))return Number(raw)*1000
  if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(raw)||!Number.isFinite(Date.parse(raw)))throw Error()
  return Date.parse(raw)
}

function window(period:string,percent:unknown,end?:unknown,hours?:number){
  const value=numeric(percent),reset=end==null?undefined:time(end)
  if(value>100||reset!==undefined&&reset<=Date.now())throw Error()
  return {period,value,reset,hours}
}

function quota(total:number,left:number,end?:unknown,period='subscription'){
  if(!total||left>total)throw Error()
  const row=window(period,left/total*100,end)
  return {rows:[row],left:row.value,creditsTotal:total,creditsLeft:left}
}

function label(raw:unknown){
  return typeof raw==='string'&&/^[a-z0-9 +_.()-]{1,48}$/i.test(raw)?raw:undefined
}

function wallet(value:number,currency='USD',parts:Record<string,number>={}){
  return {rows:[{currency,value,parts}],left:value>0}
}

function points(value:number,unit:string){
  return {rows:[{value,unit}],left:value>0}
}

function mimoTime(raw:string){
  if(!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw))throw Error()
  const utc=raw.replace(' ','T')
  const at=time(utc+'Z')
  if(new Date(at).toISOString()!==utc+'.000Z')throw Error()
  return at
}

function mimoPlan(data:any){
  if(data.object!=='token_plan'||mimoTime(data.period.start_at)>Date.now())throw Error()
  const {total_credits,used_credits,remaining_credits}=data.quota
  const total=count(total_credits),left=count(remaining_credits)
  if(left!==Math.max(0,total-count(used_credits)))throw Error()
  return {...quota(total,left,mimoTime(data.period.end_at)),planName:label(data.plan_code)}
}

function mimoBalance(data:any){
  if(data.object!=='balance'||!Array.isArray(data.balance_infos)||data.balance_infos.length!==1)throw Error()
  const b=data.balance_infos[0]
  if(!['CNY','USD'].includes(b.currency))throw Error()
  const value=Number(new Big(numeric(b.total_available,true)).minus(numeric(b.frozen_balance)))
  if(data.is_available!==(value>0))throw Error()
  return wallet(value,b.currency,{Cash:numeric(b.cash_balance,true),Grants:numeric(b.gift_balance),
    'Available credit':numeric(b.credit_available),'Frozen funds':numeric(b.frozen_balance)})
}

function tokenHub(data:any,product:string){
  const p=data.Response??data
  if(p.Error||p.ProductType!==product||!['active','used_up'].includes(p.PackageStatus))throw Error()
  // A date without a time is not a precise reset. Never use a cycle boundary as package expiry.
  const end=(raw:string)=>time(/^\d{4}-\d\d-\d\d /.test(raw)?raw.replace(' ','T')+'+08:00':raw)
  const expire=end(p.ExpireTime)
  if(end(p.StartTime)>Date.now()||expire<=Date.now())throw Error()
  const total=numeric(p.TotalCredits),used=numeric(p.TotalUsed)
  if((p.PackageStatus==='used_up'&&used<total)||!total)throw Error()
  const left=Math.max(0,Number(new Big(total).minus(used)))
  const identity=typeof p.ResourceId==='string'&&/[\w-]{7}$/.test(p.ResourceId)?'Package ...'+p.ResourceId.slice(-6):undefined
  const cycle=p.CurrentCycle==null?undefined:count(p.CurrentCycle)
  const cycles=p.TotalCycles==null?undefined:count(p.TotalCycles)
  if(cycle!=null&&cycles!=null&&(cycle<1||cycle>cycles))throw Error()
  return {...quota(total,left),identity,expires:expire,cycle,cycles}
}

function synthetic(data:any){
  const week=data.planWeeklyLimit??data.weeklyTokenLimit
  if(week!=null){
    const row=window('weekly',week.percentRemaining)
    const refill=time(week.nextRegenAt)
    if(refill<=Date.now())throw Error()
    // The two weekly objects can describe different budgets. Only display
    // absolute credits alongside the percentage from the same token pool.
    if(data.planWeeklyLimit==null&&(week.maxCredits!=null||week.remainingCredits!=null)){
      const creditsTotal=numeric(week.maxCredits),creditsLeft=numeric(week.remainingCredits)
      if(!creditsTotal)throw Error()
      return {rows:[row],left:row.value,refill,creditsLeft,creditsTotal}
    }
    return {rows:[row],left:row.value,refill}
  }
  const {limit,requests,renewsAt}=data.subscription
  const max=count(limit)
  const row=window('subscription',Math.max(0,max-count(requests))/max*100,time(renewsAt))
  return {rows:[row],left:row.value,requests,requestLimit:max}
}

function novita(data:any){
  function usd(value:string){
    if(typeof value!=='string'||!/^[-]?\d{1,15}$/.test(value))throw Error()
    return Number(value)/10000
  }
  return wallet(usd(data.availableBalance),'USD',{Cash:usd(data.cashBalance),'Credit limit':usd(data.creditLimit),
    'Outstanding invoices':usd(data.outstandingInvoices),...(data.pendingCharges!=null?{'Pending charges':usd(data.pendingCharges)}:{})})
}

function agyCredits(data:any){
  if(data.status!=='SUCCESS'||data.command?.name!=='credits'||data.num_turns!==0)throw Error()
  const info=data.command.data
  return {...points(count(info.remaining_credits),'credits'),planName:label(info.plan_name)}
}

function ollama(data:any){
  const pool=data.included
  const extraUSD=data.purchased==null?undefined:numeric(data.purchased.balance_usd)
  if(pool.period){
    if(time(pool.period.from)>Date.now())throw Error()
    const includedUSD=numeric(pool.balance_usd),allowanceUSD=numeric(pool.allowance_usd)
    const reset=time(pool.period.until)
    if(!allowanceUSD&&includedUSD===0&&reset>Date.now())return {rows:[{period:'subscription',reset,value:null}],left:null,includedUSD,allowanceUSD,extraUSD}
    const row=window('subscription',includedUSD/allowanceUSD*100,reset)
    return {rows:[row],left:row.value,includedUSD,allowanceUSD,extraUSD}
  }
  const rows=[window('hours',pool.session.remaining_percent,time(pool.session.resets_at),5),
    window('weekly',pool.weekly.remaining_percent,time(pool.weekly.resets_at))]
  return {rows,left:Math.min(...rows.map(r=>r.value)),extraUSD}
}

function venice(data:any){
  const {balances,accessPermitted}=data.data
  if(typeof accessPermitted!=='boolean')throw Error()
  return {...wallet(numeric(balances.USD,true)),diem:numeric(balances.DIEM),bundled:numeric(balances.BUNDLED_CREDITS),accessPermitted}
}

function aiHubMix(data:any){
  if(data.success!==true)throw Error()
  const units=numeric(data.data.quota,true)
  if(!Number.isSafeInteger(units))throw Error()
  return wallet(units/500000)
}

function museApp(data:any){
  const sub=data.subscription,usage=sub?.usage
  const used=usage?.percentUsed,reset=usage?.resetsAt
  if(data.success!==true||data.error||sub?.error||!Number.isFinite(used)||used<0||used>100||
    reset!=null&&(!Number.isSafeInteger(reset)||reset<1e9||reset>=1e10))throw Error()
  const row=window('weekly',100-used,reset)
  const tier=sub.tier?.name??sub.usageRowLabel
  const planName=typeof tier==='string'&&/^(?:Muse )?(?:Free|Power|Maximum)(?: plan)?$/i.test(tier)?tier:undefined
  // These are rounded display labels. Never derive token totals from percentages or prices.
  function tokens(raw:unknown){
    if(typeof raw!=='string'||raw.length>100)return
    return /(?:^|\()(\d{1,12}(?:\.\d{1,4})?[KMB]?) tokens left\)?$/i.exec(raw)?.[1]
  }
  const topup=Number.isSafeInteger(sub.topupTotal)&&sub.topupTotal>0&&Number.isSafeInteger(sub.topupBalance)&&
    sub.topupBalance>=0&&sub.topupBalance<=sub.topupTotal
  const additionalTokens=topup?tokens(sub.topupRowValueLabel):undefined
  const end=sub.agreement?.currentPeriodEndTime
  return {rows:[row],left:row.value,planName,weeklyTokens:tokens(sub.usageRowValueLabel),additionalTokens,
    extraUSD:topup&&!additionalTokens?sub.topupBalance/1e6:undefined,
    billingPeriodEnd:Number.isSafeInteger(end)&&end<1e10&&end*1000>Date.now()?end*1000:undefined}
}

function museCode(data:any){
  const info=data.allowance
  const now=Date.now()
  if(data.schemaVersion!==1||!info||data.reason||!Number.isSafeInteger(info.asOfMs)||
    info.asOfMs>now||now-info.asOfMs>=60000)throw Error()
  const rows=[]
  for(const key of ['window','weekly']){
    const bucket=info[key]
    if(bucket==null)continue
    if(typeof bucket.usedPercent!=='number'||bucket.usedPercent<0)throw Error()
    if(bucket.resetsAtMs!=null){
      if(!Number.isSafeInteger(bucket.resetsAtMs)||bucket.resetsAtMs<1e12)throw Error()
      if(bucket.resetsAtMs<=now)continue
    }
    // A session has no documented fixed duration. Do not predict its pacing.
    rows.push({...window(key==='weekly'?'weekly':'subscription',100-bucket.usedPercent,bucket.resetsAtMs),
      group:key==='window'?'Session':undefined})
  }
  if(!rows.length)throw Error()
  return {at:info.asOfMs,planName:label(info.tier),rows,left:Math.min(...rows.map(row=>row.value))}
}

function traeChina(data:any){
  const total=data.usage_summary?.total_amount,used=data.usage_summary?.consumed_amount
  if(data.is_credits_billing!==true||!Number.isFinite(total)||!Number.isFinite(used)||total<0||used<0)throw Error()
  const left=Math.max(0,Number(new Big(total).minus(used)))
  if(!total)return {rows:[{period:'subscription',value:null}],left:null,creditsLeft:0,creditsTotal:0,creditsUsed:used}
  return {...quota(total,left),creditsUsed:used}
}

function qoder(data:any){
  const base=data.totalQuota??data.total_quota
  const item=base.quotaSummary??base.quota_summary
  const total=numeric(item.limitValue??item.limit_value),used=numeric(item.usedValue??item.used_value)
  const remaining=item.remainingValue??item.remaining_value
  const left=remaining==null?Math.max(0,Number(new Big(total).minus(used))):numeric(remaining)
  return quota(total,left,data.nextResetAt??data.next_reset_at)
}

function workbuddy(data:any){
  if(data.code!==0||!Array.isArray(data.data.Packages))throw Error()
  const packages=data.data.Packages.filter((p:any)=>p.CapacityUnit==='credits')
  if(!packages.length||packages.length>100)throw Error()
  let total=new Big(0),left=new Big(0)
  for(const p of packages){
    const cap=numeric(p.CycleTotalCapacity),remaining=numeric(p.CycleRemainCapacity)
    if(remaining>cap)throw Error()
    total=total.plus(cap)
    left=left.plus(remaining)
  }
  return quota(Number(total),Number(left))
}

function stepPlan(data:any){
  if(data.status!==1)throw Error()
  const rows=[]
  for(const key of ['five_hour','weekly']){
    const reset=data[key+'_usage_reset_time']
    if(reset==null||reset===0||reset==='0')continue
    const rate=numeric(data[key+'_usage_left_rate'])
    rows.push(window(key==='weekly'?'weekly':'hours',rate*100,time(reset),key==='weekly'?undefined:5))
  }
  if(rows.length)return {rows,left:Math.min(...rows.map(r=>r.value))}
  const plan=data.plan_credit_rate_limit??data
  const row=window('subscription',numeric(plan.subscription_credit_left_rate)*100,time(plan.subscription_credit_reset_time))
  return {rows:[row],left:row.value}
}

// Personal membership only. Enterprise and incentive windows have different grants.
function doubao(data:any){
  const section=data.data?.window_limit_section
  if(data.code!==0||!Array.isArray(section?.window_limit_groups))throw Error()
  const rows=[]
  for(const [i,group] of section.window_limit_groups.entries()){
    if(!Array.isArray(group.window_limits))throw Error()
    for(const limit of group.window_limits){
      const start=time(numeric(limit.start_time)),end=time(numeric(limit.end_time))
      if(start>Date.now()||end<=Date.now()||limit.less_than_one_percent===true)continue
      const hours=(end-start)/3600000
      const period=hours===5?'hours':hours===168?'weekly':hours===24?'daily':'subscription'
      const used=numeric(limit.used_percent)
      if(used>100)throw Error()
      rows.push({...window(period,section.usage_exhausted===true?0:100-used,end,period==='hours'?hours:undefined),
        group:'Group '+(i+1)})
    }
  }
  if(!rows.length||rows.length>32)throw Error()
  return {rows,left:Math.min(...rows.map(r=>r.value))}
}

function hubCredits(data:any){
  if(!['prepaid','postpaid'].includes(data.billingMode))throw Error()
  const parts:Record<string,number>={}
  let expires:number|undefined
  if(data.balances!=null&&!Array.isArray(data.balances))throw Error()
  for(const b of data.balances??[]){
    const value=numeric(b.balanceUsd,true)
    if(value>0&&b.expiresAt!=null){
      const at=time(b.expiresAt)
      // The server total cannot be adjusted locally when a grant lapses.
      if(at<=Date.now())throw Error()
      expires=Math.min(expires??at,at)
    }
    const category=b.type==='included'?'Included':b.type==='granted'?'Granted':b.type==='purchased'?'Purchased':undefined
    if(!category)continue
    parts[category]=Number(new Big(parts[category]??0).plus(value))
  }
  return {...wallet(numeric(data.balanceUsd,true),'USD',parts),billingMode:data.billingMode,expires}
}

export const billingAdapters={
  'muse-app':{client:'muse-app',parse:museApp},
  'meta-muse':{client:'meta-muse',parse:museCode},
  'trae-cn':{client:'trae-cn',parse:traeChina},
  doubao:{client:'doubao',parse:doubao},
  'mimo-plan':{url:'https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan',parse:mimoPlan},
  mimo:{url:'https://api.xiaomimimo.com/v1/platform/balance',parse:mimoBalance},
  tokenhub:{client:'tokenhub',parse:(data:any)=>tokenHub(data,'personal')},
  'tokenhub-hunyuan':{client:'tokenhub-hunyuan',parse:(data:any)=>tokenHub(data,'personal-hunyuan')},
  poe:{url:'https://api.poe.com/usage/current_balance',parse:(data:any)=>points(count(data.current_point_balance),'points')},
  huggingface:{url:'https://huggingface.co/api/settings/billing/credits',parse:hubCredits},
  'huggingface-org':{url:'https://huggingface.co/api/organizations/{organization}/billing/credits',parse:hubCredits},
  synthetic:{url:'https://api.synthetic.new/v2/quotas',parse:synthetic},
  novita:{url:'https://api.novita.ai/openapi/v1/billing/balance/detail',parse:novita},
  fal:{url:'https://api.fal.ai/v1/account/billing?expand=credits',header:'fal',parse:(data:any)=>{
    if(data.credits.currency?.toUpperCase()!=='USD')throw Error()
    const identity=typeof data.username==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(data.username)?data.username.slice(0,2)+'...':undefined
    return {...wallet(numeric(data.credits.current_balance,true)),identity}
  }},
  'antigravity-credits':{client:'antigravity-credits',parse:agyCredits},
  'ollama-cloud':{url:'https://ollama.com/api/balance',parse:ollama},
  venice:{url:'https://api.venice.ai/api/v1/api_keys/rate_limits',parse:venice},
  aihubmix:{client:'aihubmix',parse:aiHubMix},
  qoder:{client:'qoder',parse:qoder},
  'qoder-cn':{client:'qoder-cn',parse:qoder},
  stepfun:{client:'stepfun',parse:stepPlan},
  workbuddy:{client:'workbuddy',parse:workbuddy}
} as const
