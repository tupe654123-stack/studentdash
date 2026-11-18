// URL-safe base64 ("base64url", RFC 4648 section 5) without padding. Works in the browser, a service worker and a Cloudflare Worker.

const ALPHABET = /^[A-Za-z0-9_-]*$/

/** Bytes to text using A-Z a-z 0-9 - _ and no "=" padding. */
export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The reverse of toBase64Url. Throws when the text contains anything outside the URL-safe alphabet. */
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!ALPHABET.test(text) || text.length % 4 === 1) throw new Error('Not valid base64url text')
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}
