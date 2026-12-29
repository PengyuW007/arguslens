// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import childProcess, {execFileSync, spawnSync} from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {parse} from 'yaml'
import {github, latest, repository, site} from '../scripts/release/github.mjs'
import {prepare} from '../scripts/release/prepare.mjs'
import {authorize, digest, inputs, publish, verify} from '../scripts/release/release.mjs'

const sha = 'a'.repeat(40)
const tag = 'v1.10.0'
const project = {name:'arguslens', license:'MPL-2.0', version:'1.10.0'}
const mac = Buffer.alloc(1024)
mac.write('koly', 512)
const exe = Buffer.alloc(1024)
exe.write('MZ')
exe.writeUInt32LE(128,60)
exe.write('PE',128)
const env = {
  GITHUB_EVENT_NAME:'workflow_dispatch', GITHUB_REF:'refs/heads/main', GITHUB_SHA:sha, GITHUB_WORKFLOW_SHA:sha,
  GITHUB_WORKFLOW_REF:repository + '/.github/workflows/stable-release.yml@refs/heads/main',
  GITHUB_REPOSITORY:repository, GITHUB_REPOSITORY_ID:'23', GITHUB_ACTOR:'PengyuW007',
  GITHUB_TRIGGERING_ACTOR:'PengyuW007', GITHUB_RUN_ATTEMPT:'1', REVIEWED:'true', RELEASE_TAG:tag,
  RELEASE_SHA:sha, MAC_SHA256:digest(mac), WINDOWS_SHA256:digest(exe), MAC_RUN:'10', WINDOWS_RUN:'20',
  OPERATION:'publish'
}
const release = inputs(env, 'prepare', project)
const [dmg, installer] = release.files

function temp(t) {
  const folder = mkdtempSync(join(tmpdir(),'argus-release-'))
  t.after(() => rmSync(folder, {force:true,recursive:true}))
  return folder
}

test('only a fresh owner dispatch can promote, with a separate anonymous verification job', () => {
  const workflow = name => parse(readFileSync('.github/workflows/' + name + '.yml','utf8'))
  const stable = workflow('stable-release')
  assert.deepEqual(Object.keys(stable.on), ['workflow_dispatch'])
  assert.deepEqual(stable.permissions, {})
  assert.equal(stable.concurrency['cancel-in-progress'], false)
  assert.equal(stable.on.workflow_dispatch.inputs.operation.options[0], 'verify')
  const jobs = stable.jobs
  assert.deepEqual(jobs.prepare.permissions, {contents:'read', actions:'read'})
  assert.deepEqual(jobs.publish.permissions, {contents:'write'})
  assert.equal(jobs.publish.environment, 'stable-release')
  assert.equal(jobs.publish.needs, 'prepare')
  assert.equal(jobs.verify.needs, 'publish')
  assert.ok(!JSON.stringify(jobs.verify).includes('github.token'))
  for (const [job, settings] of Object.entries(jobs)) {
    for (const step of settings.steps) {
      if (step.uses) assert.match(step.uses, /^actions\/[a-z-]+@[a-f0-9]{40}$/)
      if (step.run) assert.equal(step.run, 'node scripts/release/main.mjs ' + job)
    }
  }
  for (const name of ['package-macos','package-windows']) {
    const daily = workflow(name)
    assert.deepEqual(daily.on.push,{branches:['main']})
    assert.deepEqual(daily.permissions,{contents:'read'})
    assert.deepEqual(Object.keys(daily.on), ['push','workflow_dispatch'])
  }
  assert.equal(workflow('macos-fallback').jobs.hosted.name,
    'Recover run ${{ inputs.source }} at ${{ github.sha }} via ${{ inputs.observer }} slot ${{ inputs.slot }}')
})

