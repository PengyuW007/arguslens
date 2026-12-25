// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

const types = ['feat', 'fix', 'refactor', 'perf', 'docs', 'style', 'test', 'chore', 'build', 'ci', 'ops', 'revert']

const subjectLimit = 72

export function checkSubject(subject) {
  const match = /^([a-z]+): \S/.exec(subject)
  if (!match || !types.includes(match[1])) {
    throw Error('Use "<type>: <short summary>" with one of ' + types.join(', ') + '.')
  }
  // The handbook recommends 50–72 characters but also gives shorter examples.
  if ([...subject].length > subjectLimit) throw Error(`Keep the commit subject within ${subjectLimit} characters.`)
}

export function checkSquashTitle(title, number) {
  if (typeof number !== 'string' || !/^[1-9][0-9]*$/.test(number) || !Number.isSafeInteger(Number(number))) {
    throw Error('Set PR_NUMBER to a positive integer.')
  }
  if (typeof title !== 'string' || !title.trim() || /[\r\n\u2028\u2029]/.test(title)) {
    throw Error('Set PR_TITLE to a nonempty single line.')
  }
  const suffix = ` (#${number})`
  const subject = title + suffix
  const length = [...subject].length
  if (length > subjectLimit) {
    const excess = length - subjectLimit
    throw Error(`Squash subject for #${number} is ${length}/${subjectLimit} characters. ` +
      `PR title limit: ${subjectLimit - suffix.length}. Shorten it by ${excess} character${excess === 1 ? '' : 's'}.`)
  }
  checkSubject(subject)
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  try {
    // Ignore Git's editor instructions and staged file list.
    const message = execFileSync('git', ['stripspace', '--strip-comments'], {
      input: readFileSync(process.argv[2]), encoding: 'utf8'
    })
    checkSubject(message.split(/\r?\n/, 1)[0])
  } catch (error) {
    console.error('Commit message — ' + error.message + ' See README.md under Commit messages.')
    process.exitCode = 1
  }
}
