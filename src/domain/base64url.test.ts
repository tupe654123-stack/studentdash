import { describe, expect, it } from 'vitest'
import { fromBase64Url, toBase64Url } from './base64url'

describe('base64url', () => {
  it('round trips every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index)
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes)
  })

  it('uses the URL-safe alphabet and no padding', () => {
    const text = toBase64Url(Uint8Array.from([251, 255, 254, 1]))
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(text).not.toContain('=')
    expect(text).toBe('-__-AQ')
  })

  it('encodes an empty array as an empty string and back', () => {
    expect(toBase64Url(new Uint8Array())).toBe('')
    expect(fromBase64Url('')).toEqual(new Uint8Array())
  })

  it('rejects characters that are not in the alphabet', () => {
    expect(() => fromBase64Url('ab*d')).toThrow()
    expect(() => fromBase64Url('ab+d')).toThrow()
    expect(() => fromBase64Url('abcd=')).toThrow()
  })
})