test('reject untrusted dispatches, unsafe inputs, mismatched licenses and versions', () => {
  for (const changes of [
    {GITHUB_EVENT_NAME:'push'}, {GITHUB_REPOSITORY:'fork/arguslens'}, {GITHUB_REF:'refs/tags/main'},
    {GITHUB_ACTOR:'other'}, {GITHUB_TRIGGERING_ACTOR:'other'}, {GITHUB_RUN_ATTEMPT:'2'}, {REVIEWED:'false'},
    {GITHUB_WORKFLOW_REF:'other'}, {GITHUB_WORKFLOW_SHA:'b'.repeat(40)}, {RELEASE_SHA:'main'},
    {RELEASE_SHA:'b'.repeat(40)}, {MAC_RUN:'10\n20'}, {WINDOWS_RUN:'10'}, {MAC_SHA256:'$(id)'},
    {OPERATION:'verify'}, ...['v1.9.0','v01.10.0','v1.10.0+1','v1.10.0-rc','v1.10.0\nx','1.10.0']
      .map(RELEASE_TAG => ({RELEASE_TAG}))
  ]) assert.throws(() => inputs({...env,...changes},'publish',project))
  assert.throws(() => inputs(env,'prepare',{...project,license:'other'}))
  assert.deepEqual(inputs({...env,OPERATION:'verify',GITHUB_SHA:'b'.repeat(40)},'verify',{}), release)
})

test('require current admin permission, public source and the exact current tip', async () => {
  const answers = {
    '':{full_name:repository,id:23,default_branch:'main',private:false,fork:false},
    '/collaborators/PengyuW007/permission':{permission:'admin'},
    '/branches/main':{name:'main',protected:true,commit:{sha}}
  }
  const api = {json:path => answers[path],source:revision => assert.equal(revision,sha)}
  await authorize(api, release)
  for (const key of Object.keys(answers)) {
    await assert.rejects(authorize({...api,json:path => path === key ? {} : answers[path]}, release))
  }
  await assert.rejects(authorize({...api,source:() => { throw new Error('Private') }},release))
})

// Keep the release verifier and its isolated Python ZIP reader intact. On
// Windows resolve the interpreter once, before prepare restricts the child env.
function windowsPython() {
  for (const [command, ...args] of [['py','-3'],['python'],['python3']]) {
    const result = spawnSync(command, [...args,'-I','-c',
      'import sys; assert sys.version_info >= (3,8); sys.stdout.buffer.write(sys.executable.encode("utf-8"))'],
      {encoding:'utf8',windowsHide:true,timeout:5000})
    if (result.status === 0 && result.stdout.trim()) return result.stdout.trim()
  }
}
const python = process.platform === 'win32' ? windowsPython() : 'python3'

function zipTest(name, run) {
  test(name, {skip:python ? false : 'Installer ZIP checks need Python 3.8 or later'}, async t => {
    if (process.platform === 'win32') {
      const exec = execFileSync
      t.mock.method(childProcess, 'execFileSync', (command, args, options) => {
        assert.equal(command, 'python3')
        assert.equal(args[0], '-I')
        return exec(python, args, {...options, windowsHide:true})
      })
      syncBuiltinESMExports()
      t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports() })
    }
    await run(t)
  })
}

function archive(file, mode = 'normal') {
  return execFileSync('python3',['-I','-c',`
import io, sys, zipfile
data = io.BytesIO()
with zipfile.ZipFile(data, "w") as z:
    info = zipfile.ZipInfo(sys.argv[1])
    if sys.argv[2] == "link":
        info.external_attr = 0o120777 << 16
    z.writestr(info, sys.stdin.buffer.read(), zipfile.ZIP_DEFLATED)
    if sys.argv[2] == "extra":
        z.writestr("unexpected", b"extra")
sys.stdout.buffer.write(data.getvalue())
`,file.original,mode],{input:file.mac ? mac : exe})
}

