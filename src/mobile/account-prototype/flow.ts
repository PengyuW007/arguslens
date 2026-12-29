// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {directory, desktopOnly, monitors, matchesProvider, type Monitor} from '../../shared/connections.ts'

// Keep desktop-only credentials out of the simulated mobile directory.
const entries = directory({configuration:[], history:[], plugin:[], warnings:[]},{},[],monitors.filter(m=>!desktopOnly(m.id)))
type Id = Monitor['id']
type Connections = ReadonlyMap<Id, {at:number, option:string}>
export type Screen = {connections:Connections} & (
  | {step:'choose', removed?:Monitor}
  | {step:'options', card:Card}
  | {step:'review' | 'failed' | 'connected', card:Card, monitor:Monitor, option:string}
)
export type Action = Id | 'openrouter-key' | `provider:${string}` | 'back' | 'succeed' | 'fail' | 'retry' | 'disconnect'

export function initialScreen():Screen {
  return {step:'choose', connections:new Map()}
}

function normalize(value:string) {
  return value.toLowerCase().replace(/[\s.()-]/g, '')
}

export function searchProviders(search:string, connections:Connections) {
  const query = search.trim().toLowerCase()
  // Recognize Chinese names for DeepSeek, Google, Moonshot and Zhipu AI in either language.
  const term = normalize(query.replaceAll('\u6df1\u5ea6\u6c42\u7d22', 'deepseek')
    .replaceAll('\u8c37\u6b4c', 'google').replaceAll('\u6708\u4e4b\u6697\u9762', 'kimi')
    .replaceAll('\u667a\u8c31', 'zhipu'))
  const connected = (m?:Monitor) => Number(!!m && connections.has(m.id))
  return entries.filter(entry => matchesProvider(entry, query) || (term &&
    [entry.provider, entry.name, entry.monitor?.id].some(value => value && normalize(value).includes(term))))
    .sort((a,b) => connected(b.monitor) - connected(a.monitor) ||
      Number(!!b.monitor) - Number(!!a.monitor) || a.name.localeCompare(b.name))
}

type Entry = typeof entries[number]
const entryId = (entry:Entry) => entry.monitor?.id ?? entry.provider

// A card groups related desktop entries without changing any monitor or permission.
const families = [
  {name:'Anthropic', ids:['anthropic', 'claude-code']},
  {name:'DeepSeek', ids:['deepseek', 'harness']},
  {name:'Kimi', ids:['kimi-code', 'moonshotai-cn', 'moonshotai']},
  {name:'MiniMax', ids:['minimax-cn', 'minimax', 'minimax-cn-coding-plan', 'minimax-coding-plan']},
  {name:'OpenAI', ids:['openai-api', 'codex']},
  {name:'OpenCode', ids:['go', 'zen']},
  {name:'Qwen', ids:['qwen-cn','qwen-sg']},
  {name:'Vercel', ids:['vercel']},
  {name:'Z.AI / Zhipu AI', ids:['zai-coding-plan', 'zhipuai-coding-plan', 'zai', 'zhipuai']}
]
function makeCard(name:string, members:Entry[]) {
  const id = entryId(members[0])
  const options = members.map(entry => ({id:entryId(entry), entry}))
  // Both simulated OpenRouter methods lead to the same desktop account.
  if (id === 'openrouter') options.push({id:'openrouter-key', entry:members[0]})
  return {name, id, options, supported:members.some(e => e.monitor)}
}
export type Card = ReturnType<typeof makeCard>
const cards = families.map(family => makeCard(family.name,
  family.ids.map(id => entries.find(entry => entryId(entry) === id)!)))
for (const entry of entries) {
  if (!families.some(f => f.ids.includes(entryId(entry)))) cards.push(makeCard(entry.name, [entry]))
}

export function connectedCount(card:Card, connections:Connections) {
  return card.options.filter(({id, entry}) => entry.monitor && connections.get(entry.monitor.id)?.option === id).length
}

export function providerGroups(search:string, connections:Connections) {
  const matches = new Set(searchProviders(search, connections))
  const term = normalize(search)
  const visible = cards.filter(c => c.options.some(o => matches.has(o.entry)) ||
    (term && normalize(c.name).includes(term)))
  const groups:{supported:boolean, items:Card[]}[] = []
  for (const supported of [true, false]) {
    const sorted = visible.filter(c => c.supported === supported).sort((a,b) =>
      Number(normalize(b.name).startsWith(term)) - Number(normalize(a.name).startsWith(term)) ||
      a.name.localeCompare(b.name))
    for (let i = 0; i < sorted.length; i += 12) {
      const items = sorted.slice(i, i + 12)
      items.sort((a,b) => Number(!!connectedCount(b, connections)) - Number(!!connectedCount(a, connections)))
      groups.push({supported, items})
    }
  }
  return groups
}

export function transition(screen:Screen, action:Action, now:number):Screen {
  const {connections, step} = screen
  if (step === 'choose' || step === 'options') {
    if (step === 'options' && action === 'back') return {step:'choose', connections}
    const card = step === 'options' ? screen.card : cards.find(c => 'provider:' + c.id === action)
    if (!card?.supported) return screen
    if (step === 'choose' && card.options.length > 1) return {step:'options', card, connections}
    const choice = step === 'choose' ? card.options[0] : card.options.find(o => o.id === action)
    const monitor = choice?.entry.monitor
    if (!choice || !monitor) return screen
    const current = connections.get(monitor.id)
    if (current && current.option !== choice.id) return screen
    return {step:current ? 'connected' : 'review', card, monitor, option:choice.id, connections}
  }
  const {card, monitor, option} = screen
  if (action === 'back') return card.options.length > 1 ? {step:'options', card, connections} : {step:'choose', connections}
  if (step === 'review') {
    if (action === 'succeed') return {...screen, step:'connected',
      connections:new Map(connections).set(monitor.id, {at:now, option})}
    if (action === 'fail') return {...screen, step:'failed'}
  }
  if (step === 'failed' && action === 'retry') return {...screen, step:'review'}
  if (step === 'connected' && action === 'disconnect') {
    const remaining = new Map(connections)
    remaining.delete(monitor.id)
    return {step:'choose', removed:monitor, connections:remaining}
  }
  return screen
}
