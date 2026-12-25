// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parse} from 'yaml'
import {checkSquashTitle, checkSubject} from '../scripts/check-commit-message.mjs'

for (const type of ['feat', 'fix', 'refactor', 'perf', 'docs', 'style', 'test', 'chore', 'build', 'ci', 'ops', 'revert']) {
  checkSubject(type + ': update the session list')
}
for (const bad of ['', 'Fix: update totals', 'misc: update totals', 'fix(ui): update totals',
  'fix!: update totals', 'fix:update totals', 'fix:  update totals', 'fix:\tupdate totals', 'fix: ']) {
  assert.throws(() => checkSubject(bad), /<type>/)
}
const limit = 'fix: '.padEnd(72, 'a')
checkSubject(limit)
assert.throws(() => checkSubject(limit + 'b'), /72 characters/)

for (const [number, title] of [
  ['35', 'feat: abbreviate usage counts and model limits across the dashboard'],
  ['71', 'feat: filter mobile Intelligence by type, provider, status and date']
]) {
  checkSubject(title)
  assert.throws(() => checkSquashTitle(title, number), /73\/72 characters.*limit: 66.*by 1 character\./)
}
for (const [number, budget] of [['9', 67], ['10', 66], ['99', 66], ['100', 65], ['1000', 64]]) {
  const title = 'fix: ' + '🔍'.repeat(budget - 5)
  checkSquashTitle(title, number)
  assert.throws(() => checkSquashTitle(title + 'abc', number), /75\/72 characters.*by 3 characters/)
}
for (const number of [undefined, '', '0', '01', '-2', '1.2', '3\n', '1e3', '9007199254740992']) {
  assert.throws(() => checkSquashTitle('fix: update counts', number), /PR_NUMBER/)
}
for (const title of [undefined, '', ' ', 'fix: title\nextra', 'fix: title\r']) {
  assert.throws(() => checkSquashTitle(title, '71'), /PR_TITLE/)
}
assert.throws(() => checkSquashTitle('unknown: change', '71'), /<type>/)

