// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'

// Use the entire staged security boundary, including file modes and deletions.
// A later presentation change must never clear a pending security review.
const protectedPaths = [
  'supabase', 'src/main/intelligence.ts', 'src/shared/news.ts', 'src/shared/connections.ts', 'src/main/main.ts', 'src/main/desktop.ts', 'src/main/desktop-auth.ts',
  'src/main/monitor.ts', 'src/main/mac-sync.ts', 'src/main/mac-key.swift',
  'src/shared/desktop.ts', 'src/shared/task-sync.ts', 'src/preload',
  'src/mobile/direct', 'src/mobile/auth-client.ts', 'src/mobile/auth.tsx', 'src/mobile/reader.ts',
  'src/mobile/index.tsx', 'src/mobile/index.html', 'src/mobile/sw.js', 'src/mobile/release.tsx',
  'scripts/mobile*.mjs', '.github/workflows/mobile-pages.yml', ':(exclude)**/*.md'
]
const git = (...args) => execFileSync('git', args)
const inputs = git('ls-files', '--stage', '-z', '--', ...protectedPaths)
const hash = createHash('sha256').update('mobile-security-v2').update(inputs)
// Escalate new network or session access even in a display module.
const sensitive = /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|sessionStorage|Authorization|access_token|refresh_token|ticket|indexedDB)\b|\.access\b/
const files = git('ls-files','--stage','-z','--','src/mobile','src/shared').toString().split('\0')
for (const entry of files) {
  if (!entry || !/\.[cm]?[jt]sx?$/.test(entry)) continue
  const [mode, blob] = entry.split(' ')
  if (mode !== '100644' || sensitive.test(git('cat-file','blob',blob).toString())) hash.update(entry+'\0')
}
const revision = hash.digest('hex')
if (process.argv[2] !== '--tier') {
  console.log(revision)
} else {
  const base = process.argv[3]
  const paths = /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base)
    ? git('diff','--no-renames','--name-only','-z',base,'HEAD').toString().split('\0').filter(Boolean) : []
  const visual = paths.length && paths.every(path =>
    /^(src\/mobile\/.*\.(css|png)|src\/mobile\/(translations|reading-display)\.ts|.*\.md)$/.test(path))
  console.log(process.env.APPROVED !== revision ? 'manual' : visual ? 'presentation' : 'verified')
}
