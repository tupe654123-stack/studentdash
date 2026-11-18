import { describe, expect, it } from 'vitest'
import { isWebLink } from './links'

describe('isWebLink', () => {
  it.each(['https://moodle.example/a1', 'http://x.example', 'HTTPS://X.EXAMPLE/path?q=1&b=2#frag', 'https://x.example/דף'])('accepts %s', (link) => {
    expect(isWebLink(link)).toBe(true)
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://x.example',
    '//x.example',
    'https://',
    'https://x.example/a b',
    'https://x.example/a\nEND:VEVENT',
    'https://x.example/a\r\nATTENDEE:evil',
    'https://x.example/a\tb',
    'https://x.example/\u0000',
    `https://x.example/${'a'.repeat(3000)}`,
    '',
  ])('rejects %j', (link) => {
    expect(isWebLink(link)).toBe(false)
  })

  it('accepts a link of exactly the longest size the loader accepts (2000) and rejects one more character', () => {
    const prefix = 'https://x.example/'
    expect(isWebLink(prefix + 'a'.repeat(2000 - prefix.length))).toBe(true)
    expect(isWebLink(prefix + 'a'.repeat(2001 - prefix.length))).toBe(false)
  })
})
