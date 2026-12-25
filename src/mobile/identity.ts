// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Only pass opaque, stable identifiers from one authenticated owner's snapshot.
export function identity(...parts: (string | undefined)[]) {
  return parts.every(part => typeof part === 'string' && part.trim()) ? JSON.stringify(parts) : undefined
}
