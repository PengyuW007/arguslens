// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {allowedPage,consoleReading,dashboardReady,pages,sessionReading} from '../src/main/console-readings.ts'
import {endpoint} from '../src/main/bailian.ts'

const active=()=>true
const qoder={totalQuota:{quotaSummary:{limitValue:10,usedValue:10,remainingValue:0}}}
const bailian={code:'200',data:{codingPlanInstanceInfos:[{status:'VALID',codingPlanQuotaInfo:{
  per5HourUsedQuota:0,per5HourTotalQuota:50
}}]}}

const grant={Result:{Token:'fixture.session.grant'}}
const usage=(total_amount,consumed_amount)=>({is_credits_billing:true,usage_summary:{total_amount,consumed_amount}})

test('exchange the TRAE China sign-in for one isolated credit check and retain measured overage',async()=>{
  assert.equal(pages['trae-cn'],'https://www.trae.cn/')
  assert.ok(!allowedPage('trae-cn','https://www.trae.ai/'))
  for(const [total,used,left,percent] of [[5,1.25,3.75,75],[5,6,0,0],[0,0,0,null],[0,2.75,0,null]]){
    const urls=[]
    const reading=await consoleReading('trae-cn',async(url,options)=>{
      urls.push(url)
      assert.equal(options.method,'POST')
      assert.equal(options.credentials,'include')
      assert.equal(options.redirect,'error')
      assert.equal(options.cache,'no-store')
      assert.equal(options.headers.Origin,'https://www.trae.cn')
      assert.equal(options.headers.Referer,pages['trae-cn'])
      assert.equal(options.headers.Cookie,undefined)
      if(urls.length===1){
        assert.deepEqual(JSON.parse(options.body),{})
        assert.equal(options.headers.Authorization,undefined)
        return Response.json(grant)
      }
      assert.equal(options.headers.Authorization,'Cloud-IDE-JWT '+grant.Result.Token)
      assert.deepEqual(JSON.parse(options.body),{require_usage:true,full_data:true})
      return Response.json({...usage(total,used),...grant,internal:'fixture-private'})
    },active)
    assert.deepEqual(urls,['https://api.trae.cn/cloudide/api/v3/common/GetUserToken',
      'https://api.trae.cn/trae/api/v2/pay/user_current_entitlement_list'])
    assert.equal(reading.left,percent)
    assert.equal(reading.creditsLeft,left)
    assert.equal(reading.creditsTotal,total)
    assert.equal(reading.creditsUsed,used)
    assert.equal(reading.rows[0].reset,undefined)
    assert.doesNotMatch(JSON.stringify(reading),/fixture|Token|JWT/)
  }
})

test('stop TRAE China on cancellation, unauthorized sessions and malformed entitlement amounts',async()=>{
  await assert.rejects(consoleReading('trae-cn',assert.fail,()=>false),/invalidKey/)
  for(const abortAt of [1,2]){
    let count=0
    await assert.rejects(consoleReading('trae-cn',async()=>{
      count++
      return Response.json(count===1?grant:usage(10,0))
    },()=>count<abortAt),/invalidKey/)
    assert.equal(count,abortAt)
  }
  for(const rejection of [{code:1001},{ResponseMetadata:{Error:{Code:'Unauthorized'}}},{is_guest:true}]){
    for(const rejectAt of [1,2]){
      let count=0
      await assert.rejects(consoleReading('trae-cn',async()=>{
        count++
        return Response.json({...grant,...usage(10,0),...(count===rejectAt?rejection:{})})
      },active),/invalidKey/)
      assert.equal(count,rejectAt)
    }
  }
  for(const data of [{},usage(10),usage(0,null),usage(-1,0),usage(1,-1),{...usage(5,2),is_credits_billing:false}]){
    let count=0
    await assert.rejects(consoleReading('trae-cn',async()=>Response.json(++count===1?grant:data),active))
    assert.equal(count,2)
  }
  for(const token of [undefined,'','invalid\r\nheader']){
    let count=0
    await assert.rejects(consoleReading('trae-cn',async()=>{
      count++
      return Response.json({Result:{Token:token}})
    },active),/invalidKey/)
    assert.equal(count,1)
  }
})

