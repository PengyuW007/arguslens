#!/bin/bash
# Copyright 2026 PengyuW007
# https://github.com/PengyuW007/arguslens
# SPDX-License-Identifier: MPL-2.0

set -euo pipefail

[[ "$(uname -m)" == arm64 ]] || { echo 'Apple Silicon is required.' >&2; exit 1; }
export CSC_IDENTITY_AUTO_DISCOVERY=false
npm run packapp -- --mac dir --arm64 -c.mac.identity=null
app=dist/mac-arm64/ArgusLens.app
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
version=$(node -p "require('./package.json').version")
image="dist/ArgusLens-$version-arm64.dmg"
icon=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIconFile' "$app/Contents/Info.plist")
cp "$app/Contents/Resources/${icon%.icns}.icns" dist/mac-arm64/.VolumeIcon.icns
xcrun SetFile -a C dist/mac-arm64
ln -s /Applications dist/mac-arm64/Applications
hdiutil create -ov -volname ArgusLens -srcfolder dist/mac-arm64 -format UDZO "$image"
hdiutil verify "$image"
