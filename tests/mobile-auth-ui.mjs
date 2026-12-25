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
  )).filter(node=>!node.closest('#brand-menu')).map(node => {
    const {x, y, width, height} = node.getBoundingClientRect()
    return [node.tagName, x, y, width, height]
  })

  await waitFor('.primary')
  async function expand() {
    find('.brand-trigger').click()
    await waitFor('.brand-trigger[aria-expanded=true]')
    const panel = find('#brand-menu:popover-open').getBoundingClientRect()
    const anchor = find('.brand-trigger').getBoundingClientRect()
    if (panel.left !== anchor.left || panel.top < anchor.bottom || panel.right > innerWidth ||
        panel.bottom > innerHeight) throw Error('Menu outside viewport')
  }
  await expand()
  find('.account-open').click()
  if (document.activeElement !== find('[name=email]')) throw Error('Missing sign-in focus')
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
    window.scrollTo(0,0)
    await expand()
    password.focus()
    for (const language of ['en', 'zh', 'en']) {
      find('.auth-languages [lang^=' + language + ']').click()
      await waitFor('html[lang^=' + language + '] .auth-languages [aria-pressed=true][lang^=' + language + ']')
      if (!document.documentElement.lang.startsWith(language) || !find('h1').innerText.trim()) throw Error('Missing heading')
      if (document.documentElement.scrollWidth > innerWidth) throw Error('Horizontal overflow')
      if (email.value !== 'sample@example.test' || password.value !== 'test-password' ||
          document.activeElement !== password) throw Error('Language change interrupted input '+state+' '+document.activeElement.tagName)
      checks.push(geometry())
    }
    find('.brand-trigger').click()
    await waitFor('.brand-trigger[aria-expanded=false]')
  }
  find('.auth-mode').click()
  await waitFor('input[autocomplete=current-password]')
  window.fetch = async url => url.endsWith("/read_monitor") ? Response.json({owner:"sample",now:Date.now(),devices:[]}) : Response.json({
    user:{id:'sample', email:'a-long-mobile-account-name-for-layout@example.test'},
    access_token:'sample', refresh_token:'synthetic', expires_in:3600
  })
  find('[name=password]').value = 'test-password'
  find('.primary').click()
  await waitFor('nav')
  const action = '.reader-bar button'
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  if (find(action).textContent || !find(action + ' svg')) throw Error('Expected icon-only refresh')
  const success = window.fetch
  let finish
  window.fetch = () => new Promise(resolve => {finish = resolve})
  find(action).click()
  await waitFor(action + '[aria-busy=true]:disabled')
  finish(new Response(null,{status:503}))
  await waitFor(action + '[aria-label="Retry"]:enabled')
  if (find(action).textContent !== 'Retry') throw Error('Missing retry text')
  await expand()
  if (!find('.account-open small').textContent.includes('Sync unavailable')) throw Error('Missing sync error')
  history.back()
  await waitFor('.brand-trigger[aria-expanded=false]')
  const now = Date.now()
  const devices = [now, now-200000].map((received,index)=>({
    device:'test-'+index, platform:'Windows', received,
    payload:{collected:received, tasks:[], updates:[], meters:[]}
  }))
  window.fetch = async () => Response.json({owner:'sample', now, devices})
  find(action).click()
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  await expand()
  if (find('.account-open small').textContent !== 'Some devices offline · 1 device online')
    throw Error('Expected only the fresh device')
  find('.brand-trigger').click()
  await waitFor('.brand-trigger[aria-expanded=false]')
  window.fetch = success
  find(action).click()
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  function checkIcon(selector, label) {
    const button = find(selector)
    if (button.textContent || button.getAttribute('aria-label') !== label ||
        !button.querySelector('svg[aria-hidden=true]') || button.offsetWidth < 44 || button.offsetHeight < 44)
      throw Error('Invalid icon button ' + selector)
  }
  for (const page of ['usage','intelligence','quota']) {
    location.hash = page
    await waitFor('nav [aria-current][href="#' + page + '"]')
    for (const lang of ['en','zh','en']) {
      window.scrollTo(0,0)
      await expand()
      const group = find('header .auth-languages')
      if (group.textContent !== '\u4e2d\u6587English') throw Error('Unexpected language options')
      group.querySelector('[lang^=' + lang + ']').click()
      await waitFor('html[lang^=' + lang + '] header [aria-pressed=true][lang^=' + lang + ']')
      if (localStorage.getItem('arguslens.mobile.language') !== lang || location.hash !== '#' + page)
        throw Error('Language preference or route lost')
      if (!find('.account-open small').textContent.includes('0')) throw Error('Expected no online devices')
      if (document.documentElement.scrollWidth > innerWidth || find('header').offsetHeight > 80)
        throw Error('Header overflow')
      if (page !== 'quota') {
        find('#brand-menu button[aria-haspopup]').click()
        await waitFor('dialog[open]')
        if (!find('dialog bdi').textContent) throw Error('Missing running version')
        find('dialog button').click()
        await waitFor('.brand-trigger[aria-expanded=false]')
        continue
      }
      find('.account-open').click()
      await waitFor('.profile-exit')
      checkIcon('.account-close', lang === 'zh' ? '\u5173\u95ed' : 'Close')
      if (document.activeElement !== find('.account-close') || find('.auth-languages') ||
          document.documentElement.scrollWidth > innerWidth) throw Error('Invalid profile controls')
      find('.profile-exit').click()
      await waitFor('dialog[open]')
      for (const selector of ['.profile-exit','.profile-actions button:last-child']) {
        if (!find(selector).innerText.trim() || !find(selector + ' svg')) throw Error('Missing sign-out action')
      }
      find('.profile-actions button:first-child').click()
      await waitFor('dialog:not([open])')
      find('.account-close').click()
      await waitFor('nav')
      if (document.activeElement !== find('.brand-trigger')) throw Error('Lost account focus')
    }
  }
  await expand()
  find('.account-open').click()
  await waitFor('.profile-exit')
  find('.profile-exit').click()
  await waitFor('dialog[open]')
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
