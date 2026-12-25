// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {parse} from 'yaml'

const workflow = parse(readFileSync(new URL('../.github/workflows/macos-fallback.yml', import.meta.url), 'utf8'))
const {watch, hosted} = workflow.jobs

test('isolate cancellation permission and package the triggering Mac revision', () => {
  assert.deepEqual(watch.permissions, {actions:'write'})
  assert.equal(watch.steps.length, 1)
  assert.deepEqual(hosted.permissions, {contents:'read'})
  assert.equal(hosted.steps[0].with.ref, '${{ github.event.workflow_run.head_sha }}')
  assert.equal(hosted['runs-on'], 'macos-15')
})

test('simulate the recovery workflow without contacting GitHub or waiting for a runner', {skip:process.platform === 'win32'}, t => {
  const cwd = mkdtempSync(join(tmpdir(), 'argus-watch-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const output = join(cwd, 'output')
  const script = `
    sleep() { echo tick >> ticks; }
    gh() {
      case "$*" in
        *"/cancel"*) echo cancel >> calls ;;
        *"/jobs"*) echo "$ASSIGNED" ;;
        *) if (( attempt >= FINISH )); then echo "$RESULT"; else echo in_progress; fi ;;
      esac
    }
  ` + watch.steps[0].run
  function simulate(result, finish, assigned, recover, cancel, ticks) {
    for (const file of ['ticks','calls','output']) writeFileSync(join(cwd,file), '')
    const proc = spawnSync('bash', ['-c', script], {cwd,encoding:'utf8',env:{
      SOURCE_RUN:'123',GITHUB_REPOSITORY:'sample/project',GITHUB_OUTPUT:output,
      ASSIGNED:String(assigned),RESULT:result,FINISH:String(finish)
    }})
    assert.equal(proc.status, 0, proc.stderr)
    assert.equal(readFileSync(output,'utf8').trim(), recover ? 'recover=true' : '')
    assert.equal(readFileSync(join(cwd,'calls'),'utf8').trim(), cancel ? 'cancel' : '')
    assert.equal(readFileSync(join(cwd,'ticks'),'utf8'), 'tick\n'.repeat(ticks))
  }
  simulate('success', 8, true, false, false, 8)
  simulate('cancelled', 2, false, false, false, 2)
  simulate('failure', 9, true, true, false, 9)
  simulate('timed_out', 1, true, true, false, 1)
  simulate('queued', 0, false, true, true, 6)
  simulate('in_progress', 0, true, true, true, 72)
})
