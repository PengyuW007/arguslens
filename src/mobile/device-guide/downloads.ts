// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const repo = 'https://github.com/PengyuW007/arguslens'

export type SelfEnrollment = {Mac?:boolean, Windows?:boolean}

// Confirm each platform against the service and the build offered by that channel.
export const dailyBuilds:{selfEnrollment:SelfEnrollment} = {
  selfEnrollment:{Mac:false, Windows:false}
}

// Enable only after approval and anonymous checksum verification of both installers.
export const stableRelease:{verified:boolean, selfEnrollment:SelfEnrollment} = {
  verified:false,
  selfEnrollment:{Mac:false, Windows:false}
}

export function enrollmentForDownloads() {
  return (stableRelease.verified === true ? stableRelease : dailyBuilds).selfEnrollment
}

export function downloadFor(platform:'Mac'|'Windows') {
  if (stableRelease.verified === true) {
    const file = platform === 'Mac' ? 'ArgusLens-macos-arm64.dmg' : 'ArgusLens-windows-x64.exe'
    return {href:repo + '/releases/latest/download/' + file, direct:true}
  }
  const workflow = platform === 'Mac' ? 'package-macos.yml' : 'package-windows.yml'
  return {href:repo + '/actions/workflows/' + workflow, direct:false}
}
