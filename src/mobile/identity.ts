// Only pass opaque, stable identifiers from one authenticated owner's snapshot.
export function identity(...parts: (string | undefined)[]) {
  return parts.every(part => typeof part === 'string' && part.trim()) ? JSON.stringify(parts) : undefined
}
