import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

const types = ['feat', 'fix', 'refactor', 'perf', 'docs', 'style', 'test', 'chore', 'build', 'ci', 'ops', 'revert']

export function checkSubject(subject) {
  const match = /^([a-z]+): \S/.exec(subject)
  if (!match || !types.includes(match[1])) {
    throw Error('Use "<type>: <short summary>" with one of ' + types.join(', ') + '.')
  }
  // The handbook recommends 50–72 characters but also gives shorter examples.
  if ([...subject].length > 72) throw Error('Keep the commit subject within 72 characters.')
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