test('allow same-region Qoder sign-in without polling it and reject signed-out usage envelopes',async()=>{
  for(const id of ['qoder','qoder-cn']){
    const origin=new URL(pages[id]).origin
    const login=origin+'/users/sign-in?oauth_callback='+pages[id]
    assert.ok(allowedPage(id,login))
    assert.ok(!dashboardReady(id,login))
    assert.ok(dashboardReady(id,pages[id]))
    assert.ok(!dashboardReady(id,origin+'.invalid/account/usage'))
    const read=body=>sessionReading(id,async(url,options)=>{
      assert.equal(url,origin+'/api/v2/me/usages/big_model_credits')
      assert.equal(options.headers.Origin,origin)
      assert.equal(options.headers.Referer,pages[id])
      assert.equal(options.headers['X-Requested-With'],'XMLHttpRequest')
      assert.equal(options.redirect,'error')
      return Response.json(body)
    },active,assert.fail)
    assert.equal((await read(qoder)).left,0)
    await assert.rejects(read({...qoder,success:false}),/invalidKey/)
    await assert.rejects(read({...qoder,code:403}),/invalidReading/)
  }
  assert.ok(!dashboardReady('qoder',pages['qoder-cn']))
  assert.ok(!dashboardReady('bailian','https://account.aliyun.com/login'))
})

test('reject guests, missing sessions and login changes during personal quota requests',async()=>{
  const now=Date.now()
  const personal={window_limit_groups:[{window_limits:[{start_time:now-1000,end_time:now-1000+18000000,used_percent:80}]}]}
  const doubao={code:0,data:{window_limit_section:personal}}
  const stepfun={status:1,subscription_credit_left_rate:0.2,subscription_credit_reset_time:4102444800}
  for(const [id,name,body] of [['doubao','sessionid',doubao],['stepfun','Oasis-Token',stepfun]]){
    await assert.rejects(sessionReading(id,assert.fail,active,async()=>undefined),/invalidKey/)
    let login='first-grant'
    const field=async(url,cookie)=>{
      assert.equal(url,pages[id])
      if(cookie==='Oasis-Webid')return 'device'
      assert.equal(cookie,name)
      return login
    }
    const read=(data,replace=false)=>sessionReading(id,async(_url,options)=>{
      assert.equal(options.credentials,'include')
      assert.doesNotMatch(JSON.stringify(options),/first-grant/)
      if(replace)login='next-grant'
      return Response.json(data)
    },active,field)
    assert.equal((await read(body)).left,20)
    await assert.rejects(read({...body,is_guest:true}),/invalidKey/)
    await assert.rejects(read(body,true),/invalidKey/)
  }
})

test('reject stale WorkBuddy billing replies from an anonymous session',async()=>{
  const summary={code:0,data:{Packages:[{CapacityUnit:'credits',CycleTotalCapacity:'3',CycleRemainCapacity:'0'}]}}
  const read=body=>sessionReading('workbuddy',async(url,options)=>{
    assert.equal(url,'https://www.workbuddy.cn/billing/meter/get-user-resource-summary')
    assert.equal(options.headers.Referer,pages.workbuddy)
    assert.equal(options.body,'{}')
    assert.equal(options.credentials,'include')
    return Response.json(body)
  },active,assert.fail)
  assert.equal((await read(summary)).left,0)
  await assert.rejects(read({...summary,needLogin:true}),/invalidKey/)
})

test('scope Bailian verification fields to the gateway and stop on cancellation',async()=>{
  const read=async(info,current=active,lookup=()=>undefined)=>{
    const calls=[]
    const result=await sessionReading('bailian',async(url,options)=>{
      calls.push({url,options})
      return Response.json(calls.length===1?info:bailian)
    },current,async(url,name)=>{
      assert.equal(url,endpoint)
      return lookup(name)
    })
    assert.equal(calls[1].url,endpoint)
    assert.equal(calls[1].options.headers.Cookie,undefined)
    assert.equal(new URLSearchParams(calls[1].options.body).get('sec_token'),'verification-value')
    assert.doesNotMatch(JSON.stringify(result),/verification-value|challenge-value/)
    return calls[1].options.headers
  }
  const nested={data:JSON.stringify({data:{secToken:'verification-value'}})}
  const headers=await read(nested,active,name=>name==='login_aliyunid_csrf'?'challenge-value':undefined)
  assert.equal(headers['x-xsrf-token'],'challenge-value')
  assert.equal(headers['x-csrf-token'],'challenge-value')
  await read({data:{}},active,name=>name==='sec_token'?'verification-value':undefined)
  await assert.rejects(read({...nested,success:false}),/invalidKey/)
  let current=true
  await assert.rejects(read(nested,()=>current,()=>{current=false}),/invalidKey/)
})
