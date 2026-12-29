// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join, matchesGlob, resolve} from 'node:path'
import {parse} from 'yaml'

test('Desktop integration scripts trigger Mobile Pages checks only on pull requests',()=>{
  const {on,jobs} = parse(readFileSync('.github/workflows/mobile-pages.yml','utf8'))
  const checks = ['scripts/test-desktop-local.sh','tests/desktop-local.mjs','tests/desktop-pulls.test.mjs',
    'tests/mobile-backend.test.mjs','tests/mobile-direct-ui.mjs','tests/mobile-release.mjs']
  assert.deepEqual(on.pull_request.paths,[...on.push.paths,...checks])
  for (const file of checks) {
    assert.ok(!on.push.paths.some(pattern=>matchesGlob(file,pattern)),file)
  }
  const steps = jobs.mobile.steps
  const isolation = steps.find(step=>step.run==='bash scripts/test-desktop-local.sh')
  assert.equal(isolation.if,"steps.policy.outputs.tier != 'presentation'")
  assert.ok(!isolation['continue-on-error'])
  const gate = steps.findIndex(step=>step.run?.includes('revision=$(node scripts/mobile-backend.mjs)'))
  assert.ok(gate>steps.indexOf(isolation))
  assert.match(steps[gate].run,/\$revision" != "\$APPROVED"/)
  for (const step of steps.slice(gate)) {
    assert.equal(step.if,"github.event_name == 'push' && github.ref == 'refs/heads/main'")
  }
})

test('Mobile presentation edits reuse approval while backend and reader edits invalidate it', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'argus-mobile-revision-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const env = {...process.env}
  // Never reuse the parent repository's index, including when run from a hook.
  for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR']) delete env[key]
  const run = (command, ...args) => execFileSync(command, args, {cwd, env, encoding:'utf8'}).trim()
  run('git', 'init', '--quiet')
  const revision = () => run(process.execPath, resolve('scripts/mobile-backend.mjs'))
  const stage = (file, text) => {
    mkdirSync(dirname(join(cwd, file)), {recursive:true})
    writeFileSync(join(cwd, file), text)
    run('git', 'add', '--', file)
  }
  const display = 'src/mobile/ProviderReading.tsx'
  const ui = ['src/mobile/intelligence/style.css', 'src/mobile/Monitor.tsx', display,
    'src/mobile/readings.ts', 'src/mobile/polling.ts', 'src/mobile/translations.ts', 'src/mobile/reading-display.ts']
  const contract = ['src/main/intelligence.ts', 'src/shared/news.ts', 'src/shared/connections.ts',
    'supabase/migrations/example.sql', 'supabase/functions/mac-sync/index.ts',
    'src/mobile/direct/index.tsx', 'src/mobile/auth-client.ts', 'src/mobile/reader.ts', 'src/mobile/sw.js',
    'src/mobile/direct/client.ts', 'src/mobile/direct/readings.ts', 'src/mobile/direct/availability.ts',
    'src/mobile/direct/labels.ts', 'src/mobile/direct/style.css',
    'src/main/main.ts', 'src/preload/preload.ts', 'src/main/mac-sync.ts',
    '.github/workflows/mobile-pages.yml', 'scripts/mobile-backend.mjs',
    'src/main/desktop.ts', 'src/main/monitor.ts', 'src/shared/desktop.ts',
    'src/shared/task-sync.ts', 'scripts/mobile-auth.mjs']
  for (const file of [...ui, ...contract]) stage(file, 'original')
  const approved = revision()
  const commit = () => run('git','-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','fixture')
  commit()
  const base = run('git','rev-parse','HEAD')
  const tier = (from=base) => run(process.execPath, resolve('scripts/mobile-backend.mjs'),'--tier',from)
  env.APPROVED = approved
  stage(ui[0],'new styles')
  commit()
  assert.equal(tier(),'presentation')
  const styles = run('git','rev-parse','HEAD')
  stage(display,readFileSync(display,'utf8'))
  commit()
  assert.equal(revision(),approved)
  assert.equal(tier(styles),'verified')
  for (const access of ['sessionStorage.getItem(key)','session.access','item.ticket','fetch(url)']) {
    stage(display,access)
    assert.notEqual(revision(),approved,access)
  }
  stage(display,'display only')
  stage('src/mobile/polling.ts','new timer')
  commit()
  assert.equal(tier(),'verified')
  stage(ui[1],'fetch(url)')
  commit()
  assert.equal(tier(),'manual')
  const pending = run('git','rev-parse','HEAD')
  stage(ui[0],'more styles')
  commit()
  assert.equal(tier(pending),'manual')
  delete env.APPROVED
  for (const file of ui) stage(file, 'new presentation')
  assert.equal(revision(), approved)
  assert.equal(tier(),'manual')
  for (const file of contract) {
    stage(file, 'new contract')
    assert.notEqual(revision(), approved, file)
    stage(file, 'original')
  }
  assert.equal(revision(), approved)
})