function builds(recovery = false) {
  const repo = {id:23,full_name:repository}
  const job = (run_id,name,label) => ({run_id,name,labels:[label],head_sha:sha,status:'completed',conclusion:'success'})
  const run = (id, workflow) => ({
    id, workflow_id:id + 1000, path:'.github/workflows/' + workflow + '.yml', head_branch:'main', head_sha:sha,
    repository:repo, head_repository:repo, run_attempt:1, conclusion:'success', status:'completed', event:'push'
  })
  const records = {
    '/actions/runs/10':recovery ? {...run(10,'macos-fallback'),event:'workflow_run'} : run(10,'package-macos'),
    '/actions/runs/20':run(20,'package-windows'),
    '/actions/runs/9':{...run(9,'package-macos'),conclusion:'cancelled'},
    '/actions/runs/20/attempts/1/jobs':{total_count:1,jobs:[job(20,'windows','windows-latest')]},
    '/actions/runs/10/attempts/1/jobs':recovery ? {total_count:2,jobs:[
      job(10,'watch','ubuntu-latest'),job(10,'Recover run 9 at ' + sha,'macos-15')
    ]} : {total_count:1,jobs:[job(10,'macos','arguslens-mac')]}
  }
  if (recovery === 'scheduled') {
    Object.assign(records['/actions/runs/10'], {event:'workflow_dispatch',actor:{login:'github-actions[bot]'}})
    records['/actions/runs/10/attempts/1/jobs'] = {total_count:1,jobs:[
      job(10,'Recover run 9 at ' + sha + ' via 8 slot 3','macos-15')
    ]}
    records['/actions/runs/8'] = {...run(8,'macos-schedule'),event:'workflow_run',
      display_title:'Watch Mac run 9 at ' + sha}
    records['/actions/runs/8/attempts/1/jobs'] = {total_count:2,jobs:[
      job(8,'watch','ubuntu-latest'),job(8,'Authorize 10 slot 3 for 9 at ' + sha,'ubuntu-latest')
    ]}
  }
  for (const key of recovery === 'scheduled' ? [8,9,10,20] : [9,10,20]) {
    const {workflow_id:id,path} = records['/actions/runs/' + key]
    records['/actions/workflows/' + path.split('/').at(-1)] = {id,path}
  }
  function add(file, bytes) {
    const id = Number(file.run) + 100
    records['/actions/runs/' + file.run + '/artifacts'] = {total_count:1,artifacts:[{id}]}
    records['/actions/artifacts/' + id] = {
      id, name:file.mac ? 'ArgusLens-macos-arm64' : 'ArgusLens-windows',
      workflow_run:{id:Number(file.run),repository_id:23,head_repository_id:23,head_branch:'main',head_sha:sha},
      expired:false,expires_at:'2099-01-01',size_in_bytes:bytes.length,digest:'sha256:' + digest(bytes)
    }
    records['/actions/artifacts/' + id + '/zip'] = bytes
  }
  return {records, add, api:{json:path => records[path], file:path => records[path]}}
}

zipTest('reuse verified primary and recovered installers from the exact run IDs', async t => {
  for (const recovery of [false,true,'scheduled']) {
    const {api,add} = builds(recovery)
    for (const file of release.files) add(file, archive(file))
    const root = temp(t)
    assert.equal(await prepare(api, release, root),Date.parse('2099-01-01'))
    assert.deepEqual(readFileSync(join(root,'reviewed',dmg.name)), mac)
    assert.deepEqual(readFileSync(join(root,'reviewed',installer.name)), exe)
  }
})

test('bind a bot recovery to the winning dispatch, scheduler and original request', async t => {
  for (const change of [
    ({run}) => { run.actor.login = 'PengyuW007' }, ({run}) => { run.event = 'workflow_run' },
    ({job}) => { job.name = job.name.replace('slot 3','slot 4') },
    ({watch}) => { watch.run_attempt = 2 }, ({watch}) => { watch.display_title = 'other' },
    ({watch}) => { watch.conclusion = 'cancelled' }, ({watch}) => { watch.event = 'workflow_dispatch' },
    ({watch}) => { watch.workflow_id = 42 }, ({watch}) => { watch.head_sha = 'b'.repeat(40) },
    ({grant}) => { grant.name = grant.name.replace('10','11') },
    ({grant}) => { grant.name = grant.name.replace('slot 3','slot 1') },
    ({grant}) => { grant.run_id = 9 }, ({grant}) => { grant.conclusion = 'skipped' },
    ({original}) => { original.conclusion = 'success' }
  ]) {
    const {api,records:r} = builds('scheduled')
    change({run:r['/actions/runs/10'],job:r['/actions/runs/10/attempts/1/jobs'].jobs[0],
      watch:r['/actions/runs/8'],grant:r['/actions/runs/8/attempts/1/jobs'].jobs[1],original:r['/actions/runs/9']})
    await assert.rejects(prepare(api, release, temp(t)), /identity|trigger|state|recovery|checkout/)
  }
})

