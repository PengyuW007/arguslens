import {app, BrowserWindow} from 'electron'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {copyFileSync, mkdtempSync, rmSync} from 'node:fs'
import {join} from 'node:path'

const directory = mkdtempSync(join(app.getPath('temp'), 'arguslens-mobile-auth-'))
app.setPath('userData', directory)

async function checkLayout() {
  const find = selector => document.querySelector(selector)
  async function waitFor(selector) {
    for (let i = 0; !find(selector); i++) {
      if (i === 300) throw Error('Expected ' + selector)
      await new Promise(resolve => setTimeout(resolve, 10))
    }
  }
  const geometry = () => Array.from(document.querySelectorAll(
    'header, .auth-languages, main, h1, h2, main p, section, bdi, dialog, fieldset, button, input, .auth-divider, [role=status]'
  ), node => {
    const {x, y, width, height} = node.getBoundingClientRect()
    return [node.tagName, x, y, width, height]
  })

  await waitFor('.primary')
  const checks = []
  for (const state of ['login', 'error', 'register']) {
    if (state === 'error') {
      find('.primary').click()
      await waitFor('[role=status]')
    }
    if (state === 'register') {
      find('.auth-mode').click()
      await waitFor('input[autocomplete=new-password]')
    }
    const email = find('[name=email]')
    const password = find('[name=password]')
    for (const [input, value] of [[email, 'sample@example.test'], [password, 'test-password']]) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', {bubbles:true}))
    }
    password.focus()
    for (const language of ['en', 'zh', 'en']) {
      find('.auth-languages [lang^=' + language + ']').click()
      await waitFor('html[lang^=' + language + '] .auth-languages [aria-pressed=true][lang^=' + language + ']')
      if (!document.documentElement.lang.startsWith(language) || !find('h1').innerText.trim()) throw Error('Missing heading')
      if (document.documentElement.scrollWidth > innerWidth) throw Error('Horizontal overflow')
      if (email.value !== 'sample@example.test' || password.value !== 'test-password' ||
          document.activeElement !== password) throw Error('Language change interrupted input')
      checks.push(geometry())
    }
  }
  find('.auth-mode').click()
  await waitFor('input[autocomplete=current-password]')
  window.fetch = async () => Response.json({
    user:{id:'sample', email:'a-long-mobile-account-name-for-layout@example.test'},
    access_token:'sample', refresh_token:'synthetic', expires_in:3600
  })
  find('[name=password]').value = 'test-password'
  find('.primary').click()
  await waitFor('.account-open')
  find('.account-open').click()
  await waitFor('.profile-exit')
  for (const scope of ['header', 'dialog']) {
    if (scope === 'dialog') {
      find('.profile-exit').click()
      await waitFor('dialog[open]')
    }
    for (const lang of ['en','zh','en']) {
      find(scope + ' .auth-languages [lang^=' + lang + ']').click()
      await waitFor('html[lang^=' + lang + ']')
      if (document.documentElement.scrollWidth > innerWidth) throw Error('Profile overflow')
      checks.push(geometry())
    }
  }
  find('.profile-actions button:first-child').click()
  if (find('dialog[open]')) throw Error('Cancel did not close the dialog')
  find('.profile-exit').click()
  find('.profile-actions button:last-child').click()
  await waitFor('.primary')
  return checks
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({show:false, frame:false, enableLargerThanScreen:true,
    webPreferences:{partition:'mobile-auth-test', offscreen:true, backgroundThrottling:false}})
  try {
    // Build only the local test shell. Never read deployment variables or replace a preview.
    const placeholder = './src/mobile/Placeholder.tsx'
    await build({
      entryPoints:['src/mobile/index.tsx'], bundle:true, jsx:'automatic', outfile:join(directory, 'app.js'),
      alias:{'mobile-usage':placeholder, 'mobile-intelligence':placeholder},
      define:{SERVICE:'"https://auth.example.test"',PUBLIC_KEY:'"sb_publishable_mock"',MOBILE_AUTH:JSON.stringify({url:'https://auth.example.test', key:'sb_publishable_mock',
        providers:['google','github']})},
      banner:{js:"window.fetch = async () => Response.json({}, {status:400});"}
    })
    for (const file of ['index.html', '192.png']) copyFileSync('src/mobile/' + file, join(directory, file))
    for (const [width,height] of [[320,640],[390,844],[940,650],[1250,820]]) {
      win.setContentSize(width,height)
      await win.loadFile(join(directory, 'index.html'))
      const checks = await win.webContents.executeJavaScript('(' + checkLayout + ')().catch(e => e.stack)')
      if (typeof checks === 'string') throw Error(checks)
      for (let i = 0; i < checks.length; i += 3) {
        assert.deepEqual(checks[i], checks[i+1], 'Layout shifted at width ' + width)
        assert.deepEqual(checks[i], checks[i+2], 'Layout changed after switching back')
      }
    }
    console.log('Mobile authentication and profile layouts stayed stable in both languages.')
  } finally {
    win.destroy()
    rmSync(directory,{recursive:true,force:true,maxRetries:3})
  }
}).then(() => app.quit(), error => {
  console.error(error)
  app.exit(1)
})
