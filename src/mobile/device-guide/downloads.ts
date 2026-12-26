// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const repo = 'https://github.com/PengyuW007/arguslens'

// Enable once both latest-release links have passed an anonymous download check.
export const stableRelease = {verified:false}

export function downloadFor(platform:'Mac'|'Windows') {
  if (stableRelease.verified === true) {
    const file = platform === 'Mac' ? 'ArgusLens-macos-arm64.dmg' : 'ArgusLens-windows-x64.exe'
    return {href:repo + '/releases/latest/download/' + file, direct:true}
  }
  const workflow = platform === 'Mac' ? 'package-macos.yml' : 'package-windows.yml'
  return {href:repo + '/actions/workflows/' + workflow, direct:false}
}
