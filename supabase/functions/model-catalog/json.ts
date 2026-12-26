// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Bound decoded bytes even when Content-Length is missing or describes compressed data.
export async function catalogJSON(response:Response):Promise<unknown> {
  if (!response.ok || !response.body) throw Error('Catalog unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', {fatal:true})
  let bytes = 0, text = ''
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 24 * 1024 * 1024) throw Error('Catalog too large')
      text += decoder.decode(value, {stream:true})
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    await reader.cancel()
  }
}
