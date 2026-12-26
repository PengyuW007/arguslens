// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {parse} from 'yaml'

const workflow = name => parse(readFileSync('.github/workflows/' + name + '.yml','utf8'))
const local = workflow('package-macos')
const schedule = workflow('macos-schedule')
const fallback = workflow('macos-fallback')
const {watch,authorize} = schedule.jobs
const {hosted} = fallback.jobs
const repo = 'PengyuW007/arguslens'
const sha = 'a'.repeat(40)
const other = 'b'.repeat(40)
const env = {GITHUB_REPOSITORY:repo, GITHUB_SHA:sha, SOURCE_SHA:sha, SOURCE_RUN:'10', GITHUB_RUN_ID:'20'}
const original = {id:10, path:'.github/workflows/package-macos.yml', head_sha:sha, head_branch:'main',
  run_attempt:1, run_number:5, event:'push', head_repository:{full_name:repo}, created_at:new Date(0).toISOString()}
const newer = {...original,id:11,run_number:6}
const idle = {runner_id:0,runner_name:'',steps:[],status:'queued'}
const busy = {runner_id:7,runner_name:'Mac',steps:[{}],status:'in_progress'}
const capacity = {status:'completed',conclusion:'failure',job:{...idle,status:'completed',conclusion:'cancelled'}}
const active = {status:'in_progress',job:busy}
const queued = {status:'queued',job:idle}
const done = conclusion => ({status:'completed',conclusion})

test('keep one request event, isolated write authority and fixed read-only checkout', () => {
  assert.deepEqual(schedule.on,{workflow_run:{workflows:[local.name],branches:['main'],types:['requested']}})
  assert.deepEqual(Object.keys(fallback.on),['workflow_dispatch'])
  for (const workflow of [schedule,local,fallback]) assert.equal(workflow.concurrency,undefined)
  assert.deepEqual(schedule.permissions,{})
  assert.deepEqual(watch.permissions,{actions:'write',contents:'read'})
  assert.equal(watch.steps.length,1)
  assert.equal(watch.steps[0].uses,undefined)
  assert.match(watch.if,/workflow_run.actor.login == 'PengyuW007'/)
  assert.match(watch.if,/workflow_run.run_attempt == 1/)
  assert.equal(authorize.needs,'watch')
  assert.match(authorize.name,/needs.watch.outputs.winner/)
  assert.equal(local.jobs.macos['runs-on'],'arguslens-mac')
  assert.match(local.jobs.macos.steps[0].run,/test "\$tip" = "\$GITHUB_SHA"/)
  assert.deepEqual(hosted.permissions,{actions:'read',contents:'read'})
  assert.match(hosted.if,/github.actor == 'github-actions\[bot\]'/)
  assert.match(hosted.if,/github.run_attempt == '1'/)
  assert.equal(hosted['runs-on'],'macos-15')
  assert.match(hosted.steps[1].uses,/^actions\/checkout@[a-f0-9]{40}$/)
  assert.deepEqual(hosted.steps[1].with,{ref:'${{ github.sha }}','persist-credentials':false})
  assert.equal(hosted.steps.find(step => step.run?.includes('package-hosted-macos')).env.ARGUS_RELEASE,'${{ github.sha }}')
})

// Run the workflow bodies with an isolated clock, API, environment and output file.
function script(step) {
  const code = step.run.match(/^node --input-type=module <<'NODE'\n([\s\S]+)\nNODE\s*$/)[1]
  const AsyncFunction = (async () => {}).constructor
  return new AsyncFunction('process','fetch','Date','sleep','appendFileSync','console',
    code.replace(/^import .*$/gm,''))
}
const monitor = script(watch.steps[0])
const gate = script(hosted.steps[0])

