// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:2})
const cents = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
const decimal = new Intl.NumberFormat('en-US', {maximumFractionDigits:2})
const unit = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:6})
const scientific = new Intl.NumberFormat('en-US', {notation:'scientific', maximumFractionDigits:2})
const grouped = new Intl.NumberFormat('en-US', {maximumFractionDigits:8})
const points = new Intl.NumberFormat('en-US', {maximumFractionDigits:4})

export type Amount = number | string | null | undefined
type Value = Amount | bigint
export type NumberKind = 'count' | 'money' | 'price' | 'percent' | 'hitRate' | 'change' | 'duration'
export type NumberMode = 'compact' | 'detail' | 'raw'

// Intl accepts decimal strings directly. Preserve their precision across suffix and rounding boundaries.
export function formatNumber(value:Value, kind:NumberKind, mode:NumberMode, currency='USD'):string {
  if (value == null) return '—'
  if (typeof value === 'string' && !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  if (mode === 'raw' || (kind === 'money' && currency !== 'USD' && currency !== 'CNY')) return String(value)

  const detail = mode === 'detail'
  const magnitude = Math.abs(n)
  // Older TypeScript Intl declarations omit decimal strings. Normalize signed zero for display only.
  const input = n === 0 ? 0 : value as number | bigint
  if (kind === 'percent' || kind === 'hitRate' || kind === 'change') {
    const sign = kind === 'change' && n > 0 ? '+' : ''
    if (detail) {
      if (kind !== 'change' && n > 99.9999 && n < 100) return '>99.9999%'
      return sign + (n && magnitude < 0.0001 ? scientific : points).format(input) + '%'
    }
    if (n && magnitude < 0.01) return n < 0 ? '−(<0.01%)' : sign + '<0.01%'
    if (kind !== 'change' && n < 100 && n > 99.99) return '>99.99%'
    return sign + (kind === 'hitRate' ? cents : decimal).format(input) + '%'
  }
  if (detail && (kind === 'count' || kind === 'price')) {
    if (n && magnitude < 1e-8) return scientific.format(input)
    return grouped.format(input)
  }
  if (kind === 'price') {
    if (n && magnitude < 1e-6) return scientific.format(input)
    return (magnitude >= 1000 ? compact : unit).format(input)
  }
  // Keep sub-cent balances and short durations distinct from zero even in details.
  if (n && magnitude < 0.01) return n < 0 ? '−(<0.01)' : '<0.01'
  if (detail) return (kind === 'money' ? cents : decimal).format(input)
  const short = compact.format(input)
  return kind === 'money' && !/[KMBT]$/.test(short) ? cents.format(input) : short
}

export const compactCount = (value:number | bigint | string) => formatNumber(value,'count','compact')
export const detailCount = (value:number | bigint | string) => formatNumber(value,'count','detail')
export const durationValue = (value:Amount) => formatNumber(value,'duration','detail')
export const formatMoney = (value:Amount,currency='USD') => formatNumber(value,'money','compact',currency)
export const unitPrice = (value?:number | null) => formatNumber(value,'price','compact')
export const percentage = (value?:number | null,fixed=false) => formatNumber(value,fixed?'hitRate':'percent','compact')
