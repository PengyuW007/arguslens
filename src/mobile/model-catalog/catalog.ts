// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {parseCatalog} from '../../main/catalog.ts'
import type {Model, ProviderModels} from '../../shared/connections.ts'
import {catalogJSON} from '../../../supabase/functions/model-catalog/json.ts'

declare const SERVICE:string

export type Listing = {provider:string, name?:string, model:Model}
export type Snapshot = {at:number, providers:ProviderModels}

export async function loadCatalog(signal:AbortSignal):Promise<Snapshot> {
  const response = await fetch(SERVICE + '/functions/v1/model-catalog', {
    credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal, AbortSignal.timeout(30000)])
  })
  const data = await catalogJSON(response)
  if (!data || typeof data !== 'object' || !('at' in data) || !('providers' in data) ||
      typeof data.at !== 'number' || !Number.isSafeInteger(data.at) || data.at <= 0 ||
      data.at > Date.now() + 60000) throw Error('Invalid catalog timestamp')
  return {at:data.at, providers:parseCatalog(data.providers)}
}

export function findModels(providers:ProviderModels, query:string, provider:string) {
  const text = query.trim().toLowerCase()
  const terms = text.split(/\s+/).filter(Boolean)
  // Keep catalog order within each match group and retain results from other providers.
  const combined:Listing[] = [], exact:Listing[] = [], direct:Listing[] = []
  const prefix:Listing[] = [], other:Listing[] = []
  for (const {id, name, models} of Object.values(providers)) {
    if (provider && id !== provider) continue
    const names = [id.toLowerCase(), name?.toLowerCase()]
    const matches = names.includes(text) || terms.some(term => names.includes(term)) ||
      names.some(value => value && text.startsWith(value + '-'))
    const remaining = terms.filter(term => !names.some(value => value?.includes(term)))
    const modelText = remaining.join(' ')
    for (const model of Object.values(models)) {
      const entry = {provider:id, name, model}
      if (!text) {
        other.push(entry)
        continue
      }
      const key = model.id.toLowerCase(), title = model.name?.toLowerCase()
      if (!remaining.every(term => key.includes(term) || title?.includes(term))) continue
      const fullMatch = key === text || title === text
      if (matches && (fullMatch || key === modelText || title === modelText)) combined.push(entry)
      else if (fullMatch) exact.push(entry)
      else if (matches) direct.push(entry)
      else if (key.startsWith(text) || title?.startsWith(text)) prefix.push(entry)
      else other.push(entry)
    }
  }
  return combined.concat(exact, direct, prefix, other)
}

export type Group = {key:string, title:string, variant?:string, offers:Listing[]}
export type Sort = {field:'input'|'output', descending:boolean}

// Only shorten an owner/model path when that owner also lists the bare ID.
// Reused IDs can have dated or plan-specific names, so compare both fields.
const formatKey = (value:string) => value.toLowerCase().replace(/[ _-]/g,'')

function groupKey(providers:ProviderModels, model:Model) {
  const parts = model.id.split('/')
  const id = parts.length === 2 && providers[parts[0]]?.models[parts[1]] ? parts[1] : model.id
  const title = formatKey(model.name ?? id)
  return JSON.stringify([id.toLowerCase(), title])
}

export function compareModels(providers:ProviderModels, query:string, provider:string) {
  const groups = new Map<string,Group>()
  const titles = new Map<string,Group>()
  for (const entry of findModels(providers, query, provider)) {
    const key = groupKey(providers, entry.model)
    let group = groups.get(key)
    if (!group) {
      group = {key, title:entry.model.name ?? entry.model.id, offers:[]}
      groups.set(key, group)
      const label = group.title.toLowerCase()
      const previous = titles.get(label)
      if (previous) {
        previous.variant = previous.offers[0].model.id
        group.variant = entry.model.id
      }
      titles.set(label, group)
    }
    group.offers.push(entry)
  }
  const result = [...groups.values()]
  for (const group of result) {
    if (group.variant && formatKey(group.variant) === formatKey(group.title)) group.variant = undefined
  }
  // Browsing starts with the widest choice. A typed search retains relevance order.
  if (!query.trim()) result.sort((a,b)=>b.offers.length - a.offers.length)
  return result
}

