// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app, BrowserWindow} from 'electron'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {guide} from '../src/mobile/device-guide/copy.ts'

const directory = mkdtempSync(join(app.getPath('temp'), 'arguslens-device-guide-'))
app.setPath('userData', directory)
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, {recursive:true})

// Simulate release settings only inside this isolated test bundle. Never load a session or contact a service.
const entry = `
  import {createRoot} from 'react-dom/client'
  import {flushSync} from 'react-dom'
  import {LanguageProvider} from './src/mobile/language'
  import {Profile} from './src/mobile/Profile'
  import {dailyBuilds, stableRelease} from './src/mobile/device-guide/downloads'
  window.writes = []
  window.mockClipboard = {writeText:async text=>{window.writes.push(text)}}
  stableRelease.verified = false
  dailyBuilds.selfEnrollment = {}
  stableRelease.selfEnrollment = {Windows:true}
  window.enableDailyMac = () => { dailyBuilds.selfEnrollment = {Mac:true} }
  window.useRelease = () => { stableRelease.verified = true }
  import {AccountIcon} from './src/mobile/AccountIcon'
  import './src/mobile/shell.css'
  let root
  document.addEventListener('DOMContentLoaded', () => { root = createRoot(document.getElementById('root')) })
  window.show = (devices, long = false, selfEnrollment) => flushSync(()=>root.render(
    <LanguageProvider><div className="al-shell auth-shell">
      <header><button className="account-close" autoFocus><AccountIcon name="close"/></button></header>
      <Profile showSetup owner="sample" devices={devices} selfEnrollment={selfEnrollment} logout={()=>{}}
        email={long ? 'sample'.repeat(10)+'@example.test' : 'alex@example.test'}/>
    </div></LanguageProvider>
  ))
`
async function inspect(win, width, height, language) {
  const run = code => win.webContents.executeJavaScript(code)
  const label = guide[language]
  const file = label => join(shots, language+'-'+width+'-'+label+'.png')
  async function check(name) {
    const errors = await run(`Array.from(document.querySelectorAll('html, main, .profile-card, .dg-card *'))
      .filter(e=>!e.matches('.dg-link-row input') && e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>e.outerHTML.slice(0,100))`)
    assert.deepEqual(errors, [], language+' '+width+' '+name+' '+JSON.stringify(errors))
    assert.equal(await run(`Array.from(document.querySelectorAll('.dg-card button, .dg-card summary, .dg-card a'))
      .every(e=>!e.offsetWidth || e.offsetHeight>=44)`), true)
    assert.equal(await run(`(() => {
      const row = document.querySelector('.dg-link-row')
      if (!row) return true
      const field = row.querySelector('input')
      const button = row.querySelector('button').getBoundingClientRect()
      const download = document.querySelector('.dg-download')
      const below = download.getBoundingClientRect()
      const above = row.getBoundingClientRect()
      const input = field.getBoundingClientRect()
      return field.readOnly && field.value === download.href && input.height >= 44 &&
        input.width > 100 && input.right <= button.left && input.top === button.top &&
        below.top > above.bottom && below.left === above.left && below.width === above.width
    })()`), true, name+' link row and download')
    if (shots) {
      await run('window.scrollTo(0,0)')
      await new Promise(resolve => setTimeout(resolve, 90))
      writeFileSync(file(name), (await win.webContents.capturePage()).toPNG())
      const bottom = await run('document.documentElement.scrollHeight - innerHeight')
      if (bottom > 0) {
        await run('window.scrollTo(0,' + bottom + ')')
        await new Promise(resolve => setTimeout(resolve, 90))
        writeFileSync(file(name+'-bottom'), (await win.webContents.capturePage()).toPNG())
      }
    }
  }
  win.setContentSize(width,height)
  await win.loadFile(join(directory,'index.html'))
  await run(`localStorage.setItem('arguslens.mobile.language','${language}'); show([])`)
  const card = () => run("document.querySelector('.dg-card').innerText")
  const checkSteps = async keys => {
    const steps = await run("Array.from(document.querySelectorAll('.dg-steps li strong'),e=>e.innerText)")
    assert.deepEqual(steps, keys.map(key=>label[key]))
    assert.equal((await card()).includes(label.confirmDetails), keys.includes('confirm'))
    assert.ok((await card()).includes(label.retry))
  }
  const click = async selector => {
    await run("document.querySelector('"+selector+"').click()")
  }
  const selection = () => run(`(() => {
    const field = document.querySelector('.dg-link-row input')
    return field.value.slice(field.selectionStart,field.selectionEnd)
  })()`)
  const copy = async path => {
    assert.equal(await run("document.querySelector('.dg-copy').innerText"),label.copy)
    await click('.dg-link-row input')
    assert.equal(await selection(),github+path)
    assert.deepEqual(await run('window.writes'),[])
    await click('.dg-copy')
    assert.deepEqual(await run('window.writes.splice(0)'), [github+path])
    assert.equal(await run("document.querySelector('.dg-copy').innerText"), label.copied)
    assert.ok(!(await card()).includes(label.received))
  }
  const github = 'https://github.com/PengyuW007/arguslens/'
  const links = () => run(`Array.from(document.querySelectorAll('.dg-card a'),a=>[a.href,a.target,a.rel])`)
  const link = path => [github+path, '_blank', 'noopener noreferrer']
  assert.equal(await run('innerWidth'), width)
  assert.equal(await run('innerHeight'), height)
  assert.ok((await card()).includes(label.connect))
  assert.equal(await run("document.querySelectorAll('.dg-heading + [aria-live] > *').length"),0)
  assert.ok(!(await card()).includes(label.optionsDetails))
  assert.ok(!(await card()).includes(label.received))
  assert.ok(!(await card()).includes(label.download))
  assert.ok((await card()).includes(label.github))
  await check('mac')
  await copy('actions/workflows/package-macos.yml')
  await click('.device-guide summary')
  assert.deepEqual(await links(), [link('actions/workflows/package-macos.yml'),
    link('actions/workflows/macos-fallback.yml')])
  assert.ok((await card()).includes(label.phone))
  await checkSteps(['install','checkOptions'])
  assert.ok((await card()).includes(label.optionsDetails))
  await check('help')
  await click('.dg-platform button:last-child')
  assert.deepEqual(await links(), [link('actions/workflows/package-windows.yml')])
  await checkSteps(['install','checkOptions'])
  assert.ok((await card()).includes(label.optionsDetails))
  assert.ok(!(await card()).includes(label.signInDetails))
  assert.ok(!(await card()).includes(label.received))
  await click('.device-guide summary')
  await check('windows')
  await copy('actions/workflows/package-windows.yml')
  const one = {device:'1234abcd',platform:'Windows',status:'Online',received:Date.UTC(2026,11,25,17,30)}
  const old = {device:'9876efab',platform:'Mac',status:'Offline',received:one.received-600000}
  await run('show('+JSON.stringify([one])+')')
  assert.ok((await card()).includes(label.received))
  assert.ok((await card()).includes(label.add))
  assert.deepEqual(await links(), [])
  await check('received')
  await click('.dg-toggle')
  assert.ok(!(await card()).includes(label.optionsDetails))
  await run('show('+JSON.stringify([one,old])+', true)')
  assert.equal(await run("document.querySelectorAll('.dg-device').length"), 2)
  assert.ok((await card()).includes(label.hide))
  await check('another')
  await click('.dg-toggle')
  assert.deepEqual(await links(), [])
  await run('show('+JSON.stringify([old])+')')
  assert.ok(!(await card()).includes(label.received))
  assert.ok((await card()).includes(old.device))
  await click('.device-guide summary')
  assert.ok((await card()).includes(label.retry))
  await check('offline')
  await click('.device-guide summary')
  await run('enableDailyMac(); show([])')
  assert.ok(!(await card()).includes(label.optionsDetails))
  await click('.dg-platform button:first-child')
  assert.ok(!(await card()).includes(label.signInDetails))
  assert.ok(!(await card()).includes(label.optionsDetails))
  assert.ok(!(await card()).includes(label.received))
  await check('auto-mac')
  assert.ok(!(await card()).includes('ArgusLens-macos-arm64'))
  await click('.device-guide summary')
  assert.ok((await card()).includes('ArgusLens-macos-arm64'))
  assert.ok((await card()).includes(label.signInDetails))
  await click('.dg-platform button:last-child')
  await checkSteps(['install','checkOptions'])
  assert.ok(!(await card()).includes(label.signInDetails))
  await run('show([], false, {Mac:true,Windows:true})')
  await click('.dg-platform button:last-child')
  assert.ok((await card()).includes('ArgusLens-windows'))
  assert.ok((await card()).includes(label.signInDetails))
  assert.ok(!(await card()).includes(label.optionsDetails))
  assert.deepEqual(await links(), [link('actions/workflows/package-windows.yml')])
  assert.ok((await card()).includes(label.localOnly))
  await check('auto-windows')
  await click('.device-guide summary')
  await run('useRelease(); show([])')
  assert.deepEqual(await links(), [link('releases/latest/download/ArgusLens-windows-x64.exe')])
  assert.ok((await card()).includes(label.winDownload))
  assert.ok(!(await card()).includes(label.github))
  assert.ok(!(await card()).includes(label.received))
  assert.ok(!(await card()).includes(label.signInDetails))
  await check('direct-windows')
  await copy('releases/latest/download/ArgusLens-windows-x64.exe')
  await check('copied')
  await run('void (window.mockClipboard.writeText = async ()=>{throw Error("Denied")})')
  await click('.dg-copy')
  assert.ok((await card()).includes(label.manualCopy))
  assert.ok(!(await card()).includes(label.copied))
  assert.equal(await selection(),github+'releases/latest/download/ArgusLens-windows-x64.exe')
  await check('manual-copy')
  await run('void (window.mockClipboard.writeText = text=>new Promise(resolve=>{window.finishCopy=resolve}))')
  await click('.dg-copy')
  assert.ok(!(await card()).includes(label.copied))
  await click('.device-guide summary')
  await checkSteps(['install','signIn','confirm'])
  assert.ok((await card()).includes(label.signInDetails))
  await check('windows-steps')
  assert.ok((await card()).includes(label.winInstall))
  assert.ok(!(await card()).includes('Artifacts'))
  await click('.device-guide summary')
  await run('show([], false, {Mac:true, Windows:true})')
  await click('.dg-platform button:first-child')
  assert.deepEqual(await links(), [link('releases/latest/download/ArgusLens-macos-arm64.dmg')])
  assert.ok((await card()).includes(label.macDownload))
  assert.ok(!(await card()).includes(label.github))
  assert.ok(!(await card()).includes(label.signInDetails))
  await run('window.finishCopy()')
  assert.ok(!(await card()).includes(label.copied))
  assert.ok(!(await card()).includes(label.manualCopy))
  await check('direct-mac')
  await run('window.mockClipboard = undefined')
  assert.equal(await selection(),'')
  await click('.dg-copy')
  assert.equal(await selection(),github+'releases/latest/download/ArgusLens-macos-arm64.dmg')
  assert.ok((await card()).includes(label.manualCopy))
  assert.ok(!(await card()).includes(label.copied))
  await run('void (window.mockClipboard = {writeText:async text=>{window.writes.push(text)}})')
  await copy('releases/latest/download/ArgusLens-macos-arm64.dmg')
  assert.ok(!(await card()).includes(label.manualCopy))
  await click('.device-guide summary')
  await checkSteps(['install','signIn','confirm'])
  assert.ok((await card()).includes(label.signInDetails))
  await check('mac-steps')
  assert.ok((await card()).includes(label.macInstall))
  assert.ok(!(await card()).includes(label.expired))
  await click('.device-guide summary')
  await click('.dg-platform button:last-child')
  await run('show('+JSON.stringify([one])+')')
  assert.ok((await card()).includes(label.received))
  assert.ok(!(await card()).includes(label.signInDetails))
  await click('.dg-toggle')
  assert.ok(!(await card()).includes(label.signInDetails))
  await click('.device-guide summary')
  assert.ok((await card()).includes(label.signInDetails))
  await click('.dg-platform button:first-child')
  assert.ok((await card()).includes(label.optionsDetails))
  assert.ok(!(await card()).includes(label.signInDetails))
  assert.equal((await card()).split(label.received).length,2)
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({show:false, frame:false, enableLargerThanScreen:true,
    webPreferences:{partition:'device-guide-test', offscreen:true, backgroundThrottling:false}})
  try {
    await build({stdin:{contents:entry, loader:'tsx', resolveDir:process.cwd()}, bundle:true, jsx:'automatic',
      outfile:join(directory,'app.js'), define:{MOBILE_AUTH:'null', 'navigator.clipboard':'window.mockClipboard'}})
    copyFileSync('src/mobile/index.html', join(directory,'index.html'))
    for (const [width,height] of [[320,640],[375,812],[390,844],[940,650],[1250,820]]) {
      for (const language of ['en','zh']) await inspect(win,width,height,language)
    }
    console.log('Profile guide passed in both languages at all five sizes.')
  } finally {
    win.destroy()
    rmSync(directory,{recursive:true,force:true,maxRetries:3})
  }
}).then(()=>app.quit(), error=>{
  console.error(error)
  app.exit(1)
})
