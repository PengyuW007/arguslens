// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {legalDefines, sourceURL} from '../scripts/legal.mjs'
import {app, BrowserWindow} from 'electron'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {copyFileSync, mkdtempSync, rmSync} from 'node:fs'
import {join} from 'node:path'

const directory = mkdtempSync(join(app.getPath('temp'), 'arguslens-mobile-auth-'))
app.setPath('userData', directory)
// Match the phone viewport without reserving space for a desktop scrollbar.
app.commandLine.appendSwitch('hide-scrollbars')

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
  await Promise.all([...document.images].map(image => image.decode()))
  if (find('.brand-trigger img').naturalWidth !== 192 || find('.auth-logo').naturalWidth !== 512)
    throw Error('Missing mobile brand artwork')
  if (Boolean(find('.auth-logo').offsetWidth) !== (innerWidth >= 850)) throw Error('Unexpected artwork layout')
  async function waitForMenuHistory() {
    for(let i=0;history.state?.brandMenu;i++){
      if(i===300)throw Error('Menu history did not close')
      await new Promise(resolve=>setTimeout(resolve,10))
    }
  }
  async function expand() {
    await waitForMenuHistory()
    find('.brand-trigger').click()
    await waitFor('.brand-trigger[aria-expanded=true]')
    const panel = find('#brand-menu:popover-open').getBoundingClientRect()
    const anchor = find('.brand-trigger').getBoundingClientRect()
    if (panel.left !== anchor.left || panel.top < anchor.bottom || panel.right > innerWidth ||
        panel.bottom > innerHeight) throw Error('Menu outside viewport')
  }
  await expand()
  find('.zone-picker > button').click()
  await waitFor('.zone-options input')
  const zoneSearch = find('.zone-options input')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(zoneSearch, 'new york')
  zoneSearch.dispatchEvent(new Event('input',{bubbles:true}))
  await waitFor('.zone-results button[value="America/New_York"]:only-child')
  if (find('#brand-menu').scrollWidth > find('#brand-menu').clientWidth) throw Error('Zone menu overflow')
  find('.zone-results button').click()
  await waitFor('.zone-picker > button[aria-expanded=false]')
  find('.account-open').click()
  if (document.activeElement !== find('[name=email]')) throw Error('Missing sign-in focus')
  await waitFor('.brand-trigger[aria-expanded=false]')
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
      const mode = language === 'en' ? 'light' : 'dark'
      find('.theme-switch button[value=' + mode + ']').click()
      await waitFor('html[data-theme=' + mode + '] .theme-switch [aria-pressed=true][value=' + mode + ']')
      const root = getComputedStyle(document.documentElement)
      if (root.colorScheme !== mode || find('meta[name=theme-color]').content !== root.getPropertyValue('--bg').trim() ||
          find('#brand-menu').scrollWidth > find('#brand-menu').clientWidth) throw Error('Incorrect appearance or menu overflow')
      if (!document.documentElement.lang.startsWith(language) || !find('h1').innerText.trim()) throw Error('Missing heading')
      if (document.documentElement.scrollWidth > innerWidth) throw Error('Horizontal overflow')
      if (email.value !== 'sample@example.test' || password.value !== 'test-password' ||
          document.activeElement !== password) throw Error('Language change interrupted input '+state+' '+document.activeElement.tagName)
      checks.push(geometry())
    }
    find('.brand-trigger').click()
    await waitFor('.brand-trigger[aria-expanded=false]')
    await waitForMenuHistory()
  }
  find('.auth-mode').click()
  await waitFor('input[autocomplete=current-password]')
  window.fetch = async url => url.endsWith("/read_monitor") ? Response.json({owner:"sample",now:Date.now(),devices:[]}) : Response.json({
    user:{id:'sample', user_metadata:{name:'Taylor Example'}, email:'a-long-mobile-account-name-for-layout@example.test'},
    access_token:'sample', refresh_token:'synthetic', expires_in:3600
  })
  find('[name=password]').value = 'test-password'
  find('.primary').click()
  await waitFor('nav')
  await waitFor('.aq .desktop-empty button')
  location.hash = "quota"
  if (find('.direct')) throw Error('Unexpected mobile provider controls on Quotas')
  const action = '.reader-refresh'
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  if (find(action).textContent || !find(action + ' svg')) throw Error('Expected icon-only refresh')
  function checkSync(zone) {
    const button = find('.sync-status')
    const details = find('#sync-details')
    if (find('.al-shell > header').offsetHeight > 70 || !button?.querySelector('time') ||
        button.innerText.includes(zone) || details.matches(':popover-open'))
      throw Error('Expected compact sync status')
    button.click()
    if (!details.matches(':popover-open') || !details.innerText.includes(zone) || !details.innerText.includes('Read only'))
      throw Error('Incorrect sync details')
    details.hidePopover()
  }
  if (find('.zone-picker')) throw Error('Unexpected open menu')
  if (localStorage.getItem('arguslens.timeZone') !== 'America/New_York') throw Error('Lost manual zone during login')
  await expand()
  find('.zone-picker > button').click()
  await waitFor('.zone-results button[value=""]')
  find('.zone-results button[value=""]').click()
  await waitFor('.zone-picker > button[aria-expanded=false]')
  find('.brand-trigger').click()
  await waitFor('.brand-trigger[aria-expanded=false]')
  const success = window.fetch
  let finish
  window.fetch = url => url.endsWith('/read_monitor') ? new Promise(resolve => {finish = resolve}) : success(url)
  find(action).click()
  await waitFor(action + '[aria-busy=true]:disabled')
  finish(new Response(null,{status:503}))
  await waitFor('.desktop-read strong')
  if (!find('.desktop-read').textContent.includes('desktop snapshots')) throw Error('Missing desktop error')
  await expand()
  if (!find('.account-note') || find('.brand-avatar').textContent !== 'T') throw Error('Missing identity or sync error')
  history.back()
  await waitFor('.brand-trigger[aria-expanded=false]')
  const now = Date.now()
  const devices = [now, now-200000].map((received,index)=>({
    device:'test-'+index, platform:'Windows', received,
    payload:{collected:received, tasks:[], updates:[], meters:[{id:"openai-api",at:received,rows:[]}]}
  }))
  window.fetch = async () => Response.json({owner:'sample', now, devices})
  find(action).click()
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  await expand()
  if (find('.account-open small').textContent !== 'a-•••t@example.test' || find('.account-note') || find('.sync-status'))
    throw Error('Desktop delivery affected the account or quota header')
  find('.brand-trigger').click()
  await waitFor('.brand-trigger[aria-expanded=false]')
  await expand()
  find('.account-open').click()
  await waitFor('.profile-connection summary')
  if (!find('.profile-connection summary').textContent.includes('(2)')) throw Error('Missing desktop source count')
  find('.account-close').click()
  await waitFor('nav')
  location.hash = 'usage'
  await waitFor('.sync-status')
  checkSync(new Intl.DateTimeFormat().resolvedOptions().timeZone)
  location.hash = 'quota'
  await waitFor('.api-credits')
  const links=document.querySelectorAll('.api-credits a')
  if(links.length!==2||!Array.from(links).every(a=>a.rel.includes('noreferrer')&&a.hostname==='platform.openai.com'))
    throw Error('Expected one pair of private billing links across devices')
  window.fetch = success
  find(action).click()
  await waitFor(action + '[aria-label="Refresh"]:enabled')
  const monitorDevices = [now, now].map((received,index)=>({
    device:'test-'+index, platform:'Windows', received,
    payload:{collected:received, tasks:[], updates:[], meters:[{
      id:index ? 'codex' : 'claude-code', at:received, rows:[{hours:5,value:80,reset:now+3600000}]
    }]}
  }))
  window.fetch = async () => Response.json({owner:'sample', now, devices:monitorDevices})
  find(action).click()
  await waitFor('.aq-grid article:nth-child(2)')
  const toolbar = find('.aq .monitor-toolbar')
  const bulk = find('.aq-bulk')
  const sort = find('.aq-sort')
  const checkToolbar = () => {
    const value = find('.aq-sort span')
    if (toolbar.scrollWidth > toolbar.clientWidth || value.scrollWidth > value.clientWidth ||
        find('.aq h1').offsetHeight > 44 || [bulk,sort].some(el=>el.offsetWidth < 44 || el.offsetHeight < 44))
      throw Error('Expected a single row with readable quota controls at '+[innerWidth,toolbar.clientWidth,value.scrollWidth,value.clientWidth])
  }
  checkToolbar()
  sort.click()
  await waitFor('.aq-options')
  const menu = find('.aq-options')
  const anchor = sort.getBoundingClientRect()
  const box = menu.getBoundingClientRect()
  if (box.top < anchor.bottom || box.top > anchor.bottom + 8 || Math.abs(box.left-anchor.left)>1)
    throw Error('Expected sorting options directly below the trigger')
  // Simulate extra content above the sticky row while the menu is open.
  toolbar.style.marginTop = innerHeight - anchor.bottom - 90 + 'px'
  window.dispatchEvent(new Event('resize'))
  const raised = menu.getBoundingClientRect()
  const moved = sort.getBoundingClientRect()
  if (raised.bottom > moved.top || raised.bottom < moved.top - 8 || raised.top < 0)
    throw Error('Expected the menu above the button near the lower edge')
  toolbar.style.removeProperty('margin-top')
  window.dispatchEvent(new Event('resize'))
  menu.lastElementChild.click()
  await waitFor('.aq-sort[aria-expanded=false]')
  if (document.activeElement !== sort) throw Error('Expected focus back on the sort button')
  checkToolbar()
  const left = bulk.getBoundingClientRect().left
  if (bulk.innerText !== 'Collapse all') throw Error('Expected collapse action')
  bulk.focus()
  bulk.click()
  await waitFor('.aq h2 [aria-expanded=false]')
  if (find('.aq h2 [aria-expanded=true]') || bulk.innerText !== 'Expand all' ||
      document.activeElement !== bulk || bulk.getBoundingClientRect().left !== left)
    throw Error('Bulk action moved or failed to collapse all accounts')
  find('.aq h2 button').click()
  await waitFor('.aq h2 [aria-expanded=true]')
  if (!find('.aq h2 [aria-expanded=false]') || bulk.innerText !== 'Expand all')
    throw Error('Partial expansion should offer Expand all')
  bulk.click()
  await waitFor('.aq-grid article:last-child h2 [aria-expanded=true]')
  if (find('.aq h2 [aria-expanded=false]') || sort.innerText.trim() !== 'Lowest % left')
    throw Error('Expansion lost the selected order or left cards closed')

  monitorDevices[0].payload.updates = Array.from({length:30}, (_, index) => ({
    source:'Provider ' + (index + 1), at:now, title:'Model update', topic:'model'
  }))
  const payload = monitorDevices[0].payload
  payload.meters[0].rows = Array.from({length:20}, (_,index)=>({
    period:'hours',hours:5,value:index?4:0,reset:now+3600000
  }))
  payload.forecasts=[{index:0,row:1,estimate:now+1200000,at:now,source:'Test'}]
  payload.updates[0]={source:'Cursor', topic:'product', title:'Changelog', at:now,
    description:'Long text '.repeat(45),url:'https://cursor.com/changelog/test'}
  find(action).click()
  location.hash = 'intelligence'
  await waitFor('.intel-open')
  await waitFor('.intel-links a')
  const tab = name => find('[data-section='+name+']')
  const categories = [...document.querySelectorAll('.intel-shortcuts button')]
  if (categories.length!==4 || new Set(categories.map(x=>x.offsetTop)).size!==1 ||
      find('.intel-sections') || find('.intel-badge').textContent!=='1') throw Error('Expected one category row')
  if (tab('alert') || find('.intel-risk') || find('.quota-badge') || find('.intel-active') ||
      find('.intel-grid p').getBoundingClientRect().top > innerHeight - 70 ||
      !find('.intel-links a[rel~=noreferrer]')) throw Error('Expected news before twenty alerts')
  find('.intel-links button').click()
  await waitFor('.intel-links button[aria-expanded=true]')
  categories[3].click()
  await waitFor('.intel-shortcuts button:last-child[aria-current=true]')
  if (tab('alert') || !tab('forecast')) throw Error('Expected forecasts without personal alerts')
  find('.intel-open').click()
  await waitFor('.intel-states button')
  const states = Array.from(document.querySelectorAll('.intel-states button'))
  states[0].click()
  await waitFor('.intel-states button:first-child[aria-pressed=true]')
  states.at(-1).click()
  await waitFor('.intel-states button:last-child[aria-pressed=true]')
  if (states[0].getAttribute('aria-pressed') !== 'true') throw Error('Lost the first selected status')
  find('.intel-apply').click()
  await waitFor('.intel-chips')
  tab('forecast').click()
  await waitFor('.intel-estimate')
  if (find('.intel-active article[data-topic=alert]') || !find('.intel-active meter')) throw Error('Expected forecast meter only')
  categories[1].click()
  await waitFor('article[data-topic=model]')
  if (tab('alert') || tab('forecast') || find('.intel-chips')) throw Error('Expected only model announcements')
  categories[3].click()
  await waitFor('[data-section=forecast]')
  if (find('article[data-topic=model]') || tab('alert')) throw Error('Expected quota events')
  categories[0].click()
  await waitFor('.intel-grid p')
  find('.intel-open').click()
  const toggle = '.intel-provider-heading button'
  await waitFor(toggle + '[aria-expanded=false]')
  const names = '#intel-provider-list button'
  const visible = Array.from(document.querySelectorAll(names)).filter(b => getComputedStyle(b).visibility === 'visible')
  if (new Set(visible.map(b => b.offsetTop)).size !== 1) throw Error('Expected one visible provider row')
  function checkRows(selector, expected) {
    const rows = new Map()
    for (const button of document.querySelectorAll(selector)) {
      const row = rows.get(button.offsetTop) ?? []
      if (button.offsetWidth < 44 || button.offsetHeight < 44 || button.scrollWidth > button.clientWidth ||
          (row.length && Math.abs(button.offsetWidth - row[0].offsetWidth) > 1))
        throw Error('Invalid filter button size in ' + selector)
      row.push(button)
      rows.set(button.offsetTop, row)
    }
    if (Array.from(rows.values(), row => row.length).join() !== expected.join())
      throw Error('Unexpected filter layout in ' + selector)
  }
  checkRows('.intel-types button', [3])
  find(toggle).click()
  await waitFor('.intel-search input')
  const list = find('#intel-provider-list')
  const second = list.querySelectorAll('button')[visible.length]
  const third = Array.from(list.querySelectorAll('button')).find(b => b.offsetTop > second.offsetTop)
  if (list.clientHeight <= third.offsetTop || list.clientHeight >= third.offsetTop + third.offsetHeight ||
      getComputedStyle(list).maskImage === 'none') throw Error('Expected a faded preview of the third row')
  const search = find('.intel-search input')
  const enter = text => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, text)
    search.dispatchEvent(new Event('input', {bubbles:true}))
  }
  enter('PROVIDER 29')
  await waitFor(names + ':only-child')
  find(names).click()
  await waitFor(names + '[aria-pressed=true]')
  enter('missing')
  await waitFor('#intel-provider-list [role=status]')
  find(toggle).click()
  await waitFor(toggle + '[aria-expanded=false]')
  if (find(names).textContent !== 'Provider 29' || find('.intel-search'))
    throw Error('Expected the selected provider first after collapsing')
  find('.intel-apply').click()
  await waitFor('.intel-chips')
  location.hash = 'quota'
  await waitFor('.aq-grid')
  if (tab('forecast') || tab('alert') || find('.aq .intel-events') || find('.quota-badge'))
    throw Error('Unexpected duplicate quota warning or navigation badge')
  if (!find('.aq-grid meter') || document.documentElement.scrollWidth>innerWidth)
    throw Error('Missing account quota meter or overflow')
  window.fetch = success
  find(action).click()
  await waitFor('.aq .desktop-empty button')
  if (find('.direct,.aq-grid')) throw Error('Stale readings after an empty desktop refresh')
  if (find('.quota-badge') || tab('alert')) throw Error('Alert survived an empty refresh')
  function checkIcon(selector, label) {
    const button = find(selector)
    if (button.textContent || button.getAttribute('aria-label') !== label ||
        !button.querySelector('svg[aria-hidden=true]') || button.offsetWidth < 44 || button.offsetHeight < 44)
      throw Error('Invalid icon button ' + selector)
  }
  for (const page of ['usage','intelligence','quota']) {
    // Let the menu's asynchronous history.back() finish before changing routes.
    await waitForMenuHistory()
    location.hash = page
    await waitFor('nav [aria-current][href="#' + page + '"]')
    for (const lang of ['en','zh','en']) {
      window.scrollTo(0,0)
      await expand()
      if (!find('.theme-switch [value=light][aria-pressed=true]')) throw Error('Appearance lost after sign-in or navigation')
      const group = find('header .auth-languages')
      if (group.textContent !== '\u4e2d\u6587English') throw Error('Unexpected language options')
      group.querySelector('[lang^=' + lang + ']').click()
      await waitFor('html[lang^=' + lang + '] header [aria-pressed=true][lang^=' + lang + ']')
      if (localStorage.getItem('arguslens.mobile.language') !== lang || location.hash !== '#' + page)
        throw Error('Language preference or route lost '+page+' '+location.hash+' '+lang)
      if (find('.account-open small').textContent !== 'a-•••t@example.test' || find('.account-open').scrollWidth > find('.account-open').clientWidth)
        throw Error('Expected a masked account within the menu')
      if (document.documentElement.scrollWidth > innerWidth || find('header').offsetHeight > 80)
        throw Error('Header overflow')
      if (page !== 'quota') {
        find('#brand-menu button[aria-haspopup]').click()
        await waitFor('dialog[open]')
        if (!find('dialog bdi').textContent) throw Error('Missing running version')
        const dialog = find('dialog[open]')
        const sections = dialog.querySelectorAll('.legal details')
        if (sections.length !== 3 || !dialog.textContent.includes('Copyright 2026 PengyuW007'))
          throw Error('Missing legal notices')
        if (dialog.querySelector('.legal a')?.href !== 'https://github.com/PengyuW007/arguslens/tree/' + 'a'.repeat(40))
          throw Error('Missing release source link')
        for (const section of sections) {
          section.open = true
          if (dialog.scrollWidth > dialog.clientWidth) throw Error('Legal notice overflow')
          section.open = false
        }
        find('dialog button').click()
        await waitFor('dialog:not([open])')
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
  if (find('.account-open small').textContent.includes('@') || !find('.brand-avatar svg')) throw Error('Account remained after sign-out')
  return checks
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({show:false, frame:false, enableLargerThanScreen:true,
    webPreferences:{partition:'mobile-auth-test', offscreen:true, backgroundThrottling:false}})
  try {
    // Build only the local test shell. Never read deployment variables or replace a preview.
    const placeholder = './src/mobile/Placeholder.tsx'
    const legal = JSON.parse(legalDefines().ARGUS_LEGAL)
    legal.url = sourceURL('a'.repeat(40), false)
    await build({
      entryPoints:['src/mobile/index.tsx'], bundle:true, jsx:'automatic', outfile:join(directory, 'app.js'),
      alias:{'mobile-usage':placeholder, 'mobile-intelligence':placeholder},
      define:{ARGUS_LEGAL:JSON.stringify(legal),SERVICE:'"https://auth.example.test"',PUBLIC_KEY:'"sb_publishable_mock"',MOBILE_AUTH:JSON.stringify({url:'https://auth.example.test', key:'sb_publishable_mock',
        providers:['google','github']})},
      banner:{js:"window.fetch = async () => Response.json({}, {status:400});"}
    })
    for (const file of ['index.html', '192.png', '512.png']) copyFileSync('src/mobile/' + file, join(directory, file))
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
    // Windows can hold the temporary Chromium profile until Electron exits.
    try { rmSync(directory,{recursive:true,force:true,maxRetries:3}) }
    catch (error) {
      if (process.platform!=='win32' || error.code!=='EPERM') throw error
      console.warn('Temporary profile still locked by Electron:',directory)
    }
  }
}).then(() => app.quit(), error => {
  console.error(error)
  app.exit(1)
})