function byPrice(a:Listing, b:Listing, sort:Sort) {
  const left = a.model.cost[sort.field], right = b.model.cost[sort.field]
  if (left == null || right == null) return Number(left == null) - Number(right == null)
  return sort.descending ? right - left : left - right
}

// The catalog has no usage counts. Match publisher IDs only to their own model
// families, then prefer familiar comparison channels. Never infer a publisher
// from a reseller's display name or give a subscription plan the API's rank.
const publishers:readonly [RegExp, string, string?][] = [
  [/^(?:gpt|chatgpt|o[134]|codex|dall-e|whisper|text-embedding)(?:-|$)/i,'openai'],
  [/^claude(?:-|$)/i,'anthropic'],
  [/^(?:gemini|gemma|imagen|veo)(?:-|$)/i,'google'],
  [/^(?:kimi|moonshot)(?:-|$)/i,'moonshotai','moonshotai-cn'],
  [/^deepseek(?:-|$)/i,'deepseek'],
  [/^glm(?:-|[0-9]|$)/i,'zai','zhipuai'],
  [/^qwen(?:-|[0-9]|$)/i,'alibaba','alibaba-cn'],
  [/^minimax(?:-|$)/i,'minimax','minimax-cn'],
  [/^grok(?:-|$)/i,'xai'],
  [/^(?:mistral|magistral|codestral|devstral|pixtral|voxtral)(?:-|$)/i,'mistral'],
  [/^(?:command|embed|rerank)(?:-|$)/i,'cohere'],
  [/^sonar(?:-|$)/i,'perplexity']
]
const channels = ['vercel','opencode','azure','amazon-bedrock','google-vertex',
  'cloudflare-ai-gateway','groq','togetherai','siliconflow','siliconflow-cn']

function preference({provider,model}:Listing) {
  if (provider === 'openrouter') return 1
  for (const [family,primary,regional] of publishers) {
    if ((provider === primary || provider === regional) && family.test(model.id)) {
      return provider === primary ? 0 : 2
    }
  }
  const channel = channels.indexOf(provider)
  return 3 + (channel < 0 ? channels.length : channel)
}

export function orderOffers(offers:Listing[], sort:Sort | null, pins:ReadonlyMap<string,number> = new Map()) {
  if (sort) return [...offers].sort((a,b)=>byPrice(a,b,sort))
  // Apply completeness first, including genuine zero prices. Preserve search
  // relevance and catalog order when ranking criteria tie.
  return offers.map(entry=>{
    const {input,output} = entry.model.cost
    const missing = Number(input == null) + Number(output == null)
    const pin = missing ? pins.size : pins.get(entry.provider) ?? pins.size
    return {entry,missing,pin,rank:preference(entry)}
  }).sort((a,b)=>a.missing - b.missing || a.pin - b.pin || a.rank - b.rank).map(row=>row.entry)
}

// When there is no provider comparison left, the column controls sort the models.
export function orderModels(groups:Group[], sort:Sort | null) {
  if (!sort || groups.some(group=>group.offers.length > 1)) return groups
  return [...groups].sort((a,b)=>byPrice(a.offers[0],b.offers[0],sort))
}

export function suggestProviders(providers:ProviderModels, query:string) {
  const text = query.trim().toLowerCase()
  if (text.length < 2) return []
  const exact = [], prefixes = []
  for (const {id,name} of Object.values(providers)) {
    const keys = [id.toLowerCase(), name?.toLowerCase()]
    if (keys.includes(text)) exact.push({id,name})
    else if (keys.some(key=>key?.startsWith(text))) prefixes.push({id,name})
  }
  return (exact.length ? exact : prefixes).slice(0,2)
}
