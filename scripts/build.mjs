// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {desktopIcons} from './icons.mjs'
import {legalDefines} from './legal.mjs'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {copyFile, mkdir} from 'node:fs/promises'
import {dirname, join} from 'node:path'

const root = join(import.meta.dirname, '..')
const out = join(root, 'out')

desktopIcons()
await build({
  absWorkingDir: root,
  entryPoints: ['src/main/main.ts', 'src/preload/preload.ts'],
  bundle: true,
  platform: 'node',
  mainFields: ['module', 'main'],
  external: ['electron'],
  outdir: out,
  entryNames: '[name]',
  outExtension: {'.js': '.cjs'}
})
await build({
  absWorkingDir: root,
  define: legalDefines(process.env.ARGUS_RELEASE),
  entryPoints: ['src/renderer/index.tsx'],
  bundle: true,
  minify: true,
  outfile: join(out, 'renderer/ui.js')
})

// OpenCode loads these ES modules from its own installed package.
for (const file of [
  'renderer/index.html', 'renderer/ui.css', 'renderer/assets/logo.svg',
  'opencode/index.js', 'opencode/policy.js', 'opencode/template.json'
]) {
  const target = join(out, file)
  await mkdir(dirname(target), {recursive: true})
  await copyFile(join(root, 'src', file), target)
}

if (process.platform === 'darwin') {
  const architecture = process.arch === 'arm64' ? 'arm64' : 'x86_64'
  execFileSync('xcrun', ['swiftc', '-O', '-target', architecture + '-apple-macosx12.0', 'src/main/mac-key.swift', '-o', join(out, 'mac-key')], {stdio: 'inherit'})
}
