import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const cwd = mkdtempSync(join(tmpdir(), 'arguslens-ssot-'))
const env = {...process.env}
for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
Object.assign(env, {
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, 'empty.config'),
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.org',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.org',
  GIT_COMMITTER_DATE: '2026-01-02T00:05:00+1300'
})
function run(command, args, failure) {
  const result = spawnSync(command, args, {cwd, env, encoding:'utf8'})
  const output = result.stdout + result.stderr
  assert.equal(result.status, failure ? 1 : 0, output)
  if (failure) assert.match(output, failure)
  return result.stdout.trim()
}
const git = (...args) => run('git', args)
const commit = failure => run('git', ['commit', '-qm', 'Test change'], failure)
const head = () => git('rev-parse', 'HEAD')
const range = (base, failure) => run(process.execPath, ['check-ssot.mjs', '--range', base, head()], failure)
const file = 'Project_SSOT.md'
const header = '## Change history\n\n'
const initial = '### 2026-01-02 - Start the record\n\n- Added the initial project record.\n'
const next = '### 2026-01-02 - Add session search\n\n- Added a session search field.\n\n'
function stage(history) {
  writeFileSync(join(cwd, file), header + history)
  git('add', file)
}

try {
  git('init', '-q')
  copyFileSync(new URL('./check-ssot.mjs', import.meta.url), join(cwd, 'check-ssot.mjs'))
  for (const hook of ['pre-commit', 'pre-merge-commit']) {
    copyFileSync(new URL('./.githooks/' + hook, import.meta.url), join(cwd, '.git/hooks', hook))
  }
  stage(initial)
  commit()
  const base = head()
  // The same UTC date is valid for a GitHub-generated commit only.
  const utcRecord = initial.replace('2026-01-02', '2026-01-01')
  stage(utcRecord)
  const tree = git('write-tree')
  const local = git('commit-tree', tree, '-m', 'Local date mismatch')
  run(process.execPath, ['check-ssot.mjs', '--range', '0'.repeat(40), local], /Expected/)
  env.GIT_COMMITTER_EMAIL = 'noreply@github.com'
  const hosted = git('commit-tree', tree, '-m', 'GitHub UTC date')
  run(process.execPath, ['check-ssot.mjs', '--range', '0'.repeat(40), hosted])
  env.GIT_COMMITTER_EMAIL = 'test@example.org'
  stage(initial)
  writeFileSync(join(cwd, 'example.txt'), 'New feature')
  git('add', 'example.txt')
  writeFileSync(join(cwd, file), header + next + initial)
  commit(/Add a new entry/) // The unstaged entry must not count.
  stage(next.replace('2026-01-02','2026-01-01') + initial)
  commit(/Expected "### 2026-01-02/)
  stage(next.split('- Added')[0] + initial)
  commit(/bullet/)
  stage(next.replace('Added a session search field.', 'TODO') + initial)
  commit(/bullet/)
  stage(next.replace('Add session search', 'Short description') + initial)
  commit(/descriptive English heading/)
  stage(next)
  commit(/Preserve all earlier entries/)
  stage(next + initial.replace('initial', 'edited'))
  commit(/preserve earlier entries unchanged/)
  stage(next + initial)
  commit()
  range(base)
  git('checkout', '-qb', 'feature')
  const feature = '### 2026-01-02 - Add a filter\n\n- Added a directory filter.\n\n'
  stage(feature + next + initial)
  commit()
  git('checkout', '-q', '-')
  run('git', ['merge', '--no-ff', 'feature'], /dated merge entry/)
  commit(/Add a new entry/)
  const merge = '### 2026-01-02 - Merge filters\n\n- Combined search and filtering.\n\n'
  stage(merge + feature + next + initial)
  commit()
  range(base)
  git('commit', '--allow-empty', '--no-verify', '-qm', 'Missing change record')
  const missed = head()
  stage('### 2026-01-02 - Add sorting\n\n- Sorted sessions by title.\n\n' + merge + feature + next + initial)
  commit()
  range(base, new RegExp(missed))
  console.log('Change record hook and commit range tests passed.')
} finally {
  rmSync(cwd, {recursive:true, force:true})
}
