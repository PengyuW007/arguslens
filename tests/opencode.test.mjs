// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {writeFileSync,readFileSync,mkdtempSync,rmSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {after} from 'node:test'
import {parse} from 'jsonc-parser'
import {createRouting} from '../src/main/routing.ts'
import {userFiles} from '../src/main/storage.ts'

const folder=mkdtempSync(join(tmpdir(),'ocm-test-'))
after(()=>rmSync(folder,{recursive:true,force:true}))
const files=userFiles(folder)
const resources=join(import.meta.dirname,'../src/opencode')
const configDir=join(folder,'config','opencode')
const cfg=join(configDir,'opencode.jsonc')
const runtime={exe:join(folder,'mock.exe'),args:['mock-app']}
const routing=createRouting(files,join(folder,'opencode.db'),configDir,resources,runtime)
const pkg=join(folder,'quota-router')
const old='// Existing settings\n{"agents":{"explore":{"model":"custom"}}}\n'
mkdirSync(configDir,{recursive:true})
files.put('listed-models.json',[{provider:'openai',model:'gpt-6-luna'}])
assert.equal(routing.check().opencode,false)
assert.equal(routing.enable(false),'noModels')
const cli=createRouting(files,join(folder,'opencode.db'),configDir,resources,runtime,()=>true)
assert.equal(cli.check().opencode,true)
assert.equal(existsSync(cfg),false)
files.put('listed-models.json',[])
writeFileSync(cfg,old)
assert.equal(routing.check().opencode,true)
assert.equal(routing.enable(false),'noModels')
assert.equal(existsSync(pkg),false)
assert.equal(readFileSync(cfg,'utf8'),old)
files.put('listed-models.json',[{provider:'deepseek',model:'gpt-6-luna'}])
assert.equal(routing.enable(true),'noModelMatches')
files.put('listed-models.json',[{provider:'opencode',model:'big-pickle'}])
assert.equal(routing.enable(false),'noModelMatches')
files.put('listed-models.json',[])
writeFileSync(cfg,'{"model":"openai/gpt-6-luna#high"}')
assert.equal(routing.check().models.find(m=>m.source).ref,'openai/gpt-6-luna')
writeFileSync(cfg,'{"disabled_providers":["openai"],"model":"openai/gpt-6-luna"}')
assert.equal(routing.enable(false),'noModelMatches')
for(const model of [{enabled:false},{type:'image'},{cost:{input:1,output:1}},
 {options:{baseURL:'https://example.com'}},{variants:[]},{variants:['custom']},
 {variants:Object.fromEntries(['low','medium','high','xhigh'].map(t=>[t,{disabled:true}]))}]){
 writeFileSync(cfg,JSON.stringify({provider:{openai:{models:{'gpt-6-luna':model}}}}))
 assert.equal(routing.enable(false),'noModelMatches')
}
writeFileSync(cfg,JSON.stringify({provider:{'opencode-go':{models:{'deepseek-v4.1-flash':{variants:['xhigh']}}}}}))
assert.equal(routing.enable(false),'noModelMatches')
writeFileSync(cfg,JSON.stringify({provider:{openai:{models:{'gpt-6-luna':{variants:['high']}}}}}))
assert.equal(routing.check().models.find(m=>m.source)?.ref,'openai/gpt-6-luna')
writeFileSync(cfg,old)
const db=new DatabaseSync(join(folder,'opencode.db'))
db.exec("CREATE TABLE session_v2(id TEXT); CREATE TABLE session_message(session_id TEXT,type TEXT,data TEXT); INSERT INTO session_v2 VALUES('test')")
db.prepare("INSERT INTO session_message VALUES('test','assistant',?)").run(JSON.stringify({model:{providerID:'openai',id:'gpt-5.6-luna'}}))
assert.equal(routing.check().models.find(m=>m.source)?.source,'history')
db.exec('DELETE FROM session_message')
db.close()
assert.equal(routing.enable(false),'noModels')
files.put('listed-models.json',[{provider:'opencode-go',model:'deepseek-v4.1-flash'}])
assert.equal(routing.enable(false),'enabled')
assert.equal(routing.enable(true),'restoreFirst')
const installed=readFileSync(cfg,'utf8')
const config=parse(installed)
assert.equal(config.plugins[0].package,pkg.replaceAll('\\','/'))
assert.equal(config.default_agent,'go-auto')
assert.equal(config.agents.explore.model,'custom')
assert.match(config.agents['go-auto'].system,/Respect the installed quota router/)
assert.deepEqual(files.get('runtime.json'),runtime)
assert.deepEqual(files.get('routing.json'),{allowFree:false})
const manifest=files.get('quota-router/package.json')
assert.equal(manifest.type,'module')
assert.equal(manifest.exports['.'],'./index.js')
const router=(await import(pathToFileURL(join(pkg,manifest.exports['.'])).href)).default
assert.equal(router.id,'monitor.quota-router')
writeFileSync(cfg,installed+'\n')
assert.equal(routing.restore(),'noRestore')
writeFileSync(cfg,installed)
assert.equal(routing.restore(),'restored')
assert.equal(readFileSync(cfg,'utf8'),old)
rmSync(cfg)
files.put('listed-models.json',[{provider:'opencode',model:'big-pickle'}])
assert.equal(routing.enable(true),'enabled')
assert.deepEqual(files.get('routing.json'),{allowFree:true})
assert.equal(routing.restore(),'restored')
assert.equal(existsSync(cfg),false)