const workflow = parse(readFileSync(new URL('../.github/workflows/check-ssot.yml', import.meta.url), 'utf8'))
for (const event of ['opened', 'edited', 'reopened', 'synchronize']) {
  assert.ok(workflow.on.pull_request.types.includes(event))
}
const preview = workflow.jobs.ssot.steps.find(step => step.run?.includes('--squash'))
assert.equal(preview.env.PR_TITLE, '${{ github.event.pull_request.title }}')
assert.equal(preview.env.PR_NUMBER, '${{ github.event.pull_request.number }}')
assert.doesNotMatch(preview.run, /\$\{\{/)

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
const commit = (failure, message = 'test: verify the session change record') =>
  run('git', ['commit', '-qm', message], failure)
const head = () => git('rev-parse', 'HEAD')
const range = (base, failure) => run(process.execPath, ['scripts/check-ssot.mjs', '--range', base, head()], failure)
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
  mkdirSync(join(cwd, 'scripts'))
  for (const script of ['check-ssot.mjs', 'check-commit-message.mjs']) {
    copyFileSync(new URL('../scripts/' + script, import.meta.url), join(cwd, 'scripts', script))
  }
  for (const hook of ['pre-commit', 'pre-merge-commit', 'commit-msg']) {
    copyFileSync(new URL('../.githooks/' + hook, import.meta.url), join(cwd, '.git/hooks', hook))
  }
  stage(initial)
  commit(/<type>/, 'Start the change record')
  commit(/72 characters/, limit + 'b')
  commit()
  const base = head()
  // The same UTC date is valid for a GitHub-generated commit only.
  const utcRecord = initial.replace('2026-01-02', '2026-01-01')
  stage(utcRecord)
  const tree = git('write-tree')
  const local = git('commit-tree', tree, '-m', 'test: simulate a local date mismatch')
  run(process.execPath, ['scripts/check-ssot.mjs', '--range', '0'.repeat(40), local], /Expected/)
  env.GIT_COMMITTER_EMAIL = 'noreply@github.com'
  const hosted = git('commit-tree', tree, '-m', 'test: simulate a GitHub UTC date')
  run(process.execPath, ['scripts/check-ssot.mjs', '--range', '0'.repeat(40), hosted])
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
  commit(undefined, 'feat: add session search\r\n- Match titles and directories so users can find older sessions.')
  range(base)
  range('0'.repeat(40))
  const single = head()
  // Reproduce an inherited overlong title and a force push whose old tip is gone.
  const inherited = git('commit-tree', tree, '-m', limit + 'b')
  git('update-ref', 'refs/remotes/origin/main', inherited)
  env.BRANCH_PUSH = 'true'
  const checkPush = (before, tip, failure) => run(process.execPath,
    ['scripts/check-ssot.mjs', '--range', before, tip], failure)
  const zero = '0'.repeat(40)
  checkPush(zero, inherited)
  const invalid = git('commit-tree', tree, '-p', inherited, '-m', 'invalid')
  checkPush(zero, invalid, /<type>/)
  checkPush('a'.repeat(40), invalid, /<type>/)
  range(base)
  delete env.BRANCH_PUSH
  checkPush(zero, inherited, /72 characters/)
  const squash = (parent, failure) => run(process.execPath,
    ['scripts/check-ssot.mjs', '--squash', parent, head()], failure)
  env.PR_NUMBER = '71'
  delete env.PR_TITLE
  squash(base, /PR_TITLE/)
  env.PR_TITLE = limit
  squash(base, /78\/72 characters.*by 6 characters/)
  // A title edit must rerun the check against the same commit pair.
  env.PR_TITLE = 'fix: handle "$HOME" and $(exit 1) literally'
  squash(base)
  squash(single, /exactly one change record/)
  git('checkout', '-qb', 'feature')
  const feature = '### 2026-01-02 - Add a filter\n\n- Added a directory filter.\n\n'
  stage(feature + next + initial)
  commit()
  range(base)
  squash(base, /exactly one change record/)
  squash(single)
  const combined = git('commit-tree', git('write-tree'), '-p', base, '-m', 'test: combine two entries')
  run(process.execPath, ['scripts/check-ssot.mjs', '--range', base, combined], /Add one new entry/)
  git('checkout', '-q', '-')
  run('git', ['merge', '--no-ff', 'feature'], /dated merge entry/)
  commit(/Add a new entry/)
  const merge = '### 2026-01-02 - Merge filters\n\n- Combined search and filtering.\n\n'
  stage(merge + feature + next + initial)
  const mergeTree = git('write-tree')
  const mergeTitle = 'Merge pull request #12 from example/feature'
  const checkMerge = (tree, parents, title, failure) => {
    const id = git('commit-tree', tree, ...parents.flatMap(parent => ['-p', parent]), '-m', title)
    run(process.execPath, ['scripts/check-ssot.mjs', '--range', base, id], failure)
  }
  const parents = [head(), 'feature']
  checkMerge(mergeTree, parents, mergeTitle, /<type>/)
  env.GIT_COMMITTER_NAME = 'GitHub'
  env.GIT_COMMITTER_EMAIL = 'noreply@github.com'
  checkMerge(mergeTree, parents, mergeTitle)
  checkMerge(mergeTree, parents, "Merge branch 'main' into feature")
  checkMerge(mergeTree, parents, 'Custom merge title', /<type>/)
  checkMerge(mergeTree, [head()], mergeTitle, /<type>/)
  checkMerge('feature^{tree}', parents, mergeTitle, /Add a new entry/)
  env.GIT_COMMITTER_NAME = 'Test'
  env.GIT_COMMITTER_EMAIL = 'test@example.org'
  commit()
  range(base)
  const validMerge = head()
  git('commit', '--allow-empty', '--no-verify', '-qm', 'test: simulate a missing change record')
  const missed = head()
  stage('### 2026-01-02 - Add sorting\n\n- Sorted sessions by title.\n\n' + merge + feature + next + initial)
  commit()
  range(base, new RegExp(missed))
  // A valid tip cannot hide a malformed subject earlier in the range.
  const badMessage = git('commit-tree', mergeTree, '-p', validMerge + '^1', '-p', validMerge + '^2', '-m', 'Missing type')
  const tip = git('commit-tree', 'HEAD^{tree}', '-p', badMessage, '-m', 'feat: sort sessions by title')
  run(process.execPath, ['scripts/check-ssot.mjs', '--range', base, tip], new RegExp(badMessage + '.*<type>'))
  console.log('Commit message and change record hook and range tests passed.')
} finally {
  rmSync(cwd, {recursive:true, force:true})
}
