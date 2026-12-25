// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'

// Bind the operator's rollout confirmation to the backend and reader contract.
const inputs = execFileSync('git', ['ls-files', '--stage', '--',
  'supabase', 'src/main/desktop.ts', 'src/shared/desktop.ts', 'src/mobile/reader.ts',
  'src/main/monitor.ts', 'src/shared/task-sync.ts',
  'src/mobile/readings.ts', 'src/mobile/auth-client.ts', 'scripts/mobile-auth.mjs',
  ':(exclude)**/*.md'])
console.log(createHash('sha256').update(inputs).digest('hex'))
