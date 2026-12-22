// node test.mjs  (Node 20+). Pure policy tests do not query services or credentials.
import assert from 'node:assert/strict'
import { choose, difficulty, fresh, quotaError, GO, CODEX, FREE } from './policy.js'
function model(providerID,id,price=0){
  return {providerID,id,enabled:true,variants:['low','medium','high','xhigh'].map(id=>({id})),cost:[{input:price,output:price}]}
}
const models=[model(GO,'deepseek-v4.1-flash',0.1),model(GO,'gpt-6-luna',1),model(CODEX,'gpt-6-luna'),model(FREE,'big-pickle'),model('deepseek','deepseek-v4.1-flash',0.1)]
const select=(params={})=>choose({models,go:60,codex:73,oauth:true,tier:1,...params}).model
assert.equal(difficulty('查看当前 git status'),0)
assert.equal(difficulty('修复页面组件并编写测试'),1)
assert.equal(difficulty('跨模块重构'),2)
assert.equal(difficulty('设计分布式架构'),3)
assert.equal(difficulty('yes','go-expert'),2)
assert.equal(select().providerID,GO)
assert.equal(select({tier:0}).id,'deepseek-v4.1-flash')
assert.equal(select({tier:3}).variant,'xhigh')
assert.equal(select({tier:3,go:5}).variant,'high')
assert.equal(select({go:0}).providerID,CODEX)
assert.equal(select({go:null}).providerID,CODEX)
assert.equal(select({blocked:[GO]}).providerID,CODEX)
assert.equal(select({go:0,codex:3,tier:2}).variant,'medium')
assert.equal(select({go:0,oauth:false}),undefined)
assert.equal(select({go:0,codex:0,allowFree:true}).providerID,FREE)
assert.equal(select({go:0,codex:0,deepseek:true}),undefined)
assert.equal(select({go:null,codex:null}),undefined)
assert.equal(select({go:0,models:[model(CODEX,'gpt-6-luna',1)]}),undefined)
assert.equal(select({go:0,codex:0,models:[model(FREE,'big-pickle',1)],allowFree:true}),undefined)
assert.equal(!!quotaError({status:429}),true)
assert.equal(!!quotaError({status:500}),false)
assert.equal(!!quotaError({status:403,message:'not allowed'}),false)
assert.equal(fresh({at:100,left:41},60099),41)
assert.equal(fresh({at:100,left:41},60100),null)
assert.equal(fresh({at:101,left:41},100),null)
console.log('25 policy assertions passed')
