const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:2})

export function compactCount(amount: number | bigint | string) {
  // Parse integer text directly so rounding at a suffix boundary stays exact.
  return compact.format(typeof amount === 'string' ? BigInt(amount) : amount)
}
