// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

function cents(value:unknown){
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:undefined
}

export function cursorPlan(data:any){
  const plan=data?.individualUsage?.plan
  const used=cents(plan?.used),limit=cents(plan?.limit)
  if(!plan||plan.enabled===false)throw Error()
  const percent=plan.totalPercentUsed
  const remaining=cents(plan.remaining)
  const ratio=typeof percent==='number'&&Number.isFinite(percent)&&percent>=0?100-percent:
    limit&&remaining!=null&&remaining<=limit?100*remaining/limit:
    limit&&used!=null?100*(1-used/limit):undefined
  if(ratio==null||ratio>100)throw Error()
  const left=Number(Math.max(0,ratio).toFixed(2))
  const reset=Date.parse(data.billingCycleEnd)
  if(Number.isFinite(reset)&&reset<=Date.now())throw Error()
  const membership=data.membershipType
  const tier=typeof membership==='string'&&/^[a-z0-9 +_-]{1,32}$/i.test(membership)?membership:undefined
  return {left,rows:[{period:'monthly',value:left,reset:Number.isFinite(reset)?reset:undefined}],
    cursorPlan:{tier,used,limit:limit||undefined,extra:cents(data.individualUsage.onDemand?.used)}}
}

export async function cursorReading(query:(path:'/api/auth/me'|'/api/usage-summary')=>Promise<any>){
  try{
    const profile=await query('/api/auth/me')
    const match=typeof profile?.email==='string'&&/^([^@\s])[^@\s]*(@[\w.-]{1,100})$/.exec(profile.email)
    if(!match)return {left:null,error:'cursorExpired'}
    const identity=match[1]+'•••'+match[2]
    const summary=await query('/api/usage-summary')
    try{return {...cursorPlan(summary),identity}}
    catch{return {identity,left:null,notice:'cursorUnavailable'}}
  }catch(error){return {left:null,error:error==='expired'?'cursorExpired':'clientUnavailable'}}
}
