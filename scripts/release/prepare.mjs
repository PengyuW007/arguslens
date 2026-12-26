// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {check, limit, repository} from './github.mjs'
import {digest, validateInstaller} from './release.mjs'

const mac = '.github/workflows/package-macos.yml'
const windows = '.github/workflows/package-windows.yml'
const fallback = '.github/workflows/macos-fallback.yml'
const schedule = '.github/workflows/macos-schedule.yml'

async function build(api, id, paths, release) {
  const run = await api.json('/actions/runs/' + id)
  check(String(run.id) === id && paths.includes(run.path) &&
    run.repository.full_name === repository && run.head_repository.full_name === repository &&
    run.repository.id === release.repoID && run.head_repository.id === release.repoID &&
    run.head_branch === 'main' && run.head_sha === release.sha && run.run_attempt === 1 &&
    run.status === 'completed', 'Wrong build workflow, repository, commit, attempt or state.')
  const dispatch = run.event === 'workflow_dispatch'
  const trusted = {
    [mac]:run.event === 'push' || (dispatch && run.actor?.login === 'PengyuW007'),
    [windows]:run.event === 'push' || (dispatch && run.actor?.login === 'PengyuW007'),
    [schedule]:run.event === 'workflow_run',
    [fallback]:run.event === 'workflow_run' || (dispatch && run.actor?.login === 'github-actions[bot]')
  }
  check(trusted[run.path], 'Untrusted installer trigger.')
  const workflow = await api.json('/actions/workflows/' + run.path.split('/').at(-1))
  check(Number.isSafeInteger(workflow.id) && workflow.id === run.workflow_id && workflow.path === run.path,
    'Build workflow identity mismatch.')
  return run
}

async function checkJobs(api, run, release) {
  // workflow_run.head_sha on the observer alone identifies the default branch.
  const result = await api.json('/actions/runs/' + run.id + '/attempts/1/jobs')
  const successful = (job, label, id = run.id) => job.run_id === id && (job.run_attempt === undefined || job.run_attempt === 1) &&
    job.head_sha === release.sha && job.status === 'completed' && job.conclusion === 'success' &&
    job.labels.includes(label)
  if (run.path !== fallback) {
    const isMac = run.path === mac
    check(result.total_count === 1 && result.jobs.length === 1 &&
      result.jobs[0].name === (isMac ? 'macos' : 'windows') &&
      successful(result.jobs[0], isMac ? 'arguslens-mac' : 'windows-latest'),
    'Missing successful installer job on the expected runner.')
    return
  }
  const hosted = result.jobs.filter(job => job.name.startsWith('Recover run '))
  check(hosted.length === 1 && successful(hosted[0], 'macos-15'), 'Missing successful hosted recovery job.')
  const legacy = run.event === 'workflow_run'
  const pattern = legacy ? /^Recover run ([1-9][0-9]{0,15}) at ([a-f0-9]{40})$/ :
    /^Recover run ([1-9][0-9]{0,15}) at ([a-f0-9]{40}) via ([1-9][0-9]{0,15}) slot ([123])$/
  const match = pattern.exec(hosted[0].name)
  check(match && match[2] === release.sha, 'Cannot prove the Mac checkout SHA.')
  const [,source,sha,observer,slot] = match
  if (legacy) {
    check(result.total_count === 2 && result.jobs.length === 2 &&
      result.jobs.some(job => job.name === 'watch' && successful(job, 'ubuntu-latest')),
    'Missing original recovery observer.')
  } else {
    check(result.total_count === 1 && result.jobs.length === 1, 'Ambiguous recovery jobs.')
    const scheduler = await build(api, observer, [schedule], release)
    const {jobs,total_count} = await api.json('/actions/runs/' + observer + '/attempts/1/jobs')
    const grant = 'Authorize ' + run.id + ' slot ' + slot + ' for ' + source + ' at ' + sha
    check(scheduler.conclusion === 'success' && scheduler.display_title === 'Watch Mac run ' + source + ' at ' + sha &&
      total_count === 2 && jobs.length === 2 && jobs.every(job => successful(job, 'ubuntu-latest', scheduler.id)) &&
      jobs.some(job => job.name === 'watch') && jobs.some(job => job.name === grant),
    'Missing scheduler authorization for this recovery.')
  }
  const original = await build(api, source, [mac], release)
  check(['cancelled','failure','timed_out','startup_failure','stale','action_required'].includes(original.conclusion),
    'The original Mac request does not qualify for recovery.')
}

async function artifact(api, release, file) {
  const run = await build(api, file.run, file.mac ? [mac,fallback] : [windows], release)
  check(run.conclusion === 'success', 'Installer build did not succeed.')
  await checkJobs(api, run, release)
  const result = await api.json('/actions/runs/' + run.id + '/artifacts')
  check(result.total_count === 1 && result.artifacts.length === 1, 'Missing or ambiguous build artifact.')
  const id = result.artifacts[0].id
  check(Number.isSafeInteger(id) && id > 0, 'Invalid artifact ID.')
  const info = await api.json('/actions/artifacts/' + id)
  const source = info.workflow_run
  check(info.id === id && info.name === (file.mac ? 'ArgusLens-macos-arm64' : 'ArgusLens-windows') &&
    source.id === run.id && source.repository_id === release.repoID && source.head_repository_id === release.repoID &&
    source.head_branch === 'main' && source.head_sha === release.sha, 'Artifact provenance mismatch.')
  check(info.expired === false && Date.parse(info.expires_at) > Date.now() &&
    /^sha256:[a-f0-9]{64}$/.test(info.digest), 'Expired artifact or missing archive digest.')
  const data = await api.file('/actions/artifacts/' + id + '/zip', info.size_in_bytes)
  check('sha256:' + digest(data) === info.digest, 'Actions archive digest mismatch.')
  return {data, expires:Date.parse(info.expires_at)}
}

export async function prepare(api, release, temp) {
  const directory = join(temp, 'reviewed')
  mkdirSync(directory)
  let expiry = Infinity
  for (const file of release.files) {
    const path = join(directory, file.name)
    const {data, expires} = await artifact(api, release, file)
    expiry = Math.min(expiry, expires)
    // Keep the downloaded ZIP outside the directory passed to upload-artifact.
    const input = join(temp, file.name + '.zip')
    writeFileSync(input, data, {flag:'wx'})
    try {
      execFileSync('python3', ['-I', join(import.meta.dirname,'installer.py'), input, file.original, path, String(limit)],
        {env:{PATH:process.env.PATH}, stdio:'ignore', timeout:60000})
    } catch {
      throw new Error('Invalid installer ZIP, unexpected filename or wrong version.')
    }
    validateInstaller(file, readFileSync(path))
  }
  return expiry
}
