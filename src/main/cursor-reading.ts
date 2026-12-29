// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

function cents(value:unknown){
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:undefined
}

export function cursorPlan(data:any){
  const plan=data?.individualUsage?.plan
  const used=cents(plan?.used),limit=cents(plan?.limit)
  if(!plan||data.error||data.success===false||plan.enabled===false)throw Error()
  const percent=plan.totalPercentUsed
  const remaining=cents(plan.remaining)
  const ratio=typeof percent==='number'&&Number.isFinite(percent)&&percent>=0?100-percent:
    limit&&remaining!=null&&remaining<=limit?100*remaining/limit:
    limit&&used!=null?100*(1-used/limit):undefined
  if(ratio==null||ratio>100)throw Error()
  const left=Number(Math.max(0,ratio).toFixed(2))
  const reset=Date.parse(data.billingCycleEnd)
  if(data.billingCycleEnd!=null&&!(reset>Date.now()))throw Error()
  if(data.billingCycleStart!=null&&!(Date.parse(data.billingCycleStart)<=Date.now()))throw Error()
  const membership=data.membershipType
  const tier=typeof membership==='string'&&/^[a-z0-9 +_-]{1,32}$/i.test(membership)?membership:undefined
  return {left,rows:[{period:'monthly',value:left,reset:Number.isFinite(reset)?reset:undefined}],
    cursorPlan:{tier,used,limit:limit||undefined,extra:cents(data.individualUsage.onDemand?.used)}}
}

export type CursorPath='/api/auth/me'|'/api/usage-summary'|'/api/dashboard/get-sand-usage-status'

export async function cursorReading(query:(path:CursorPath)=>Promise<any>){
  try{
    const profile=await query('/api/auth/me')
    const match=typeof profile?.email==='string'&&/^([^@\s])[^@\s]*(@[\w.-]{1,100})$/.exec(profile.email)
    if(!match||profile.error||profile.success===false)return {left:null,error:'cursorExpired'}
    const identity=match[1]+'•••'+match[2]
    // A unified account may no longer have a legacy monthly summary.
    const [monthly,weekly]=await Promise.allSettled([
      query('/api/usage-summary'),query('/api/dashboard/get-sand-usage-status')
    ])
    if([monthly,weekly].some(result=>result.status==='rejected'&&result.reason==='expired'))throw 'expired'
    const summary=monthly.status==='fulfilled'?monthly.value:undefined
    const shared=weekly.status==='fulfilled'?weekly.value:undefined
    if(!summary&&!shared)throw Error()
    if(shared?.isUnified===true||/^unified_/i.test(summary?.membershipType)){
      const percent=shared?.usagePercent
      const reset=Date.parse(shared?.nextResetTimestampUtc)
      const included=shared?.includedLimitZero===false||shared?.includedLimitZero==null&&shared?.hasNonZeroIncludedLimit===true
      if(shared?.isUnified!==true||shared.error||shared.success===false||!included||!Number.isFinite(percent)||percent<0||percent>100||
        !Number.isFinite(reset)||reset<=Date.now())return {identity,sharedGrok:true,left:null,notice:'cursorUnavailable'}
      const left=100-percent
      return {identity,left,sharedGrok:true,rows:[{period:'weekly',value:left,reset}],cursorPlan:{tier:'X Subscription (shared)'}}
    }
    try{return {...cursorPlan(summary),identity}}
    catch{return {identity,left:null,notice:'cursorUnavailable'}}
  }catch(error){return {left:null,error:error==='expired'?'cursorExpired':'clientUnavailable'}}
}
