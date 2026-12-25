// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync} from 'node:fs'
import {checkSquashTitle, checkSubject} from './check-commit-message.mjs'

const file = 'Project_SSOT.md'
const git = (...args) => execFileSync('git', args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
}).trim()

// Git records the committer's offset, which may differ from the runner's time zone.
function stagedDate() {
  const [, seconds, sign, hours, minutes] = git('var', 'GIT_COMMITTER_IDENT')
    .match(/ (\d+) ([+-])(\d\d)(\d\d)$/)
  const offset = Number(sign + '1') * (Number(hours) * 60 + Number(minutes))
  return new Date((Number(seconds) + offset * 60) * 1000).toISOString().slice(0, 10)
}

function entries(text) {
  const sections = text.replace(/\r\n/g, '\n').split(/^## Change history[ \t]*$/m)
  if (sections.length !== 2 || !sections[1].trim().startsWith('### ')) {
    throw Error('Keep one "## Change history" section with the newest entry first.')
  }
  return sections[1].trim().split(/(?=^### )/m).map(entry => entry.trim())
}

function readHistory(revision) {
  if (!git('ls-tree', '--name-only', revision, '--', file)) return []
  return entries(git('show', revision + ':' + file))
}

function validate(current, parents, date) {
  if (!current.length) throw Error('The change record is missing.')
  const [newest, ...older] = current
  const [heading, ...lines] = newest.split('\n')
  const previous = parents.flat()
  if (previous.includes(newest)) {
    throw Error('Add a new entry at the top of Change history.')
  }
  const prefix = '### ' + date + ' - '
  if (!heading.startsWith(prefix)) throw Error('Expected "' + prefix + 'Short description".')
  const title = heading.slice(prefix.length).trim()
  const placeholder = /^(?:todo|tbd|fixme|short description|description|details?|update[ds]?|changes?|test|made some changes|updated the project)[.! ]*$/i
  if (!/[a-z]/i.test(title) || placeholder.test(title)) {
    throw Error('Use a descriptive English heading.')
  }
  const details = lines.filter(line => line.startsWith('- ')).map(line => line.slice(2).trim())
  if (!details.some(line => line !== title && !placeholder.test(line) &&
    !previous.some(entry => entry.split('\n').includes('- ' + line)) &&
    (line.match(/[a-z]+/gi) || []).length >= 3)) {
    throw Error('Add a new "- " bullet explaining what changed in at least three English words.')
  }
  const known = new Set(previous)
  if (known.size && older.some(entry => !known.has(entry))) {
    throw Error('Add one new entry and preserve earlier entries unchanged.')
  }
  // A merge must retain the history of each parent, even when their entries interleave.
  for (const history of parents) {
    let next = 0
    for (const entry of older) if (entry === history[next]) next++
    if (next !== history.length) throw Error('Preserve all earlier entries in their original order.')
  }
}

function checkIndex() {
  const parents = git('rev-parse', '--revs-only', 'HEAD').split('\n').filter(Boolean)
  const mergeHead = git('rev-parse', '--git-path', 'MERGE_HEAD')
  if (existsSync(mergeHead)) parents.push(...readFileSync(mergeHead, 'utf8').trim().split(/\r?\n/))
  if (!git('ls-files', '--stage', '--', file)) throw Error('Stage ' + file + ' with this commit.')
  validate(entries(git('show', ':' + file)), parents.map(readHistory), stagedDate())
  console.log('Staged project change record passed.')
}

function checkRange(base, head) {
  if (![base, head].every(id => /^[a-f0-9]{40,64}$/i.test(id))) throw Error('Expected two full commit IDs.')
  if (process.env.BRANCH_PUSH === 'true' &&
      (/^0+$/.test(base) || !git('rev-parse', '--revs-only', base + '^{commit}'))) {
    // Subtract everything already reachable from main, even on a diverged branch.
    base = git('rev-parse', '--verify', 'refs/remotes/origin/main^{commit}')
  }
  // Exclude the fixed pre-policy history,
  // including the old PR #4 merge that reused its second parent's record.
  const baseline = 'cb329333899cb2f6b12ed129a65cd054d0b929ed'
  const exclude = git('rev-parse', '--revs-only', '^' + baseline + '^{commit}')
  const range = /^0+$/.test(base) ? head : base + '..' + head
  const revisions = exclude ? [range, exclude] : [range]
  const commits = git('log', '--reverse', '--topo-order', '--format=%H %cs %ct %ce%x09%P', ...revisions)
  for (const row of commits.split('\n').filter(Boolean)) {
    const [metadata, parentList] = row.split('\t')
    const [id, date, timestamp, email] = metadata.split(' ')
    const parents = parentList ? parentList.split(' ') : []
    try {
      // %s would fold an adjacent bullet list into the first line.
      const [committer, subject = ''] = git('show', '-s', '--format=%cn%n%B', id).split(/\r?\n/, 2)
      const githubMerge = parents.length === 2 && committer === 'GitHub' && email === 'noreply@github.com' &&
        (/^Merge pull request #\d+ from \S+\/\S+$/.test(subject) || /^Merge branch '.+' into .+$/.test(subject))
      if (!githubMerge) checkSubject(subject)
      const current = readHistory(id)
      const histories = parents.map(readHistory)
      // GitHub can stamp a squash commit with a different offset from its API clock.
      const utc = new Date(Number(timestamp) * 1000).toISOString().slice(0, 10)
      const apiDate = email === 'noreply@github.com' && current[0]?.startsWith('### ' + utc + ' - ')
      const recordDate = apiDate ? utc : date
      // PR #12 combined three same-day entries. Replay them oldest first
      // against the actual parent, retaining all checks for each entry.
      if (id === '07b21111238c0959b49c930d305b21198dd3c53f') {
        validate(current.slice(2), histories, recordDate)
        validate(current.slice(1), [current.slice(2)], recordDate)
        validate(current, [current.slice(1)], recordDate)
      } else {
        validate(current, histories, recordDate)
      }
    } catch (error) {
      throw Error(id + ' — ' + error.message)
    }
  }
  console.log('Commit messages and project change records passed for ' + range)
}

try {
  const args = process.argv.slice(2)
  if (!args.length) checkIndex()
  else if (args[0] === '--range' && args.length === 3) checkRange(args[1], args[2])
  else if (args[0] === '--squash' && args.length === 3) {
    const [, base, preview] = args
    if (![base, preview].every(id => /^[a-f0-9]{40,64}$/i.test(id))) throw Error('Expected two full commit IDs.')
    checkSquashTitle(process.env.PR_TITLE, process.env.PR_NUMBER)
    // GitHub's preview includes base changes that may be absent from the PR branch.
    const current = readHistory(preview)
    const previous = readHistory(base)
    if (current.length !== previous.length + 1) {
      throw Error('A squash must add exactly one change record. Prepare a single commit on the latest base or split the PR.')
    }
    validate(current, [previous], git('show', '-s', '--format=%cs', preview))
    console.log('Squash preview passed.')
  }
  else throw Error('Usage: node scripts/check-ssot.mjs [--range BASE_SHA HEAD_SHA | --squash BASE_SHA PREVIEW_SHA]')
} catch (error) {
  console.error('Commit check — ' + error.message)
  process.exitCode = 1
}