zipTest('reject observer-only success, ambiguous builds and missing or altered provenance', async t => {
  const zipped = archive(dmg)
  for (const change of [
    ({run}) => { run.workflow_id = 1 }, ({job}) => { job.head_sha = 'b'.repeat(40) },
    ({job}) => { job.run_attempt = 2 }, ({job}) => { job.labels = ['windows-latest'] },
    ({run}) => { run.event = 'push' }, ({run}) => { run.head_repository = {full_name:'fork'} },
    ({run}) => { run.head_sha = 'b'.repeat(40) }, ({run}) => { run.run_attempt = 2 },
    ({run}) => { run.conclusion = 'cancelled' }, ({run}) => { run.path = 'other' },
    ({job}) => { job.name = 'hosted' }, ({job}) => { job.name = 'Recover run 9 at ' + 'b'.repeat(40) },
    ({job}) => { job.conclusion = 'skipped' }, ({original}) => { original.head_sha = 'b'.repeat(40) },
    ({original}) => { original.path = '.github/workflows/package-windows.yml' },
    ({original}) => { original.conclusion = 'success' },
    ({info}) => { info.expired = true }, ({info}) => { info.expires_at = '2000-01-01' },
    ({info}) => { info.workflow_run.head_repository_id = 5 }, ({info}) => { info.workflow_run.id = 20 },
    ({info}) => { info.name = 'untrusted' }, ({info}) => { info.digest = 'sha256:' + digest(exe) },
    ({list}) => { list.total_count = 0 }, ({list}) => { list.total_count = 2 }
  ]) {
    const {api,records:r,add} = builds(true)
    add(dmg,zipped)
    change({
      run:r['/actions/runs/10'], job:r['/actions/runs/10/attempts/1/jobs'].jobs[1], original:r['/actions/runs/9'],
      info:r['/actions/artifacts/110'], list:r['/actions/runs/10/artifacts']
    })
    await assert.rejects(prepare(api, release, temp(t)), /identity|trigger|state|succeed|recovery|checkout|artifact|provenance|digest/)
  }
})

zipTest('reject untrusted ZIP entries even when their archive digest matches', async t => {
  for (const data of [
    archive(dmg,'link'), archive(dmg,'extra'), archive({...dmg,original:'../' + dmg.original}),
    archive({...dmg,original:'ArgusLens-1.0.0-arm64.dmg'}), Buffer.from('broken'),
    archive({...dmg,mac:false})
  ]) {
    const {api,add} = builds()
    add(dmg,data)
    await assert.rejects(prepare(api, release, temp(t)), /ZIP|SHA-256/)
  }
})

function server(t) {
  const directory = temp(t)
  writeFileSync(join(directory, dmg.name), mac)
  writeFileSync(join(directory, installer.name), exe)
  const state = {changes:[], reports:[], bytes:new Map(), previous:[
    {tag_name:'v2.0.0-rc', prerelease:true}, {tag_name:'v1.9.9'}
  ]}
  const api = {
    json(path, {method = 'GET', body} = {}) {
      if (method !== 'GET') state.changes.push([method,path])
      if (path === '/branches/main') return {name:'main',protected:true,commit:{sha:state.head || sha}}
      if (path === '/git/ref/tags/' + tag) return state.ref || null
      if (path === '/git/refs' && method === 'POST') {
        assert.equal(state.draft.assets.length,3)
        assert.deepEqual(body,{ref:'refs/tags/' + tag,sha})
        state.ref = {ref:body.ref,object:{type:'commit',sha}}
        return state.ref
      }
      if (path.startsWith('/releases?')) {
        const start = (Number(path.split('page=').at(-1)) - 1) * 100
        return [...state.previous, ...(state.draft ? [state.draft] : [])].slice(start,start + 100)
      }
      if (path === '/releases' && method === 'POST') {
        assert.equal(body.draft,true)
        assert.equal(body.make_latest,'false')
        assert.equal(body.target_commitish,sha)
        state.draft = {id:31,...body,assets:[]}
        return state.draft
      }
      if (path.startsWith('/releases/31/assets?name=') && method === 'POST') {
        assert.equal(state.draft.draft,true)
        const name = path.split('=')[1]
        const id = state.bytes.size + 1
        const asset = {id,name,size:body.length,state:'uploaded',digest:'sha256:' + digest(body)}
        state.draft.assets.push(asset)
        state.bytes.set(id,body)
        return asset
      }
      if (path === '/releases/31' && method === 'GET') return state.latest ?? state.draft
      if (path === '/releases/31' && method === 'PATCH') {
        assert.deepEqual(body,{draft:false,prerelease:false,make_latest:'true'})
        assert.equal(state.ref.object.sha,sha)
        state.latest = {...state.draft,...body,immutable:true}
        return state.latest
      }
      if (path === '/releases/latest') return state.latest ?? state.prior ?? null
      assert.fail('Unexpected GitHub request ' + path)
    },
    file:path => state.bytes.get(Number(path.split('/').at(-1))),
    source:revision => assert.equal(revision,sha),
    anonymous(name, version, size) {
      assert.equal(version,tag)
      const bytes = state.bytes.get(state.latest.assets.find(item => item.name === name).id)
      assert.equal(bytes.length,size)
      return bytes
    }
  }
  const report = line => state.reports.push(line)
  return {state,api,directory,run:() => publish(api,release,directory,report,state.expiry ?? Date.parse('2099-01-01')),
    retry:() => verify(api,release,report)}
}

