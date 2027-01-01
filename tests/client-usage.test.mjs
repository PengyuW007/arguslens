// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {meter} from '../src/main/adapters.ts'
import {clientUsage,copilotModels} from '../src/main/client-usage.ts'
import {claudeSettings} from '../src/shared/claude-status.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'
import {cliFixture} from './cli-fixture.mjs'

function fixture(t){
  const {home,install}=cliFixture(t,'argus-clients-')
  return {home,install,appData:home,env:{HOME:home,PATH:home,CLAUDE_CONFIG_DIR:home}}
}
const premium={isUnlimitedEntitlement:false,remainingPercentage:24,resetDate:'2030-01-01T00:00:00Z'}
const usage={usages:{limit_5h:{used_ratio:'0.32'},limit_7d:{used_ratio:0.123},limit_month_total:{used_ratio:1}}}
const noNetwork=async()=>{throw Error('Unexpected network request')}

test('read Kimi Code OAuth quota only from the configured official region and clear it on logout',async t=>{
 const paths=fixture(t)
 const file=join(paths.home,'.kimi-code','credentials','kimi-code.json')
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file,JSON.stringify({access_token:'fixture-secret-access',refresh_token:'private-refresh'}))
 const requests=[]
 const quotas=createQuotas(userFiles(paths.home),{},async(url,options)=>{
   requests.push({url,options})
   return Response.json(usage)
 },{clients:paths,codex:async()=>({rateLimits:{}})})
 await quotas.syncRouting()
 assert.equal(requests.length,0)
 await quotas.sync('timer')
 const get=()=>quotas.status().meters.find(m=>m.id==='kimi-code')
 assert.deepEqual(get().rows.map(r=>r.value),[68,87.7,0])
 assert.equal(get().left,0)
 assert.equal(requests[0].url,'https://api.kimi.com/coding/v1/usages')
 assert.equal(requests[0].options.headers.Authorization,'Bearer fixture-secret-access')
 assert.equal(requests[0].options.redirect,'error')
 assert.doesNotMatch(JSON.stringify(quotas.status()),/fixture-secret|private-refresh/)
 paths.env.KIMI_CODE_BASE_URL='https://api.kimi.ai/coding/v1'
 await quotas.refresh('kimi-code')
 assert.equal(requests.length,1)
 assert.equal(get().error,'clientSignedOut')
 const globalFile=join(dirname(file),'kimi-code-env-0e4f99c69cc27850.json')
 writeFileSync(globalFile,JSON.stringify({access_token:'fixture-global'}))
 await quotas.refresh('kimi-code')
 assert.equal(requests[1].url,'https://api.kimi.ai/coding/v1/usages')
 assert.equal(requests[1].options.headers.Authorization,'Bearer fixture-global')
 delete paths.env.KIMI_CODE_BASE_URL
 await quotas.refresh('kimi-code')
 assert.equal(get().error,'kimiRegion')
 assert.equal(requests.length,2)
 userFiles(paths.home).put('kimi-region.json',{region:'global'})
 await quotas.sync('timer')
 assert.equal(requests[2].url,'https://api.kimi.ai/coding/v1/usages')
 assert.equal(requests[2].options.headers.Authorization,'Bearer fixture-global')
 assert.equal(paths.env.KIMI_CODE_BASE_URL,undefined)
 rmSync(file)
 writeFileSync(globalFile,JSON.stringify({access_token:'fixture-global',revoked_reason_code:'revoked'}))
 await quotas.refresh('kimi-code')
 assert.equal(get().error,'clientSignedOut')
 paths.env.KIMI_CODE_BASE_URL='https://example.org/'
 await quotas.refresh('kimi-code')
 assert.equal(requests.length,3)
 assert.equal(get().error,'clientUnavailable')
 delete paths.env.KIMI_CODE_BASE_URL
 rmSync(globalFile)
 await quotas.refresh('kimi-code')
 assert.equal(get().error,'clientSignedOut')
 assert.equal(get().rows,undefined)
})

test('Cursor identifies only a masked cached account without claiming a quota',async t=>{
 const paths=fixture(t)
 const file=join(paths.appData,'Cursor/User/globalStorage/state.vscdb')
 mkdirSync(dirname(file),{recursive:true})
 const db=new DatabaseSync(file)
 db.exec("CREATE TABLE ItemTable(key TEXT,value TEXT); INSERT INTO ItemTable VALUES('cursorAuth/cachedEmail','example@example.org'),('other','private')")
 db.close()
 assert.deepEqual(await clientUsage('cursor',paths,noNetwork),{identity:'e•••@example.org',notice:'cachedAccount',left:null})
})

