// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {systemZone} from '../../shared/calendar'
import {compactCount} from '../../shared/count'
import {isDashScope,type Monitor} from '../../shared/connections'
import {brandFiles} from './brands'
import {connectedCount, initialScreen, providerGroups, searchProviders, transition, type Action, type Card, type Screen} from './flow'
import {labels} from './labels'
import {enableSwipe} from './swipe'
import './style.css'

const main = document.querySelector('main')!
const languages = document.querySelector('[role=group]')!
let language:keyof typeof labels = /^zh(-|$)/i.test(navigator.language) ? 'zh' : 'en'
let screen:Screen = initialScreen()
let query = ''
let group = 0

function element<K extends keyof HTMLElementTagNameMap>(tag:K, text = '', style = '') {
  const node = document.createElement(tag)
  node.textContent = text
  if (style) node.className = style
  return node
}

function button(action:Action, text:string, style = '') {
  const node = element('button', text, style)
  node.dataset.action = action
  node.onclick = () => {
    screen = transition(screen, action, Date.now())
    render()
    main.querySelector('h1')!.focus({preventScroll:true})
    window.scrollTo(0, 0)
  }
  return node
}

const paths = {
  flask:'M9 3h6m-5 0v7L4 19q-1 2 1 2h14q2 0 1-2l-6-9V3M8 14h8',
  shield:'M12 2 3.5 6v5q0 7 8.5 11 8.5-4 8.5-11V6zM8 12l3 3 5-6',
  search:'M16 16l5 5M10.5 3a7.5 7.5 0 1 0 .01 0',
  clear:'M6 6l12 12M18 6 6 18',
  swipe:'M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5',
  success:'M4 12l5 5 11-11', error:'M12 7v6m0 4v.1M12 2a10 10 0 1 0 .01 0',
  next:'M9 6l6 6-6 6', back:'M15 6l-6 6 6 6'
}
function icon(name:keyof typeof paths) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

function row(title:string, value:string, style = '') {
  const item = element('div', '', style)
  item.append(element('dt', title), element('dd', value))
  return item
}

type Copy = typeof labels[keyof typeof labels]

function method(m:Monitor, t:Copy, option:string) {
  if (option === 'openrouter-key') return t.key
  if (m.id === 'openrouter') return t.oauth
  if (m.id === 'claude-code') return t.cli
  if (m.id === 'cursor') return t.browser
  if (m.auth === 'key' && m.metric === 'subscription' && m.id !== 'go') return t.plan
  return t[m.auth]
}

function brandIcon(id:string) {
  const image = element('img', '', 'brand')
  image.alt = ''
  image.draggable = false
  image.src = './brands/' + brandFiles.get(id)
  return image
}

function permissions(m:Monitor, t:Copy, option:string) {
  const basic = m.auth === 'key'
    ? {risk:t.keyRisk, remove:t.keyRemove, failure:t.keyFailure}
    : {risk:t.clientRisk, remove:t.clientRemove, failure:t.clientFailure}
  if (isDashScope(m.id)) return {reading:'Account and workspace rate limits per model.', ...basic}
  const reading = m.metric === 'connectionOnly' ? t.modelInfo : t[m.metric]
  const extra = m.id === 'deepseek' || m.id === 'openrouter' ? t[m.id] : {}
  if (option === 'openrouter-key') return {reading:t.openrouter.reading, ...basic}
  return {reading, ...basic, ...extra}
}

function sampleValue(m:Monitor, t:Copy) {
  if (isDashScope(m.id)) return '60 requests / 60 s'
  switch (m.metric) {
    case 'balance': return m.id === 'moonshotai' ? 'USD 18.20' : 'CNY 128.40'
    case 'teamBalance': return 'USD 48.60'
    case 'keyLimit': return 'USD 12.75'
    case 'subscription': return '72%'
    case 'connectionOnly': return t.modelNames
  }
}

