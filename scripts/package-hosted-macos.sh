#!/bin/bash
set -euo pipefail

[[ "$(uname -m)" == arm64 ]] || { echo 'Apple Silicon is required.' >&2; exit 1; }
export CSC_IDENTITY_AUTO_DISCOVERY=false
npm run packapp -- --mac dir --arm64 -c.mac.identity=null
app=dist/mac-arm64/ArgusLens.app
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
version=$(node -p "require('./package.json').version")
image="dist/ArgusLens-$version-arm64.dmg"
ln -s /Applications dist/mac-arm64/Applications
hdiutil create -ov -volname ArgusLens -srcfolder dist/mac-arm64 -format UDZO "$image"
hdiutil verify "$image"