test('Claude Code rounds visible percentages and keeps original rate limits for the reader',t=>{
 const paths=fixture(t)
 const command=JSON.parse(claudeSettings).statusLine.command
 for(const [used,expected] of [[11.123456,'88.88%'],[99.999,'<0.01%'],[0.001,'>99.99%'],[100,'0%']]){
   const input=JSON.stringify({rate_limits:{five_hour:{used_percentage:used}}})
   const output=execFileSync(process.execPath,['-e',command.slice(9,-1)],{input,env:paths.env,encoding:'utf8'})
   assert.equal(output.trim(),'5h '+expected+' left')
   assert.equal(JSON.parse(readFileSync(join(paths.home,'arguslens-limits.json'),'utf8')).limits.five_hour.used_percentage,used)
 }
})

test('Claude Code status line stores only numeric rate limits and declines stale data',async t=>{
 const paths=fixture(t)
 const update=paths.install('claude',`if(process.argv.slice(2).join(' ')==='auth status')console.log(JSON.stringify({loggedIn:true,email:'example@example.org'}))`)
 const read=()=>clientUsage('claude-code',paths,noNetwork)
 assert.equal((await read()).notice,'statusLineWaiting')
 const command=JSON.parse(claudeSettings).statusLine.command
 const input=JSON.stringify({prompt:'private',rate_limits:{five_hour:{used_percentage:11,resets_at:1893456000},seven_day:{used_percentage:63},extra:'private'}})
 execFileSync(process.execPath,['-e',command.slice(9,-1)],{input,env:paths.env})
 const file=join(paths.home,'arguslens-limits.json')
 const result=await read()
 assert.equal(result.left,37)
 assert.equal(result.rows[0].reset,1893456000000)
 assert.doesNotMatch(readFileSync(file,'utf8'),/private|prompt|extra/)
 writeFileSync(file,JSON.stringify({at:Date.now()-61000,limits:JSON.parse(input).rate_limits}))
 assert.equal((await read()).notice,'statusLineWaiting')
 update("console.log(JSON.stringify({loggedIn:false}));process.exitCode=1")
 assert.equal((await read()).error,'clientSignedOut')
})

test('Copilot uses framed account requests without opening a session',async t=>{
 const paths=fixture(t)
 paths.install('copilot',`
 require('node:assert/strict').deepEqual(process.argv.slice(2),['--headless','--no-auto-update','--stdio'])
 const answers={'connect':{},'auth.getStatus':{isAuthenticated:true,activeLogin:'private'},
   'models.list':{models:[{id:'auto'},{id:'auto'},{id:'gpt-5.5'},{id:'claude-sonnet-4.5',policy:{state:'disabled'}},{id:'private'}]},
   'account.getQuota':{quotaSnapshots:{premium_interactions:${JSON.stringify(premium)},chat:{isUnlimitedEntitlement:true}}}}
 let data=''
 process.stdin.on('data',chunk=>{
   data+=chunk
   const parts=data.split('\\r\\n\\r\\n')
   if(parts.length<2||parts[1].length<Number(parts[0].split(':')[1]))return
   const {id,method}=JSON.parse(parts[1])
   if(!Object.hasOwn(answers,method))process.exit(1)
   const body=JSON.stringify({id,jsonrpc:'2.0',result:answers[method]})
   data=''
   process.stdout.write('Content-Length: '+body.length+'\\r\\n\\r\\n'+body)
 })
 `)
 const result=await clientUsage('copilot',paths,noNetwork)
 assert.equal(result.left,24)
 assert.equal(result.identity,'pr•••')
 assert.equal(result.rows[1].value,null)
 assert.equal(result.rows[0].reset,Date.parse(premium.resetDate))
 assert.deepEqual(await copilotModels(paths,()=>true),['auto','gpt-5.5'])
 assert.deepEqual(await copilotModels(paths,()=>false),[])
})

test('reject invalid quotas and ignore unrecognized buckets',()=>{
 assert.throws(()=>meter('copilot',{quotaSnapshots:{unknown:premium}}))
 assert.throws(()=>meter('copilot',{quotaSnapshots:{chat:{...premium,remainingPercentage:101}}}))
 assert.throws(()=>meter('kimi-code',{usages:{limit_5h:{used_ratio:''}}}))
 assert.throws(()=>meter('claude-code',{five_hour:{used_percentage:-1}}))
})
