// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join, resolve} from 'node:path'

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
  const ui = ['src/mobile/intelligence/style.css', 'src/mobile/Monitor.tsx',
    'src/mobile/translations.ts', 'src/mobile/reading-display.ts']
  const contract = ['supabase/migrations/example.sql', 'supabase/functions/mac-sync/index.ts',
    'src/mobile/auth-client.ts', 'src/mobile/reader.ts', 'src/mobile/readings.ts',
    'src/main/desktop.ts', 'src/main/monitor.ts', 'src/shared/desktop.ts',
    'src/shared/task-sync.ts', 'scripts/mobile-auth.mjs']
  for (const file of [...ui, ...contract]) stage(file, 'original')
  const approved = revision()
  for (const file of ui) stage(file, 'new presentation')
  assert.equal(revision(), approved)
  for (const file of contract) {
    stage(file, 'new contract')
    assert.notEqual(revision(), approved, file)
    stage(file, 'original')
  }
  assert.equal(revision(), approved)
})
