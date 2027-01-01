// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Only project measured windows. Never infer a reset from the local calendar.
function nonnegative(value:unknown){
  if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw Error()
  return value
}

function remaining(value:unknown){
  if(nonnegative(value)>100)throw Error()
  return value as number
}

function timestamp(raw:unknown){
  if(typeof raw==='number'&&Number.isSafeInteger(raw)&&raw>0&&raw<1e10)return raw*1000
  if(typeof raw==='number'&&Number.isSafeInteger(raw)&&raw>=1e12&&raw<1e13)return raw
  if(typeof raw==='string'&&/^[1-9]\d{12}$/.test(raw))return Number(raw)
  if(typeof raw==='string'&&/^\d{10}$/.test(raw))return Number(raw)*1000
  if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(raw)||!Number.isFinite(Date.parse(raw)))throw Error()
  return Date.parse(raw)
}

function window(period:string,value:number,raw:unknown,group?:string){
  if(!['hours','daily','weekly','monthly','subscription'].includes(period))throw Error()
  const reset=raw==null?undefined:timestamp(raw)
  if(reset!==undefined&&reset<=Date.now())throw Error()
  return {period,hours:period==='hours'?5:undefined,group,value:remaining(value),reset}
}

function plan(rows:ReturnType<typeof window>[],tier?:unknown){
  const ids=new Set(rows.map(r=>[r.group,r.period].join(':')))
  if(!rows.length||rows.length>32||ids.size!==rows.length)throw Error()
  const planName=typeof tier==='string'&&/^[a-z0-9 +_.()-]{1,40}$/i.test(tier)?tier:undefined
  return {rows,left:Math.min(...rows.map(r=>r.value)),planName}
}

export function grokPlan(data:any){
  if(data?.error)throw Error()
  if(data?.config&&data.status==null){
    const {currentPeriod,creditUsagePercent,prepaidBalance}=data.config
    const period=/(?:^|_)(WEEKLY|MONTHLY)$/.exec(currentPeriod?.type)?.[1].toLowerCase()
    if(!period||!currentPeriod.end)throw Error()
    const cents=prepaidBalance?.val
    const extraUSD=typeof cents==='string'&&/^\d{1,14}$/.test(cents)?Number(cents)/100:
      Number.isSafeInteger(cents)&&cents>=0?cents/100:undefined
    return {...plan([window(period,100-remaining(creditUsagePercent),currentPeriod.end)],data.subscription_tier??data.subscriptionTier),extraUSD}
  }
  // The unified CLI can report a measured limit and reset with an unnamed period.
  // Only an explicit weekly period can displace the shared Cursor reading.
  if(data?.status!=='ok'||data.resetsAt==null||data.partialFailure!=null||
    !['weekly','monthly',null].includes(data.period))throw Error()
  return plan([window(data.period??'subscription',100-remaining(data.usedPercent),data.resetsAt)],data.plan)
}

export function antigravityPlan(data:any){
  if(data?.status!=='SUCCESS'||data.error||data.command?.name!=='usage'||
    (data.num_turns!==undefined&&data.num_turns!==0))throw Error()
  const seen=new Set<string>()
  const rows=[]
  for(const group of data.command.data.groups){
    if(typeof group.name!=='string'||!/^[a-z0-9 .+&()/_-]{1,64}$/i.test(group.name))throw Error()
    for(const bucket of group.buckets){
      if(bucket.disabled===true||!['weekly','5h','daily'].includes(bucket.window))continue
      // Counts are independent of percentages. An unsupported bucket must not hide valid siblings.
      if(bucket.remaining_fraction==null)continue
      if(bucket.id!=null){
        if(typeof bucket.id!=='string'||!bucket.id||seen.has(bucket.id))throw Error()
        seen.add(bucket.id)
      }
      // Older CLIs reported the Unix epoch for unused, full buckets.
      const reset=bucket.remaining_fraction===1&&bucket.reset_time==='1970-01-01T00:00:00Z'?undefined:bucket.reset_time
      rows.push(window(bucket.window==='5h'?'hours':bucket.window,
        nonnegative(bucket.remaining_fraction)*100,reset,group.name))
    }
  }
  return plan(rows)
}

export function arkPlan(data:any){
  if(data.error||data.viewer?.auth_method!=null&&data.viewer.auth_method!=='sso'||
     data.viewer?.tenant!=null&&data.viewer.tenant!=='volc')throw Error()
  const items=data.items.filter((item:any)=>item.product==='coding-plan'&&item.edition==='personal'&&item.subscribed===true)
  if(items.length!==1||items[0].error)throw Error()
  const item=items[0]
  return plan(item.periods.map((p:any)=>window(['session','5h'].includes(p.label)?'hours':p.label,
    100-remaining(p.percent),p.reset_at)),item.tier)
}

