// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {createHash} from 'node:crypto'
import {lstatSync, readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {check, latest, limit, repository, site} from './github.mjs'

const version = /^v(0|[1-9]\d{0,14})\.(0|[1-9]\d{0,14})\.(0|[1-9]\d{0,14})$/
const id = /^[1-9]\d{0,15}$/
export const digest = data => createHash('sha256').update(data).digest('hex')

export function inputs(env, phase, project) {
  const {RELEASE_TAG:tag, RELEASE_SHA:sha, OPERATION:operation} = env
  check(env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' &&
    env.GITHUB_REPOSITORY === repository && env.GITHUB_ACTOR === 'PengyuW007' &&
    env.GITHUB_TRIGGERING_ACTOR === env.GITHUB_ACTOR && env.GITHUB_RUN_ATTEMPT === '1' &&
    env.GITHUB_WORKFLOW_REF === repository + '/.github/workflows/stable-release.yml@refs/heads/main',
  'Only a fresh owner dispatch from main is allowed.')
  check(version.test(tag) && /^[a-f0-9]{40}$/.test(sha), 'Expected vX.Y.Z and a full lowercase SHA.')
  const publish = operation === 'publish'
  check((phase === 'verify' && (publish || operation === 'verify')) ||
    (publish && ['prepare','publish'].includes(phase)), 'Invalid operation.')
  const files = [
    {mac:true, name:'ArgusLens-macos-arm64.dmg', original:'ArgusLens-' + tag.slice(1) + '-arm64.dmg',
      hash:env.MAC_SHA256, run:env.MAC_RUN},
    {mac:false, name:'ArgusLens-windows-x64.exe', original:'ArgusLens Setup ' + tag.slice(1) + '.exe',
      hash:env.WINDOWS_SHA256, run:env.WINDOWS_RUN}
  ]
  check(files.every(file => /^[a-f0-9]{64}$/.test(file.hash)) && files[0].hash !== files[1].hash,
    'Supply both reviewed installer hashes.')
  if (publish) {
    check(env.REVIEWED === 'true' && env.GITHUB_SHA === sha && env.GITHUB_WORKFLOW_SHA === sha &&
      project.name === 'arguslens' && project.license === 'MPL-2.0' && 'v' + project.version === tag,
    'Confirm review and match the dispatch SHA, project, license and version.')
    check(files.every(file => id.test(file.run)) && files[0].run !== files[1].run, 'Supply distinct build run IDs.')
  }
  return {tag, sha, files, repoID:Number(env.GITHUB_REPOSITORY_ID)}
}

export function validateInstaller(file, data) {
  check(data.length >= 512 && data.length <= limit && digest(data) === file.hash,
    'Installer does not match the reviewed SHA-256.')
  // NSIS can use a 32-bit bootstrapper for an x64 application.
  const offset = data.readUInt32LE(60)
  check(file.mac ? data.toString('latin1', data.length - 512, data.length - 508) === 'koly' :
    data.readUInt16LE(0) === 0x5a4d && offset >= 64 && offset <= data.length - 4 &&
    data.readUInt32LE(offset) === 0x4550, 'Invalid DMG or PE signature.')
}

export async function authorize(api, release) {
  const repo = await api.json('')
  check(repo.full_name === repository && repo.id === release.repoID && repo.private === false &&
    repo.fork === false && repo.default_branch === 'main' && !repo.archived, 'Expected the public upstream repository.')
  const permission = await api.json('/collaborators/PengyuW007/permission')
  check(permission.permission === 'admin', 'Repository administrator access is required.')
  await api.source(release.sha)
  await current(api, release)
}

async function current(api, release) {
  const branch = await api.json('/branches/main')
  check(branch.name === 'main' && branch.protected === true, 'Require a protected main branch.')
  check(branch.commit.sha === release.sha, 'Main advanced. Review a fresh pair of builds.')
}

function newer(tag, previous) {
  const before = version.exec(previous)
  check(before, 'Review the existing nonstandard stable version.')
  const next = version.exec(tag)
  for (let i = 1; i <= 3; i++) {
    if (next[i] !== before[i]) return Number(next[i]) > Number(before[i])
  }
  return false
}

async function history(api, release, draftID) {
  for (let page = 1; ; page++) {
    const records = await api.json('/releases?per_page=100&page=' + page)
    check(Array.isArray(records), 'Cannot inspect existing releases.')
    for (const item of records) {
      if (draftID && item.id === draftID) continue
      check(item.tag_name !== release.tag, 'This version already has a release or draft.')
      if (!item.draft && !item.prerelease) {
        check(newer(release.tag, item.tag_name), 'Stable versions must increase.')
      }
    }
    if (records.length < 100) break
  }
}

async function tagRef(api, release, expected) {
  const ref = await api.json('/git/ref/tags/' + release.tag, {optional:true})
  check(expected ? ref?.ref === 'refs/tags/' + release.tag && ref.object.type === 'commit' &&
    ref.object.sha === release.sha : ref === null, 'Tag already exists, is missing or changed. Never move a tag.')
}

function checksums(files) {
  return Buffer.from(files.map(file => file.hash + '  ' + file.name + '\n').join(''))
}

function notes({tag, sha, files}) {
  const source = site + '/tree/' + sha
  const documents = site + '/blob/' + sha
  return [
    'ArgusLens ' + tag + ' for Apple Silicon (DMG) and Windows x64 (EXE).',
    'Check the installer against SHA256SUMS before opening it. These builds are not notarized or publisher-signed.',
    'Copyright 2026 PengyuW007. [Corresponding source at ' + sha + '](' + source + ') under the ' +
      '[Mozilla Public License 2.0](' + documents + '/LICENSE). ' +
      '[Notices](' + documents + '/NOTICE) and [third-party licenses](' + documents + '/THIRD_PARTY_NOTICES.md).',
    ...files.map(file => '[Build for ' + file.name + '](' + site + '/actions/runs/' + file.run + ') SHA-256 `' + file.hash + '`')
  ].join('\n\n')
}

function validateAssets(assets, files) {
  check(assets.length === files.length, 'Unexpected release asset count.')
  for (const file of files) {
    const asset = assets.find(a => a.name === file.name)
    check(asset && Number.isSafeInteger(asset.id) && asset.id > 0 && asset.state === 'uploaded' &&
      asset.digest === 'sha256:' + file.hash && asset.size > 0 && asset.size <= limit &&
      (!file.data || asset.size === file.data.length), 'Release asset is incomplete or has the wrong digest.')
  }
}

export async function publish(api, release, directory, report, expiry) {
  const {tag, sha, files} = release
  const fresh = () => check(Number.isSafeInteger(expiry) && expiry > Date.now(), 'Source artifacts expired.')
  check(readdirSync(directory).length === 2, 'Expected exactly two staged installers.')
  const payloads = files.map(file => {
    const path = join(directory, file.name)
    const stat = lstatSync(path)
    check(stat.isFile() && stat.size <= limit, 'Expected a regular installer file.')
    const data = readFileSync(path)
    validateInstaller(file, data)
    return {...file, data}
  })
  const data = checksums(files)
  payloads.push({name:'SHA256SUMS', data, hash:digest(data)})

  await history(api, release)
  const previous = await api.json('/releases/latest', {optional:true})
  if (previous) {
    check(Number.isSafeInteger(previous.id) && newer(tag, previous.tag_name), 'Unexpected prior stable release.')
    report('Previous latest was ' + previous.tag_name + ' (release ID ' + previous.id + ').')
  } else {
    report('No prior latest release was found.')
  }
  await tagRef(api, release, false)
  await current(api, release)
  fresh()
  const body = notes(release)
  const draft = await api.json('/releases', {method:'POST', body:{
    tag_name:tag, target_commitish:sha, name:'ArgusLens ' + tag, body, draft:true, prerelease:false, make_latest:'false'
  }})
  function checkDraft(record) {
    check(Number.isSafeInteger(draft.id) && draft.id > 0 && record.id === draft.id && record.draft === true &&
      record.prerelease === false && record.tag_name === tag && record.target_commitish === sha &&
      record.body.replaceAll('\r\n','\n') === body, 'Draft identity or release notes changed.')
  }
  checkDraft(draft)
  report('Draft ID ' + draft.id + ' for ' + tag + ' at ' + sha + '.')
  const path = '/releases/' + draft.id
  for (const file of payloads) {
    const asset = await api.json(path + '/assets?name=' + file.name, {method:'POST', body:file.data})
    validateAssets([asset], [file])
    const bytes = await api.file('/releases/assets/' + asset.id, asset.size)
    check(digest(bytes) === file.hash, 'Draft readback failed.')
  }
  async function completeDraft() {
    const record = await api.json(path)
    checkDraft(record)
    validateAssets(record.assets, payloads)
  }
  await completeDraft()
  await history(api, release, draft.id)
  async function unchangedLatest() {
    const latest = await api.json('/releases/latest', {optional:true})
    check(latest?.id === previous?.id && latest?.tag_name === previous?.tag_name,
      'Latest changed during staging. Inspect the draft and tag.')
  }
  await unchangedLatest()
  await current(api, release)
  fresh()
  await api.json('/git/refs', {method:'POST', body:{ref:'refs/tags/' + tag, sha}})
  await completeDraft()
  await unchangedLatest()
  await current(api, release)
  await tagRef(api, release, true)
  fresh()
  report('Publication requested. If interrupted, inspect GitHub before retrying. Never move or delete the tag.')
  let result
  try {
    result = await api.json(path, {method:'PATCH', body:{draft:false, prerelease:false, make_latest:'true'}})
  } catch {
    // A timeout may occur after GitHub commits the change. Never replay a write.
    report('Publication response unavailable. Checking the existing release by ID without repeating the request.')
    result = await api.json(path)
  }
  check(result.id === draft.id && result.tag_name === tag && result.draft === false && result.prerelease === false &&
    result.immutable === true && result.body.replaceAll('\r\n','\n') === body,
    'Publication or immutability unconfirmed. Inspect the existing release before retrying.')
  validateAssets(result.assets, payloads)
  await tagRef(api, release, true)
  report('Published ' + tag + '. Anonymous verification is still required.')
}

export async function verify(api, release, report) {
  const {tag, sha, files} = release
  const data = checksums(files)
  const manifest = {name:'SHA256SUMS', data, hash:digest(data)}
  const stable = await api.json('/releases/latest')
  check(stable.tag_name === tag && stable.draft === false && stable.prerelease === false && stable.immutable === true,
    'Expected the reviewed immutable stable release as latest.')
  check(stable.body.includes(site + '/tree/' + sha) && stable.body.includes(site + '/blob/' + sha + '/LICENSE') &&
    files.every(file => stable.body.includes(file.hash)), 'Check the release source, license and installer hashes.')
  await tagRef(api, release, true)
  await api.source(sha)
  validateAssets(stable.assets, [...files, manifest])
  const results = []
  for (const file of [...files, manifest]) {
    const {size} = stable.assets.find(asset => asset.name === file.name)
    const bytes = await api.anonymous(file.name, tag, size)
    check(digest(bytes) === file.hash, 'Anonymous SHA-256 mismatch for ' + file.name)
    results.push('- ' + latest + file.name + ' (' + size + ' bytes, SHA-256 `' + file.hash + '`)')
  }
  check((await api.json('/releases/latest')).id === stable.id, 'Latest changed during verification.')
  report(['## Anonymous downloads verified', tag + ' at ' + sha + ' on ' + new Date().toISOString(),
    ...results, 'Both installer links passed. The mobile owner can review first activation separately.'].join('\n\n'))
}