function picker(t:Copy, state:Extract<Screen,{step:'choose'}>) {
  const intro = element('p', t.intro)
  main.append(intro)

  const bar = element('div', '', 'search')
  const input = element('input')
  input.type = 'search'
  input.placeholder = t.search
  input.setAttribute('aria-label', t.search)
  input.autocomplete = 'off'
  input.autocapitalize = 'off'
  input.spellcheck = false
  input.maxLength = 28
  input.value = query
  // Only filter the local directory. Never accept pasted or dropped credentials.
  input.onpaste = event => event.preventDefault()
  input.ondrop = event => event.preventDefault()
  const clear = element('button')
  clear.setAttribute('aria-label', t.clear)
  clear.append(icon('clear'))
  bar.append(icon('search'), input, clear)
  const count = element('div', '', 'count')
  count.setAttribute('role', 'status')
  const hint = element('small', t.swipe, 'swipe-hint')
  hint.prepend(icon('swipe'))
  const toolbar = element('div', '', 'results')
  const pager = element('nav')
  pager.setAttribute('aria-label', t.pages)
  const viewport = element('div', '', 'viewport')
  toolbar.append(count, hint)
  main.append(bar, pager, viewport, toolbar)

  function filter() {
    if (/^\s*(sk-|key-|bearer )/i.test(input.value)) input.value = ''
    if (query !== input.value) group = 0
    query = input.value
    clear.hidden = !query
    const groups = providerGroups(query, state.connections)
    const available = groups.filter(g => g.supported).flatMap(g => g.items)
    const active = available.reduce((sum, card) => sum + connectedCount(card, state.connections), 0)
    hint.hidden = pager.hidden = groups.length < 2
    pager.replaceChildren()
    for (const [index, section] of groups.entries()) {
      const title = section.supported ? t.results : t.directory
      const jump = element('button', title + ' · ' + compactCount(section.items.length))
      jump.title = section.items.map(item => item.name).join(', ')
      jump.onclick = () => {
        if (index === group) return
        const direction = Math.sign(index - group)
        group = index
        showGroup(direction)
      }
      pager.append(jump)
    }
    function showGroup(direction = 0) {
      Array.from(pager.children).forEach((item, index) => {
        if (index === group) item.setAttribute('aria-current', 'page')
        else item.removeAttribute('aria-current')
      })
      const section = groups[group]
      const viewOnly = section?.supported === false
      intro.className = ''
      intro.textContent = viewOnly ? t.unsupported : t.intro
      const total = viewOnly ? section.items.length : available.length
      count.replaceChildren()
      if (groups.length < 2) count.append(element('span', (viewOnly ? t.directory : t.providers) + ' · ' + compactCount(total)))
      if (!viewOnly && active) count.append(element('span', t.active + ' · ' + compactCount(active)))
      const strip = element('div', '', 'strip')
      strip.append(providerList(section?.items ?? []))
      viewport.replaceChildren(strip)
      if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        strip.animate([{transform:'translateX(' + direction * 24 + 'px)', opacity:0.65},
          {transform:'translateX(0)', opacity:1}], {duration:160, easing:'ease-out'})
      }
      if (groups.length > 1) enableSwipe(strip, step => {
        const neighbor = groups[group + step]
        if (neighbor) return providerList(neighbor.items)
      }, step => {
        group += step
        showGroup()
      })
    }
    showGroup()
  }

  function providerList(entries:Card[]) {
    const list = element('div', '', 'list')
    if (!entries.length) list.append(element('p', t.empty, 'empty'))
    for (const card of entries) {
      const choice = card.supported ? button(`provider:${card.id}`, '') : element('div')
      choice.className = 'provider'
      choice.append(brandIcon(card.id), element('span', card.name))
      if (card.supported) {
        const active = connectedCount(card, state.connections)
        const count = card.options.filter(o => o.entry.monitor).length
        const label = count > 1 ? compactCount(count) + ' ' + t.choices : t.connect
        const action = element('strong', active ? t.active : label,
          active ? 'active' : 'connect')
        if (active && count === 1) action.prepend(icon('success'))
        if (count > 1) action.append(icon('next'))
        choice.append(action)
      } else choice.append(element('small', t.directory))
      list.append(choice)
    }
    return list
  }
  input.oninput = filter
  clear.onclick = () => {
    input.value = ''
    filter()
    input.focus()
  }
  filter()
  if (state.removed) {
    intro.className = 'notice'
    intro.setAttribute('role', 'status')
    intro.replaceChildren(icon('success'), state.removed.name + ' · ' + t.removed)
    screen = {step:'choose', connections:state.connections}
  }
}

