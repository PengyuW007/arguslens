// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {meter} from '../src/main/adapters.ts'
import {clientUsage} from '../src/main/client-usage.ts'
import {claudeSettings} from '../src/shared/claude-status.ts'
import {createQuotas} from '../src/main/quotas.ts'
import {userFiles} from '../src/main/storage.ts'

function fixture(t){
  const home=mkdtempSync(join(tmpdir(),'argus-clients-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  return {home,appData:home,env:{HOME:home,PATH:home,CLAUDE_CONFIG_DIR:home}}
}
function cli(paths,name,body){
  writeFileSync(join(paths.home,name),'#!'+process.execPath+'\n'+body,{mode:0o700})
}
const premium={isUnlimitedEntitlement:false,remainingPercentage:24,resetDate:'2030-01-01T00:00:00Z'}
const usage={usages:{limit_5h:{used_ratio:'0.32'},limit_7d:{used_ratio:0.123},limit_month_total:{used_ratio:1}}}
const noNetwork=async()=>{throw Error('Unexpected network request')}

test('read Kimi Code OAuth quota only from the configured official region and clear it on logout',async t=>{
 const paths=fixture(t)
 const file=join(paths.home,'.kimi-code','credentials','kimi-code.json')
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file,JSON.stringify({access_token:'synthetic-access',refresh_token:'private-refresh'}))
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
 assert.equal(requests[0].options.headers.Authorization,'Bearer synthetic-access')
 assert.equal(requests[0].options.redirect,'error')
 assert.doesNotMatch(JSON.stringify(quotas.status()),/synthetic|private-refresh/)
 paths.env.KIMI_CODE_BASE_URL='https://api.kimi.ai/coding/v1'
 await quotas.refresh('kimi-code')
 assert.equal(requests[1].url,'https://api.kimi.ai/coding/v1/usages')
 paths.env.KIMI_CODE_BASE_URL='https://example.org/'
 await quotas.refresh('kimi-code')
 assert.equal(requests.length,2)
 assert.equal(get().error,'clientUnavailable')
 rmSync(file)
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

test('Claude Code status line stores only numeric rate limits and declines stale data',{skip:process.platform==='win32'},async t=>{
 const paths=fixture(t)
 cli(paths,'claude',`if(process.argv.slice(2).join(' ')==='auth status')console.log(JSON.stringify({loggedIn:true,email:'example@example.org'}))`)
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
 cli(paths,'claude',"console.log(JSON.stringify({loggedIn:false}));process.exitCode=1")
 assert.equal((await read()).error,'clientSignedOut')
})

test('Copilot uses framed account requests without opening a session',{skip:process.platform==='win32'},async t=>{
 const paths=fixture(t)
 cli(paths,'copilot',`
 const answers={'connect':{},'auth.getStatus':{isAuthenticated:true,activeLogin:'private'},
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
})

test('reject invalid quotas and ignore unrecognized buckets',()=>{
 assert.throws(()=>meter('copilot',{quotaSnapshots:{unknown:premium}}))
 assert.throws(()=>meter('copilot',{quotaSnapshots:{chat:{...premium,remainingPercentage:101}}}))
 assert.throws(()=>meter('kimi-code',{usages:{limit_5h:{used_ratio:''}}}))
 assert.throws(()=>meter('claude-code',{five_hour:{used_percentage:-1}}))
})