function simulation({source = () => queued, cloud = () => active, tip = () => sha,
  requests = () => [original], conflict, lost, start = 0} = {}) {
  let now = start, cancelledAt, reads = 0
  const state = {dispatches:[],cancels:[],output:''}
  const response = (data,status = 200) => ({ok:status < 400,status,json:() => data})
  async function request(url,options) {
    assert.ok(++reads < 2000)
    const path = url.split('/repos/' + repo)[1]
    if (path === '/git/ref/heads/main') return response({object:{sha:tip(now)}})
    if (path.startsWith('/actions/workflows/package-macos.yml/runs?')) return response({workflow_runs:requests(now)})
    if (path === '/actions/workflows/macos-fallback.yml/dispatches') {
      assert.equal(options.method,'POST')
      assert.equal(options.headers['X-GitHub-Api-Version'],'2026-03-10')
      const slot = state.dispatches.push(now)
      assert.deepEqual(JSON.parse(options.body),{ref:'main',inputs:{source:'10',sha,observer:'20',slot:String(slot)}})
      if (lost) throw Error('Response lost')
      return response({workflow_run_id:30 + slot})
    }
    const [,id,action] = path.match(/^\/actions\/runs\/(\d+)(\/attempts\/1\/jobs|\/cancel)?$/)
    const primary = id === '10'
    const slot = Number(id) - 30
    if (!primary) assert.ok(slot > 0 && slot <= state.dispatches.length)
    if (action === '/cancel') {
      assert.equal(options.method,'POST')
      state.cancels.push(Number(id))
      if (primary) cancelledAt = now
      return response(null,primary && conflict ? 409 : 202)
    }
    const info = primary ? source(now,cancelledAt) : cloud(slot,now)
    const {job,...fields} = primary && cancelledAt !== undefined && !conflict && now >= cancelledAt + 3000 ?
      done('cancelled') : info
    if (action) {
      const name = primary ? 'macos' : 'Recover run 10 at ' + sha + ' via 20 slot ' + slot
      return response({total_count:1,jobs:[{name,labels:[primary ? 'arguslens-mac' : 'macos-15'],head_sha:sha,...job}]})
    }
    return response(primary ? {...original,...fields} : {...original,id:Number(id),event:'workflow_dispatch',
      path:'.github/workflows/macos-fallback.yml',actor:{login:'github-actions[bot]'},...fields})
  }
  state.run = () => monitor({env},request,{now:() => now,parse:Date.parse},ms => { now += ms },
    (_,text) => { state.output += text },{log() {}})
  return state
}

test('start recovery at 90 seconds including delayed observer startup and wait for cancellation', async () => {
  for (const start of [0,7000,91000]) {
    const sim = simulation({start})
    await sim.run()
    assert.deepEqual(sim.dispatches,[Math.max(start,90000)])
    assert.deepEqual(sim.cancels,[10])
    assert.equal(sim.output,'winner=31 slot 1\n')
  }
})

test('leave assigned builds alone and recover failed or lost local workers', async () => {
  for (const job of [busy,{...busy,steps:[]},{...busy,runner_id:null,runner_name:''}]) {
    const sim = simulation({source:t => t < 720000 ? {...active,job} : done('success')})
    await sim.run()
    assert.deepEqual(sim.dispatches,[])
    assert.deepEqual(sim.cancels,[])
  }
  for (const conclusion of ['failure','timed_out','success','cancelled','skipped']) {
    const sim = simulation({source:() => done(conclusion)})
    await sim.run()
    assert.deepEqual(sim.dispatches,['failure','timed_out'].includes(conclusion) ? [0] : [])
  }
  const inconsistent = simulation({source:t => t < 60000 ? active : t < 120000 ? queued : done('success')})
  await inconsistent.run()
  assert.deepEqual(inconsistent.dispatches,[])
  const stalled = simulation({source:() => active})
  await stalled.run()
  assert.ok(stalled.dispatches[0] >= 18 * 60000)
  assert.deepEqual(stalled.cancels,[10])
})

test('retry failed zero-step cancelled jobs twice and authorize only the winning ID', async () => {
  // Reproduce two 15-minute waits with failed runs and cancelled jobs.
  const sim = simulation({cloud:(slot,t) => slot === 3 ? active : t < 90000 + 900000 * slot ? queued : capacity})
  await sim.run()
  assert.deepEqual(sim.dispatches,[90000,990000,1890000])
  assert.equal(sim.output,'winner=33 slot 3\n')
  const exhausted = simulation({cloud:() => capacity})
  await assert.rejects(exhausted.run(),/three hosted queues/)
  assert.equal(exhausted.dispatches.length,3)
  assert.deepEqual(exhausted.cancels,[10])
  assert.equal(exhausted.output,'')
})

