// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

export function sourceURL(head, dirty, release) {
  if (release && release !== head) throw Error('Release commit differs from checkout')
  if (dirty && release) throw Error('Release requires a clean source tree')
  if (dirty || !head) return null
  if (!/^[0-9a-f]{40}$/.test(head)) throw Error('Invalid source revision')
  return 'https://github.com/PengyuW007/arguslens/tree/' + head
}

export function legalDefines(release) {
  const git = (...args) => execFileSync('git', args, {encoding:'utf8', stdio:['ignore','pipe','ignore']}).trim()
  const archive = '$Format:%H$'
  let head, dirty = true
  try {
    if (/^[0-9a-f]{40}$/.test(archive)) {
      head = archive
      dirty = false
    } else {
      head = git('rev-parse','HEAD')
      dirty = !!git('status','--porcelain','--','src','scripts','package.json','LICENSE','NOTICE','THIRD_PARTY_NOTICES.md')
    }
  } catch {
    // Local source archives can be built without Git.
  }
  const read = file => readFileSync(file,'utf8')
  return {ARGUS_LEGAL:JSON.stringify({
    url:sourceURL(head,dirty,release),
    license:read('LICENSE'), notice:read('NOTICE'), thirdParty:read('THIRD_PARTY_NOTICES.md')
  })}
}
