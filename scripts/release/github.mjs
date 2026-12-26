// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const repository = 'PengyuW007/arguslens'
export const site = 'https://github.com/' + repository
export const latest = site + '/releases/latest/download/'
const api = 'https://api.github.com/repos/' + repository
const uploads = 'https://uploads.github.com/repos/' + repository
export const limit = 512 * 1024 * 1024

export function check(condition, message) {
  if (!condition) throw new Error(message)
}

async function binary(response, size) {
  check(response.status === 200 && Number.isSafeInteger(size) && size > 0 && size <= limit,
    'Download failed or has an invalid size.')
  const data = Buffer.alloc(size)
  let offset = 0
  for await (const chunk of response.body) {
    check(offset + chunk.length <= size, 'Oversized download.')
    data.set(chunk, offset)
    offset += chunk.length
  }
  check(offset === size, 'Truncated download.')
  return data
}

export function github(token, request = fetch) {
  const send = (url, options = {}) => request(url, {
    redirect:'manual', signal:AbortSignal.timeout(180000), ...options
  })
  const headers = {
    'X-GitHub-Api-Version':'2022-11-28',
    Accept:'application/vnd.github+json',
    ...(token && {Authorization:'Bearer ' + token})
  }

  // Never forward the API token to a signed storage URL or log the URL.
  async function download(response, size) {
    if (response.status === 302) {
      const url = new URL(response.headers.get('location'))
      check(url.protocol === 'https:' && !url.port && !url.username && !url.password &&
        (url.hostname.endsWith('.githubusercontent.com') || url.hostname.endsWith('.blob.core.windows.net')),
        'Unexpected download redirect.')
      response = await send(url.href)
    }
    return binary(response, size)
  }

  return {
    async json(path, {method = 'GET', body, optional = false} = {}) {
      const upload = Buffer.isBuffer(body)
      const response = await send((upload ? uploads : api) + path, {
        method, headers:{...headers, 'Content-Type':upload ? 'application/octet-stream' : 'application/json'},
        body:upload ? body : JSON.stringify(body)
      })
      if (optional && response.status === 404) return null
      check(response.ok, 'GitHub ' + method + ' ' + path + ' failed (HTTP ' + response.status + ').')
      return response.json()
    },
    async file(path, size) {
      const accept = path.startsWith('/actions/') ? headers.Accept : 'application/octet-stream'
      return download(await send(api + path, {headers:{...headers, Accept:accept}}), size)
    },
    async source(sha) {
      const response = await send(site + '/tree/' + sha, {method:'HEAD'})
      check(response.status === 200, 'The exact source revision is not publicly accessible.')
    },
    async anonymous(name, tag, size) {
      const first = await send(latest + name)
      const versioned = site + '/releases/download/' + tag + '/' + name
      check([301,302,307,308].includes(first.status) &&
        new URL(first.headers.get('location'), site).href === versioned, 'Latest points to a different release.')
      return download(await send(versioned), size)
    }
  }
}
