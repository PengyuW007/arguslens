// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {Resvg} from '@resvg/resvg-js'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'

const master = readFileSync('src/renderer/assets/logo.svg', 'utf8')
const fullBleed = master.replace('rx="230"', 'rx="0"')
// Keep the entire glyph inside the maskable icon's central 80% diameter.
const maskable = fullBleed.replace('id="lens"', 'id="lens" transform="translate(90 90) scale(.82)"')
const mac = master.replace('viewBox="0 0 1000 1000"', 'viewBox="-120 -120 1240 1240"')

function png(svg, size) {
  return new Resvg(svg, {fitTo:{mode:'width', value:size}}).render().asPng()
}

export function mobileIcons() {
  return {'192.png':png(fullBleed,192), '512.png':png(fullBleed,512), 'maskable.png':png(maskable,512)}
}

// An ICO directory points to one PNG per Windows display size.
export function windowsIcon() {
  const sizes = [16,20,24,32,40,48,64,96,128,256]
  const directory = Buffer.alloc(6 + 16 * sizes.length)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  const frames = sizes.map((size, index) => {
    const frame = png(master, size)
    const entry = 6 + index * 16
    directory[entry] = directory[entry+1] = size === 256 ? 0 : size
    directory.writeUInt16LE(1, entry+4)
    directory.writeUInt16LE(32, entry+6)
    directory.writeUInt32LE(frame.length, entry+8)
    directory.writeUInt32LE(offset, entry+12)
    offset += frame.length
    return frame
  })
  return Buffer.concat([directory,...frames])
}

export function desktopIcons() {
  mkdirSync('out/icons', {recursive:true})
  writeFileSync('out/icons/app.ico', windowsIcon())
  writeFileSync('out/icons/mac.png', png(mac,1024))
}

if (import.meta.main) {
  for (const [name,data] of Object.entries(mobileIcons())) writeFileSync('src/mobile/'+name,data)
}
