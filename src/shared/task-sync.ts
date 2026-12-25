// V1 uses a 128-bit owner-scoped call fingerprint followed by the bucket
// index and five unsigned base-128 integers. Only the final byte has bit 7 clear.
export const maxCallBytes = 3 * 1024 * 1024
export const fields = ['input', 'output', 'reasoning', 'reads', 'writes'] as const
export type Bucket = Record<typeof fields[number], number> & {
  day: number, provider: string, model: string, tier: string, calls: number
}
export type TaskSnapshot = {tasks: Bucket[] | null, taskCallsV1?: string, taskCallsFrom?: number}

export function appendCall(bytes: number[], id: Uint8Array, index: number, totals: number[]) {
  bytes.push(...id)
  for (let value of [index, ...totals]) {
    if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid usage')
    while (value >= 128) {
      bytes.push(128 + value % 128)
      value = Math.floor(value / 128)
    }
    bytes.push(value)
  }
}

// Never trust a partial stream. Reconcile every bucket before exposing any ID.
export function decodeCalls(tasks: Bucket[], encoded: string, from = 0) {
  if (!Number.isSafeInteger(from) || from < 0 || typeof encoded !== 'string') throw Error('Invalid usage detail')
  if (encoded.length > maxCallBytes * 4 / 3) throw Error('Usage detail too large')
  const bytes = atob(encoded)
  let offset = 0
  function integer() {
    let value = 0
    for (let scale = 1; scale <= Number.MAX_SAFE_INTEGER; scale *= 128) {
      const byte = bytes.charCodeAt(offset++)
      value += (byte % 128) * scale
      if (byte < 128 && Number.isSafeInteger(value)) return value
    }
    throw Error('Invalid usage count')
  }
  const remaining = tasks.map(row => row.day < from ? undefined : {...row})
  const seen = new Set<string>()
  const calls: (Bucket & {recordId: string})[] = []
  while (offset < bytes.length) {
    const recordId = btoa(bytes.slice(offset, offset + 16))
    offset += 16
    const bucket = remaining[integer()]
    if (!bucket || --bucket.calls < 0 || seen.has(recordId)) throw Error('Invalid usage reference')
    seen.add(recordId)
    const call = {...bucket, recordId, calls: 1}
    for (const key of fields) {
      call[key] = integer()
      bucket[key] -= call[key]
    }
    calls.push(call)
  }
  if (remaining.some(row => row && (row.calls !== 0 || fields.some(key => row[key] !== 0)))) {
    throw Error('Usage totals differ')
  }
  return calls
}
