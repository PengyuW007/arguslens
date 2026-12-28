// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {menuIdentity,nameInitial} from '../src/shared/accountIdentity.ts'

test('Account menus retain one name grapheme and mask the email independently',()=>{
  // Check a Han surname and an initial with a combining accent.
  assert.equal(nameInitial({full_name:' \u738b\u660e',name:'Alex'}),'\u738b')
  assert.equal(nameInitial({full_name:123,name:'e\u0301va'}),'E\u0301')
  assert.deepEqual(menuIdentity('alexander@example.org',nameInitial({given_name:'Sam'})),
    {avatar:'S',address:'al•••r@example.org'})
})

test('Missing metadata, short addresses and sign-out never reuse another identity',()=>{
  assert.deepEqual(menuIdentity('b@example.org',nameInitial({name:' '})),{avatar:'B',address:'b•••@example.org'})
  assert.deepEqual(menuIdentity('invalid'),{avatar:undefined})
  assert.deepEqual(menuIdentity(undefined,'S'),{avatar:'S'})
  assert.deepEqual(menuIdentity(),{avatar:undefined})
})