function options(t:Copy, state:Extract<Screen,{step:'options'}>) {
  const {card, connections} = state
  const title = element('h2', card.name)
  title.prepend(brandIcon(card.id))
  const list = element('div', '', 'options')
  // Surface a matching product first without preselecting it or hiding other plans.
  const matches = new Set(searchProviders(query, connections))
  const entries = [...card.options].sort((a,b) => Number(!!b.entry.monitor) - Number(!!a.entry.monitor) ||
    Number(matches.has(b.entry)) - Number(matches.has(a.entry)))
  for (const {id, entry} of entries) {
    const m = entry.monitor
    if (!m) {
      const row = element('div', entry.name)
      row.append(element('small', t.directory))
      list.append(row)
      continue
    }
    const option = id === 'openrouter-key' ? id : m.id
    const choice = button(option, '')
    const current = connections.get(m.id)
    const description = method(m, t, option)
    const text = element('span', m.id === 'openrouter' ? description : m.name)
    if (m.id !== 'openrouter') text.append(element('small', description))
    choice.append(text)
    if (current && current.option !== option) {
      choice.disabled = true
      text.append(element('small', t.switchMethod))
    } else {
      if (current) choice.append(element('strong', t.active, 'active'))
      choice.append(icon('next'))
    }
    list.append(choice)
  }
  const back = button('back', t.back, 'back')
  back.prepend(icon('back'))
  main.append(title, list, back)
}

function render() {
  const t = labels[language]
  const locale = language === 'zh' ? 'zh-CN' : 'en-US'
  document.documentElement.lang = locale
  document.title = t.title + ' · ' + t.demo + ' · ArgusLens'
  languages.setAttribute('aria-label', t.language)
  for (const option of languages.querySelectorAll('button')) {
    option.setAttribute('aria-pressed', String(option.lang === locale))
  }

  const badge = element('strong', t.demo, 'demo')
  badge.prepend(icon('flask'))
  const heading = element('h1', t[screen.step])
  heading.tabIndex = -1
  main.replaceChildren(badge, heading)

  if (screen.step === 'choose') {
    picker(t, screen)
  } else if (screen.step === 'options') {
    options(t, screen)
  } else {
    const {monitor, step, connections, option, card} = screen
    const copy = permissions(monitor, t, option)
    const name = element('h2', monitor.name + ' · ' + method(monitor, t, option))
    name.prepend(brandIcon(monitor.id))
    main.append(name)
    if (step === 'connected') {
      const zone = systemZone()
      const date = new Intl.DateTimeFormat(locale, {timeZone:zone, dateStyle:'medium', timeStyle:'short'})
      const sample = element('dl', '', 'sample')
      sample.append(row(isDashScope(monitor.id) ? 'Model rate limits' : t[monitor.metric], sampleValue(monitor, t), 'amount'),
        row(t.local, compactCount(26970827)), row(t.stamp, date.format(connections.get(monitor.id)!.at) + ' · ' + zone))
      sample.setAttribute('aria-label', t.sample)
      heading.prepend(icon('success'))
      main.append(sample, element('p', t.disclaimer), button('disconnect', t.disconnect))
    } else if (step === 'review') {
      const details = element('dl')
      details.append(row(t.reading, copy.reading), row(t.risk, copy.risk, 'risk'), row(t.remove, copy.remove))
      const actions = element('div', '', 'actions')
      actions.append(button('succeed', t.succeed, 'primary'), button('fail', t.fail))
      main.append(details, actions)
    } else {
      const failure = element('p', copy.failure, 'failure')
      failure.setAttribute('role', 'alert')
      failure.prepend(icon('error'))
      main.append(failure, button('retry', t.retry, 'primary'))
    }
    const back = button('back', card.options.length > 1 ? t.backOptions : t.back, 'back')
    back.prepend(icon('back'))
    main.append(back)
  }
  const note = element('footer', t.safe)
  note.prepend(icon('shield'))
  main.append(note)
}

for (const option of languages.querySelectorAll('button')) {
  option.onclick = () => {
    language = option.lang === 'zh-CN' ? 'zh' : 'en'
    render()
  }
}
render()