export function kiroPlan(data:any){
  if(data.error||data.__type)throw Error()
  const credits=data.usageBreakdownList.filter((r:any)=>r.resourceType==='CREDIT')
  if(credits.length!==1)throw Error()
  const used=nonnegative(credits[0].currentUsageWithPrecision)
  const total=nonnegative(credits[0].usageLimitWithPrecision)
  if(!total)throw Error()
  // The base allowance excludes trials, bonuses and on-demand spend.
  const available=Math.max(0,total-used)
  return {...plan([window('monthly',available/total*100,data.nextDateReset)],data.subscriptionInfo?.subscriptionTitle),
    creditsLeft:available,creditsTotal:total}
}

export function windsurfPlan(data:any){
  if(data.error||data.code)throw Error()
  const status=data.userStatus.planStatus
  const top=data.userStatus.planInfo??data.planInfo
  const rows=['daily','weekly'].flatMap(period=>{
    // Some Devin plans hide daily limits and overload this field. Do not guess its meaning.
    if(period==='daily'&&(status.planInfo?.hideDailyQuota||top?.hideDailyQuota||data.planInfo?.hideDailyQuota))return []
    const value=status[period+'QuotaRemainingPercent']
    if(value===undefined)return []
    return [window(period,value,status[period+'QuotaResetAtUnix'])]
  })
  const micros=status.overageBalanceMicros
  const extraUSD=Number.isSafeInteger(micros)||typeof micros==='string'&&/^-?\d{1,15}$/.test(micros)?Number(micros)/1e6:undefined
  return {...plan(rows,status.planInfo?.planName??top?.planName),extraUSD}
}

function consoleTime(value:unknown){
  if(typeof value==='string'&&/^\d{13}$/.test(value))value=Number(value)
  // Console dates without offsets use China Standard Time.
  if(typeof value==='string'&&/^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(value))value=value.replace(' ','T')+'+08:00'
  if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=1e12&&value<1e13)return value
  return timestamp(value)
}

export function bailianPlan(response:any){
  let data=response
  for(let depth=0;depth<6;depth++){
    if(typeof data==='string')data=JSON.parse(data)
    if(!data||data.success===false||data.error||data.errorCode||
       ![undefined,0,200,'0','200'].includes(data.status_code??data.statusCode??data.code))throw Error()
    if(data.codingPlanInstanceInfos||data.coding_plan_instance_infos||data.codingPlanQuotaInfo||data.coding_plan_quota_info)break
    data=data.DataV2??data.data??data.Data??data.successResponse??data.success_response
  }
  const items=data.codingPlanInstanceInfos??data.coding_plan_instance_infos
  const expiry=(p:any)=>p.endTime??p.periodEndTime??p.expireTime??p.expirationTime
  const active=(items??[data]).filter((p:any)=>{
    const state=(p.status??p.instanceStatus)?.toUpperCase()
    const start=p.startTime??p.periodStartTime
    const end=expiry(p)
    const product=p.commodityCode??p.commodity_code
    return (!state||['ACTIVE','VALID'].includes(state))&&(product==null||product==='sfm_codingplan_public_cn')&&
      [p.isActive,p.active].every(flag=>flag==null||flag===true||flag==='true'||flag===1)&&
      (start==null||consoleTime(start)<=Date.now())&&(end==null||consoleTime(end)>Date.now())
  })
  if(active.length!==1)throw Error()
  const item=active[0]
  const quota=item.codingPlanQuotaInfo??item.coding_plan_quota_info??
    (items?.length===1?data.codingPlanQuotaInfo??data.coding_plan_quota_info:undefined)
  if(!quota)throw Error()
  const count=(value:unknown)=>typeof value==='string'&&/^\d{1,15}$/.test(value)?Number(value):value as number
  const rows=[['per5Hour','perFiveHour'],['perWeek'],['perBillMonth','perMonth']].flatMap((keys,index)=>{
    const key=keys.find(k=>quota[k+'UsedQuota']!==undefined||quota[k+'TotalQuota']!==undefined)
    if(!key)return []
    const used=count(quota[key+'UsedQuota']),total=count(quota[key+'TotalQuota'])
    if(!Number.isSafeInteger(used)||!Number.isSafeInteger(total)||total<=0||used<0||used>total)throw Error()
    const next=quota[key+'QuotaNextRefreshTime']
    return [window(['hours','weekly','monthly'][index],(total-used)/total*100,
      next==null?undefined:new Date(consoleTime(next)).toISOString())]
  })
  const name=item.planName??item.plan_name??item.packageName??item.package_name??item.instanceName??item.instance_name
  return {...plan(rows,name),expires:expiry(item)==null?undefined:consoleTime(expiry(item))}
}
