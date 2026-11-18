// Test helper: a stand-in for the browser's push, permission, network and storage, for screens and hooks that use pushSync.ts.
// Used only by tests.
import { vi } from 'vitest'
import type { PushEnvironment } from '../data/pushSync'
import type { KeyStore } from '../data/reminderCrypto'
import { toBase64Url } from '../domain/base64url'
import { memoryStorage } from './memoryStorage'

const publicKeyBytes = new Uint8Array(65).fill(7)
publicKeyBytes[0] = 4
const P256DH = toBase64Url(publicKeyBytes)
const AUTH = toBase64Url(new Uint8Array(16).fill(9))

function memoryKeyStore(): KeyStore {
  let stored: CryptoKey | undefined
  return {
    load: async () => stored,
    save: async (key) => {
      stored = key
    },
  }
}

/**
 * A working fake: permission granted, push supported, the server answers 200. Override any part with `overrides`.
 * `fetchImpl`, `pushManager` and `subscription` are spies the test can inspect.
 */
export function makeFakePushEnvironment(overrides: Partial<PushEnvironment> = {}, now = new Date('2026-11-22T12:00:00').getTime()) {
  let subscribed = false
  const subscription = {
    toJSON: () => ({ endpoint: 'https://web.push.apple.com/send/abc', keys: { p256dh: P256DH, auth: AUTH } }),
    unsubscribe: vi.fn(async () => true),
  }
  const pushManager = {
    getSubscription: vi.fn(async () => (subscribed ? subscription : null)),
    subscribe: vi.fn(async () => {
      subscribed = true
      return subscription
    }),
  }
  const fetchImpl = vi.fn(async () => new Response('{"ok":true}', { status: 200 }))
  const storage = memoryStorage()
  const env: PushEnvironment = {
    fetchImpl: fetchImpl as unknown as typeof fetch,
    storage,
    keyStore: memoryKeyStore(),
    now: () => now,
    timeZone: 'Asia/Jerusalem',
    vapidPublicKey: toBase64Url(publicKeyBytes),
    isSupported: () => true,
    permission: () => 'granted',
    requestPermission: async () => 'granted',
    registration: async () => ({ pushManager }),
    ...overrides,
  }
  return { env, fetchImpl, pushManager, subscription, storage }
}
