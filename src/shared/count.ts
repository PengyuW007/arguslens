// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:2})
const cents = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
const decimal = new Intl.NumberFormat('en-US', {maximumFractionDigits:2})
const unit = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:6})
const tinyRate = new Intl.NumberFormat('en-US', {notation:'scientific', maximumFractionDigits:2})

export function compactCount(amount: number | bigint | string) {
  if (typeof amount === 'number' && !Number.isFinite(amount)) return '—'
  // Some providers meter fractional credits.
  if (typeof amount === 'number' && amount > 0 && amount < 0.01) return '<0.01'
  // Parse integer text directly so rounding at a suffix boundary stays exact.
  return compact.format(typeof amount === 'string' ? BigInt(amount) : amount)
}

export type Amount = number | string | null | undefined

// Intl accepts decimal text without losing digits at a rounding boundary.
// TypeScript's older Intl declarations only accept number and bigint.
export function formatMoney(value:Amount, currency='USD') {
  if (value == null || (typeof value === 'string' && !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))) return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  if (currency !== 'USD' && currency !== 'CNY') return String(value)
  if (!n) return '0.00'
  if (Math.abs(n) < 0.01) return n < 0 ? '−(<0.01)' : '<0.01'
  const short = compact.format(value as number)
  return /[KMBT]$/.test(short) ? short : cents.format(value as number)
}

export function unitPrice(value?:number | null) {
  if (value == null || !Number.isFinite(value)) return '—'
  if (value !== 0 && Math.abs(value) < 0.000001) return tinyRate.format(value)
  return Math.abs(value) >= 1000 ? compact.format(value) : unit.format(value)
}

// Values arrive in percentage points. Keep partial windows distinct from empty and full.
export function percentage(value?:number | null, fixed=false) {
  if (value == null || !Number.isFinite(value)) return '—'
  if (value > 0 && value < 0.01) return '<0.01%'
  if (value < 100 && value > 99.99) return '>99.99%'
  return (fixed ? cents : decimal).format(value || 0) + '%'
}