test('never replay manual cancellations, real build failures or uncertain writes', async () => {
  for (const job of [{runner_id:4},{runner_name:'Mac'},{steps:[{}]},{steps:undefined}]) {
    const sim = simulation({cloud:() => ({...capacity,job:{...capacity.job,...job}})})
    await assert.rejects(sim.run(),/ended without permission/)
    assert.equal(sim.dispatches.length,1)
    assert.equal(sim.output,'')
  }
  const cancelled = simulation({cloud:() => done('cancelled')})
  await cancelled.run()
  assert.deepEqual(cancelled.dispatches,[90000])
  assert.deepEqual(cancelled.cancels,[10])
  const foreign = simulation({cloud:() => ({...active,job:{...busy,name:'Different request'}})})
  await assert.rejects(foreign.run(),/Unexpected Mac job/)
  assert.deepEqual(foreign.cancels,[])
  const lost = simulation({lost:true})
  await assert.rejects(lost.run(),/Response lost/)
  assert.equal(lost.dispatches.length,1)
})

test('preserve assignment evidence if a later jobs snapshot loses the runner', async () => {
  const sim = simulation({source:t => t < 120000 ? queued : active,
    cloud:(_,t) => t < 120000 ? queued : t < 150000 ? active : capacity})
  await assert.rejects(sim.run(),/ended without permission/)
  assert.deepEqual(sim.dispatches,[90000])
  assert.deepEqual(sim.cancels,[])
})

test('stop between attempts when main changes or the original is cancelled', async () => {
  for (const stale of [false,true]) {
    let ended = false
    const sim = simulation({source:() => ended && !stale ? done('cancelled') : queued,
      tip:() => ended && stale ? other : sha,cloud:() => { ended = true; return capacity }})
    await sim.run()
    assert.deepEqual(sim.dispatches,[90000])
    assert.deepEqual(sim.cancels,stale ? [10] : [])
    assert.equal(sim.output,'')
  }
})

test('a returning Mac can take any queue and win a simultaneous pickup', async () => {
  for (const slot of [1,2,3]) {
    const sim = simulation({cloud:(n,t) => n < slot ? capacity : t < 120000 ? queued : active,
      source:t => t < 120000 ? queued : t < 210000 ? active : done('success')})
    await sim.run()
    assert.equal(sim.dispatches.length,slot)
    assert.deepEqual(sim.cancels,[30 + slot])
    assert.equal(sim.output,'')
  }
  const race = simulation({conflict:true,source:(_,cancel) => cancel === undefined ? queued : done('success')})
  await race.run()
  assert.equal(race.output,'')
  assert.deepEqual(race.cancels,[10,31])
})

test('ignore delayed events and retire only the stale request and its own queue', async () => {
  for (const options of [{tip:() => other},{requests:() => [original,newer]}]) {
    const sim = simulation(options)
    await sim.run()
    assert.deepEqual(sim.dispatches,[])
    assert.deepEqual(sim.cancels,[10])
  }
  const old = simulation({cloud:() => queued,tip:t => t < 120000 ? sha : other})
  await old.run()
  assert.deepEqual(old.dispatches,[90000])
  assert.deepEqual(old.cancels,[10,31])
  const skipped = simulation({requests:() => [{...newer,event:'workflow_dispatch',actor:{login:'other'}},original]})
  await skipped.run()
  assert.equal(skipped.output,'winner=31 slot 1\n')
})

test('require the completed matching scheduler receipt and live tip before checkout', async () => {
  async function check({id = '31',tip = sha, run = {},grant = {},source = {},extra = []} = {}) {
    const api = async url => ({ok:true,json:() => {
      if (url.endsWith('/git/ref/heads/main')) return {object:{sha:tip}}
      if (url.includes('/runs?')) return {workflow_runs:[{...original,...done('cancelled'),...source},...extra]}
      if (url.endsWith('/jobs')) return {total_count:2,jobs:[{name:'watch',conclusion:'success'},
        {name:'Authorize 31 slot 1 for 10 at ' + sha,conclusion:'success',...grant}]}
      return {...original,...done('success'),id:20,event:'workflow_run',path:'.github/workflows/macos-schedule.yml',
        display_title:'Watch Mac run 10 at ' + sha,...run}
    }})
    await gate({env:{...env,GITHUB_RUN_ID:id,OBSERVER:'20',SLOT:'1'}},api,Date,() => assert.fail())
  }
  await check()
  for (const change of [{id:'32'},{tip:other},{run:{run_attempt:2}},{run:{path:'other'}},
    {grant:{conclusion:'skipped'}},{source:done('success')},{extra:[newer]}]) await assert.rejects(check(change))
})
