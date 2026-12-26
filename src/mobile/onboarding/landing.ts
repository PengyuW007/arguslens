// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {useReader} from '../reader'

// Background polls retain the last successful snapshot. A failed poll can
// retain it too, so only infer the absence of devices on a healthy read.
export function landingPage({data, message, offline}: ReturnType<typeof useReader>) {
  if (!data || message || offline) return undefined
  return data.devices.length ? 'quota' : 'intelligence'
}
