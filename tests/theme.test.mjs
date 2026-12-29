// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import test from 'node:test'
import {appearance, chooseAppearance, startTheme, subscribeAppearance} from '../src/shared/theme.ts'

test('Appearance follows the system until overridden, including other tabs and storage failures', t => {
  const key = 'arguslens.appearance'
  const values = new Map([[key, 'invalid']])
  const root = {dataset:{}}
  let sync, change
  const media = {matches:false, addEventListener:(_,fn)=>{change=fn}}
  const storage = {
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key)
  }
  const browser = {
    localStorage:storage, document:{documentElement:root, querySelector:()=>null},
    matchMedia:()=>media, window:{addEventListener:(_,fn)=>{sync=fn}}
  }
  Object.assign(globalThis,browser)
  t.after(()=>{for (const name of Object.keys(browser)) delete globalThis[name]})
  startTheme()
  assert.equal(appearance(),'system')
  assert.equal(root.dataset.theme,'light')
  media.matches=true
  change()
  assert.equal(root.dataset.theme,'dark')

  chooseAppearance('light')
  assert.equal(values.get(key),'light')
  change()
  assert.equal(root.dataset.theme,'light')
  startTheme()
  assert.equal(appearance(),'light')
  const seen=[]
  const unsubscribe=subscribeAppearance(()=>seen.push(appearance()))
  sync({storageArea:storage,key:'unrelated',newValue:'dark'})
  sync({storageArea:storage,key,newValue:'dark'})
  sync({storageArea:storage,key:null,newValue:null})
  unsubscribe()
  assert.deepEqual(seen,['dark','system'])
  chooseAppearance('system')
  assert.equal(values.has(key),false)
  assert.equal(root.dataset.theme,'dark')

  const blocked=()=>{throw Error('Storage disabled')}
  storage.getItem=storage.setItem=storage.removeItem=blocked
  startTheme()
  chooseAppearance('light')
  assert.equal(root.dataset.theme,'light')
  chooseAppearance('system')
  assert.equal(root.dataset.theme,'dark')
})