test('read back both draft assets and checksums before creating a fixed tag and publishing once', async t => {
  const {state,run,retry} = server(t)
  await run()
  assert.deepEqual(state.changes, [
    ['POST','/releases'], ...[dmg.name,installer.name,'SHA256SUMS'].map(name => ['POST','/releases/31/assets?name=' + name]),
    ['POST','/git/refs'], ['PATCH','/releases/31']
  ])
  assert.ok(state.latest.body.includes(site + '/tree/' + sha))
  assert.equal(state.bytes.get(3).toString(), digest(mac) + '  ' + dmg.name + '\n' + digest(exe) + '  ' + installer.name + '\n')
  await retry()
  for (const file of release.files) {
    assert.ok(state.reports.at(-1).includes(latest + file.name))
    assert.ok(state.reports.at(-1).includes(file.hash))
  }
  await assert.rejects(run(),/already/)
  assert.equal(state.changes.length,6)
})

test('block stale versions, hidden drafts on later pages, existing tags and changed staging bytes before writes', async t => {
  for (const change of [
    ({state}) => { state.previous.push({tag_name:'v1.11.0'}) },
    ({state}) => { state.previous.push(...Array(100).fill({draft:true}), {tag_name:tag,draft:true}) },
    ({state}) => { state.ref = {ref:'refs/tags/' + tag,object:{type:'commit',sha}} },
    ({state}) => { state.head = 'b'.repeat(40) },
    ({state}) => { state.expiry = Date.now() - 1 },
    ({directory}) => writeFileSync(join(directory,dmg.name),exe),
    ({directory}) => writeFileSync(join(directory,'extra'),'')
  ]) {
    const fixture = server(t)
    change(fixture)
    await assert.rejects(fixture.run())
    assert.deepEqual(fixture.state.changes,[])
  }
})

test('never promote incomplete drafts or move a tag when a check races or fails', async t => {
  for (const failure of ['upload','digest','readback','main','extra','notes','ref','race']) {
    const {state,api,run} = server(t)
    const original = api.json
    api.json = (path, options) => {
      if (path.endsWith(installer.name) && failure === 'upload') throw Error('Upload failed')
      if (path === '/git/refs' && failure === 'race') throw Error('Tag already exists')
      const result = original(path, options)
      if (path.endsWith(installer.name) && failure === 'digest') result.digest = ''
      if (path === '/releases/31' && failure === 'main') state.head = 'b'.repeat(40)
      if (path === '/releases/31' && failure === 'extra') result.assets.push({})
      if (path === '/releases/31' && failure === 'notes') result.body = 'Edited'
      if (path === '/git/refs' && failure === 'ref') result.object.sha = 'b'.repeat(40)
      return result
    }
    if (failure === 'readback') api.file = () => Buffer.alloc(1024)
    await assert.rejects(run())
    assert.equal(state.latest,undefined)
    assert.ok(state.changes.every(([method]) => method === 'POST'))
  }
})

test('a failed anonymous check never reports handoff or writes, and can be retried after main advances', async t => {
  const {api,state,run,retry} = server(t)
  await run()
  state.head = 'b'.repeat(40)
  const {anonymous} = api
  api.anonymous = (...args) => args[0] === installer.name ? mac : anonymous(...args)
  await assert.rejects(retry(),/mismatch/)
  api.anonymous = anonymous
  for (const change of [{tag_name:'v1.9.9'},{draft:true},{prerelease:true},{immutable:false},{assets:[]}]) {
    const previous = state.latest
    state.latest = {...previous,...change}
    await assert.rejects(retry())
    state.latest = previous
  }
  assert.ok(state.reports.every(line => !line.includes('downloads verified')))
  await retry()
  assert.match(state.reports.at(-1),/downloads verified/)
  assert.equal(state.changes.length,6)
})