const write=(name,value)=>writeFileSync(join(folder,name),JSON.stringify(value))
const setQuota=(go,codex,allowFree=false)=>{
 for(const [key,left] of Object.entries({go,codex,deepseek:true}))write(key+'.meter',{at:Date.now(),left})
 write('routing.json',{allowFree})
}
function model(providerID,id,baseURL,price=0){
 return {providerID,id,variants:['low','medium','high','xhigh'].map(id=>({id})),settings:{baseURL},cost:[{input:price,output:price}]}
}
async function fake(type,wrongPrice=false){
 const models=[
  model('opencode-go','deepseek-v4.1-flash','https://opencode.ai/inference/go',1),
  model('opencode-go','gpt-6-luna','https://opencode.ai/inference/go',1),
  model('openai','gpt-6-luna','https://chatgpt.com/backend-api/codex',wrongPrice?1:0),
  model('opencode','big-pickle','https://opencode.ai/inference'),
  model('deepseek','deepseek-v4-pro','https://api.deepseek.com',1)]
 const hooks={},s={id:'test',agent:'go-auto'}
 const ctx={app:{version:'mock'},integration:{connection:{active:async()=>({}),resolve:async()=>({type})}},
  session:{hook:async(k,v)=>{hooks[k]=v},get:async()=>s,switchModel:async({model})=>{s.model=model}},
  tool:{hook:async(k,v)=>{hooks[k]=v}},model:{list:async()=>({data:models})}}
 await router.setup(ctx)
 const prompt=text=>hooks.prompt({sessionID:'test',prompt:{text}})
 const resolve=()=>hooks['experimental.model.resolve']({sessionID:'test',agent:s.agent,model:s.model,kind:'primary'})
 return {s,hooks,prompt,resolve,models}
}
setQuota(80,73,true)
const {s,hooks,prompt,resolve}=await fake('oauth')
await prompt('List the files in this directory');await resolve()
const listed=JSON.parse(readFileSync(join(folder,'listed-models.json'),'utf8'))
assert.deepEqual(listed.at(-1),{provider:'deepseek',model:'deepseek-v4-pro'})
assert.ok(listed.every(ref=>Object.keys(ref).length===2))
assert.equal(s.model.providerID,'opencode-go')
const retry={agent:'go-auto',sessionID:'test',error:{status:429},attempt:1,model:s.model}
await hooks.retry(retry);await resolve()
assert.equal(s.model.providerID,'openai')
assert.equal(retry.decision.retry,true)
retry.model=s.model;retry.attempt=2
await hooks.retry(retry);await resolve()
assert.equal(s.model.id,'big-pickle')
retry.model=s.model;retry.attempt=3
await hooks.retry(retry)
assert.equal(retry.decision.retry,false)
setQuota(0,55)
// Neither a paused source nor an old generation can supply fresh routing quota.
for(const preferences of [{excluded:{'monitor:codex':'monitorPaused'}},{versions:{codex:'resumed'}}]){
 write('monitoring.json',preferences)
 const paused=await fake('oauth')
 await assert.rejects(paused.prompt('List files'))
 assert.equal(paused.s.model,undefined)
}
write('monitoring.json',{})
const good=await fake('oauth')
await good.prompt('Refactor across modules');await good.resolve()
assert.equal(good.s.model.providerID,'openai')
assert.equal(good.s.model.variant,'high')
setQuota(70,55)
await good.prompt('List the files in this directory');await good.resolve()
assert.equal(good.s.model.providerID,'opencode-go')
setQuota(0,55)
await good.hooks['execute.after']({sessionID:'test',agent:'go-auto'})
assert.equal(good.s.model.providerID,'openai')
for(const [auth,billable] of [['api',false],['oauth',true]]){
 const h=await fake(auth,billable)
 await assert.rejects(h.prompt('not for the logs'))
 assert.equal(h.s.model,undefined)
}
const subscription={cost:[],type:'chat',enabled:true,modelID:'gpt-6-luna',package:'@opencode/ai/providers/openai/responses'}
const covered=await fake('oauth')
Object.assign(covered.models[2],subscription)
await covered.prompt('List files')
assert.equal(covered.s.model.providerID,'openai')
await covered.resolve()
covered.models[2].cost=[{input:0,output:1}]
await assert.rejects(covered.resolve())
for(const change of [{cost:undefined},{settings:{}},{settings:{baseURL:'https://chatgpt.com/other'}},
 {enabled:false},{type:'image'},{modelID:'other'},{package:'other'},{cost:[{input:1,output:0}]}]){
 const rejected=await fake('oauth')
 Object.assign(rejected.models[2],subscription,change)
 await assert.rejects(rejected.prompt('List files'))
}
const keyOnly=await fake('api')
Object.assign(keyOnly.models[2],subscription)
await assert.rejects(keyOnly.prompt('List files'))
const manual=await fake('oauth')
manual.s.agent='build';await manual.prompt('manual')
assert.equal(manual.s.model,undefined)
setQuota(0,0)
await assert.rejects(good.prompt('not for the logs'),/已停止/)
write('language.json',{language:'en'})
await assert.rejects(good.prompt('not for the logs'), /No verified subscription quota/)
assert(!readFileSync(join(folder,'decisions.jsonl'),'utf8').includes('not for the logs'))
console.log('Simulated OpenCode hooks passed: Go, OAuth, nested quota fallback, stop, recovery, consent and log privacy.')
