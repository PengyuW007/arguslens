// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import {execFileSync, spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import test from 'node:test'

const bash = process.platform === 'win32'
  ? resolve(execFileSync('git',['--exec-path'],{encoding:'utf8'}).trim(),'../../../bin/bash.exe')
  : 'bash'
const images = [
  'docker.io/library/postgres:17',
  'docker.io/axllent/mailpit:v1.22.3@sha256:f7f7c31de4de59540ad6515a0ca057a77525bca2069b6e747d873ca66c10fe08',
  'docker.io/supabase/gotrue:v2.186.0@sha256:f2112b9289422f205df4ea15b8b550d425ae42528ea54521faa32cc7b62490de',
  'docker.io/postgrest/postgrest:v14.3@sha256:7c5840727ad683b0fdbfb9810930665b34f8b44884a4dc740aa8844748a2b85e'
]

// Keep the call trace separate from captured pull errors and cleanup redirection.
// Each Mailpit pull consumes one simulated error from stdin until EOF.
function simulate(errors=[], failure='') {
  const result = spawnSync(bash,['--noprofile','--norc','-c',`
    exec 3>&1
    docker(){
      case "$1" in
        pull)
          echo "pull $3" >&3
          if [[ "$3" == *mailpit* ]] && IFS= read -r message; then
            echo "private-output"
            echo "$message private-diagnostic" >&2
            return 17
          fi ;;
        run)
          [[ "$2" == --pull=never ]] || return 42
          echo "run \${!#}" >&3
          if [[ "$FAIL" == run ]]; then return 18; fi ;;
        exec) cat >/dev/null ;;
        network) echo "network $2" >&3 ;;
        rm) echo "cleanup $2 $#" >&3 ;;
        *) return 43 ;;
      esac
    }
    openssl(){ echo synthetic-jwt; }
    sleep(){ echo "sleep $1" >&3; }
    node(){ echo "$*" >&3; [[ "$FAIL" != test ]]; }
    source scripts/test-desktop-local.sh
  `],{encoding:'utf8',env:{...process.env,FAIL:failure},input:errors.map(e=>e+'\n').join('')})
  if (result.error) throw result.error
  assert.doesNotMatch(result.stdout+result.stderr,/private-output|private-diagnostic|synthetic-jwt/)
  return {status:result.status, trace:result.stdout.trim().split(/\r?\n/), log:result.stderr}
}

const pulls = images.map(image=>'pull '+image)
const cleanup = ['cleanup -fv 6','network rm']
test('Only the failed pull backs off before one isolated desktop test and cleanup',()=>{
  const {status,trace,log} = simulate(['503 Service Unavailable','TLS handshake timeout'])
  assert.equal(status,0,log)
  assert.deepEqual(trace,[
    pulls[0],pulls[1],'sleep 5',pulls[1],'sleep 10',pulls[1],...pulls.slice(2),'network create',
    'run '+images[0],'run '+images[1],'sleep 3','run '+images[2],'sleep 3','run '+images[3],'sleep 2',
    'tests/desktop-local.mjs',...cleanup
  ])
  assert.match(log,/attempt 1\/3, exit 17, temporary registry error/)
  assert.match(log,/attempt 2\/3, exit 17, network interruption/)
})

test('Exhausted or permanent failures stop before allocating services',()=>{
  const {status,trace,log} = simulate(Array(3).fill('429 Too Many Requests'))
  assert.equal(status,17)
  assert.deepEqual(trace,[pulls[0],pulls[1],'sleep 5',pulls[1],'sleep 10',pulls[1]])
  assert.match(log,/attempt 3\/3/)
  for (const error of ['unauthorized','manifest unknown','digest mismatch','no space left on device',
    '429 Too Many Requests: pull rate limit exceeded','denied: Data limit exceeded']) {
    const result = simulate([error])
    assert.equal(result.status,17,error)
    assert.deepEqual(result.trace,pulls.slice(0,2),error)
  }
})

test('Container and test failures propagate and clean up without retrying',()=>{
  for (const fail of ['run','test']) {
    const {status,trace} = simulate([],fail)
    assert.equal(status,fail==='run'?18:1)
    assert.deepEqual(trace.slice(0,5),[...pulls,'network create'])
    assert.equal(trace.filter(line=>line.startsWith('run ')).length,fail==='run'?1:4)
    assert.equal(trace.filter(line=>line==='tests/desktop-local.mjs').length,fail==='run'?0:1)
    assert.deepEqual(trace.slice(-2),cleanup)
  }
})