test('keep signed redirects anonymous, reject partial bytes and require the reviewed latest URL', async () => {
  const redirect = location => new Response(null,{status:302,headers:{location}})
  const storage = 'https://release-assets.githubusercontent.com/example'
  const api = github('synthetic', (url, options) => {
    assert.equal(options.redirect,'manual')
    if (url.startsWith('https://api.github.com/')) {
      assert.equal(options.headers.Authorization,'Bearer synthetic')
      if (url.includes('/actions/')) assert.equal(options.headers.Accept,'application/vnd.github+json')
      return redirect(storage)
    }
    assert.equal(options.headers,undefined)
    if (url === latest + dmg.name) return redirect(site + '/releases/download/' + tag + '/' + dmg.name)
    if (url === site + '/releases/download/' + tag + '/' + dmg.name) return redirect(storage)
    assert.equal(url,storage)
    return new Response(mac)
  })
  assert.deepEqual(await api.file('/actions/artifacts/5/zip',mac.length),mac)
  assert.deepEqual(await api.anonymous(dmg.name,tag,mac.length),mac)
  await assert.rejects(api.anonymous(dmg.name,'v1.2.3',mac.length),/different/)
  await assert.rejects(api.file('/example',mac.length + 1),/Truncated/)
  await assert.rejects(api.file('/example',mac.length - 1),/Oversized/)
  await assert.rejects(github('synthetic',() => redirect('https://other.example')).file('/example',10),/redirect/)
})

test('send draft bytes only to GitHub uploads and distinguish absence from API failure', async () => {
  const api = github('synthetic', (url, options) => {
    assert.equal(options.headers.Authorization,'Bearer synthetic')
    assert.equal(options.redirect,'manual')
    if (options.method === 'POST') {
      assert.equal(url,'https://uploads.github.com/repos/' + repository + '/releases/31/assets?name=' + dmg.name)
      assert.equal(options.headers['Content-Type'],'application/octet-stream')
      assert.deepEqual(options.body,mac)
      return Response.json({name:dmg.name},{status:201})
    }
    assert.ok(url.startsWith('https://api.github.com/repos/' + repository + '/git/ref/tags/'))
    return new Response(null,{status:url.endsWith(tag) ? 404 : 403})
  })
  const response = await api.json('/releases/31/assets?name=' + dmg.name,{method:'POST',body:mac})
  assert.equal(response.name,dmg.name)
  assert.equal(await api.json('/git/ref/tags/' + tag,{optional:true}),null)
  await assert.rejects(api.json('/git/ref/tags/v1.2.3',{optional:true}),/403/)
})

zipTest('reject a skipped Windows job even when the run and archive claim success', async t => {
  const {api,records,add} = builds()
  for (const file of release.files) add(file, archive(file))
  records['/actions/runs/20/attempts/1/jobs'].jobs[0].conclusion = 'skipped'
  await assert.rejects(prepare(api, release, temp(t)), /installer job/)
})

test('require actual branch protection even when main points at the reviewed SHA', async () => {
  const api = {
    source:() => {},
    json:path => ({
      '':{full_name:repository,id:23,default_branch:'main',private:false,fork:false},
      '/collaborators/PengyuW007/permission':{permission:'admin'},
      '/branches/main':{name:'main',protected:false,commit:{sha}}
    })[path]
  }
  await assert.rejects(authorize(api,release),/protected/)
})

test('recover a lost publication response by ID without replaying the write', async t => {
  for (const accepted of [true,false]) {
    const {api,state,run,retry} = server(t)
    const original = api.json
    let attempts = 0
    api.json = (path, options) => {
      if (options?.method !== 'PATCH') return original(path,options)
      attempts++
      if (accepted) original(path,options)
      throw Error('Connection lost')
    }
    if (accepted) {
      await run()
      await retry()
      assert.match(state.reports.at(-1),/downloads verified/)
    } else {
      await assert.rejects(run(),/unconfirmed/)
      assert.equal(state.latest,undefined)
    }
    assert.equal(attempts,1)
  }
})

test('stop if another publisher changes latest during staging', async t => {
  const {api,state,run} = server(t)
  const original = api.json
  state.prior = {id:20,tag_name:'v1.9.9'}
  api.json = (path,options) => {
    if (path === '/git/refs') state.prior = {id:21,tag_name:'v1.9.10'}
    return original(path,options)
  }
  await assert.rejects(run(),/Latest changed/)
  assert.ok(state.reports[0].includes('v1.9.9'))
  assert.ok(state.changes.every(([method]) => method === 'POST'))
})
