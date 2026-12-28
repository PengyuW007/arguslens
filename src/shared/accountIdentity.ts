// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const segments = new Intl.Segmenter(undefined, {granularity:'grapheme'})

function clean(value:unknown) {
  return typeof value === 'string' ? value.replace(/[\p{Cc}\p{Bidi_Control}]/gu,'').trim() : ''
}

function initial(value:string) {
  return segments.segment(value.toUpperCase()).containing(0)?.segment
}

// Keep only one initial from optional provider metadata.
export function nameInitial(metadata:unknown) {
  if (!metadata || typeof metadata !== 'object') return
  const fields = metadata as Record<string,unknown>
  for (const value of [fields.full_name, fields.name, fields.given_name]) {
    const name = clean(value)
    const start = name.search(/[\p{L}\p{N}]/u)
    if (start >= 0) return initial(name.slice(start))
  }
}

export function menuIdentity(email?:string, letter?:string) {
  const parts = /^([^\s@]+)@([^\s@]+)$/.exec(clean(email))
  if (!parts) return {avatar:letter}
  const local = Array.from(segments.segment(parts[1]), part=>part.segment)
  const prefix = local.slice(0,local.length > 4 ? 2 : 1).join('')
  const suffix = local.length > 3 ? local.at(-1) : ''
  return {avatar:letter || initial(parts[1]), address:prefix+'•••'+suffix+'@'+parts[2]}
}
