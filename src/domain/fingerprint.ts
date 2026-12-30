/** FNV-1a, 32 bits, in base 36: a short stable fingerprint of a text (not security; only to tell things apart). */
export function fingerprint(text: string): string {
  let hash = 0x811c9dc5
  for (const character of text) {
    hash ^= character.codePointAt(0)!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}
