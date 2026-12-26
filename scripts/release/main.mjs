// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {appendFileSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {check, github} from './github.mjs'
import {authorize, inputs, publish, verify} from './release.mjs'

const phase = process.argv[2]
const env = process.env
const report = line => {
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, line + '\n\n')
  else console.log(line)
}

try {
  const release = inputs(env, phase, JSON.parse(readFileSync('package.json', 'utf8')))
  if (phase === 'verify') {
    for (const delay of [0, 15000, 45000]) {
      await wait(delay)
      try {
        await verify(github(), release, report)
        break
      } catch (error) {
        if (delay === 45000) throw error
      }
    }
  } else {
    check(env.GH_TOKEN, 'Missing job token.')
    const api = github(env.GH_TOKEN)
    await authorize(api, release)
    if (phase === 'prepare') {
      const {prepare} = await import('./prepare.mjs')
      const expiry = await prepare(api, release, env.RUNNER_TEMP)
      appendFileSync(env.GITHUB_OUTPUT, 'expires=' + expiry + '\n')
    } else {
      await publish(api, release, join(env.RUNNER_TEMP,'reviewed'), report, Number(env.BUILD_EXPIRY))
    }
  }
} catch (error) {
  console.error(error.message)
  report('Blocked. Do not activate mobile downloads. Inspect the release and tag before any new dispatch. ' +
    'Use verify for a published release. See the recovery steps in RELEASE.md.')
  process.exitCode = 1
}
