import { describe, expect, it } from 'vitest'
import { decryptTitle, encryptTitle, generateTitleKey, getOrCreateKey, type KeyStore } from './reminderCrypto'

function memoryStore(): KeyStore & { saves: number } {
  let stored: CryptoKey | undefined
  const store = {
    saves: 0,
    load: async () => stored,
    save: async (key: CryptoKey) => {
      stored = key
      store.saves += 1
    },
  }
  return store
}

describe('encryptTitle / decryptTitle', () => {
  it('round trips a Hebrew title', async () => {
    const key = await generateTitleKey()
    const { cipher, iv } = await encryptTitle(key, 'תרגיל 2: אלגברה לינארית')
    expect(await decryptTitle(key, cipher, iv)).toBe('תרגיל 2: אלגברה לינארית')
  })

  it('never contains the title and uses URL-safe text', async () => {
    const key = await generateTitleKey()
    const { cipher, iv } = await encryptTitle(key, 'Secret homework')
    expect(`${cipher}${iv}`).not.toContain('Secret')
    expect(cipher).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(iv).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('gives a different result each time for the same title (random iv)', async () => {
    const key = await generateTitleKey()
    const first = await encryptTitle(key, 'same')
    const second = await encryptTitle(key, 'same')
    expect(first.iv).not.toBe(second.iv)
    expect(first.cipher).not.toBe(second.cipher)
  })

  it('returns undefined with the wrong key', async () => {
    const { cipher, iv } = await encryptTitle(await generateTitleKey(), 'title')
    expect(await decryptTitle(await generateTitleKey(), cipher, iv)).toBeUndefined()
  })

  it('returns undefined for damaged or malformed input instead of throwing', async () => {
    const key = await generateTitleKey()
    const { cipher, iv } = await encryptTitle(key, 'title')
    expect(await decryptTitle(key, `${cipher.slice(0, -2)}AA`, iv)).toBeUndefined()
    expect(await decryptTitle(key, '***', iv)).toBeUndefined()
    expect(await decryptTitle(key, cipher, '')).toBeUndefined()
  })
})

describe('generateTitleKey', () => {
  it('makes a key that cannot be exported, so it cannot leave the device', async () => {
    const key = await generateTitleKey()
    expect(key.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow()
  })
})

describe('getOrCreateKey', () => {
  it('creates and saves a key the first time, then keeps reusing it', async () => {
    const store = memoryStore()
    const first = await getOrCreateKey(store)
    const second = await getOrCreateKey(store)
    expect(second).toBe(first)
    expect(store.saves).toBe(1)
  })
})
