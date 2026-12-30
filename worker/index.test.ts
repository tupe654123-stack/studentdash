// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toBase64Url } from '../src/domain/base64url'
import { MAX_API_REQUESTS_PER_HOUR, sha256Hex } from './api'
import worker from './index'
import { d1Repository } from './repository'
import { deviceRow, sqliteD1 } from './testSupport'
import type { Env } from './types'

const publicKey = new Uint8Array(65).fill(7)
publicKey[0] = 4

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: sqliteD1(),
    ASSETS: { fetch: vi.fn(async () => new Response('<html>app</html>', { headers: { 'Content-Type': 'text/html' } })) },
    VAPID_PUBLIC_KEY: 'pub',
    VAPID_PRIVATE_KEY: 'priv',
    VAPID_SUBJECT: 'mailto:owner@example.com',
    ...overrides,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('worker fetch', () => {
  it('serves the app files for everything that is not /api', async () => {
    const env = makeEnv()
    const response = await worker.fetch(new Request('https://unidash.example/#/tasks'), env)
    expect(await response.text()).toBe('<html>app</html>')
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1)
  })

  it('sends /api requests to the API and not to the app files', async () => {
    const env = makeEnv()
    const response = await worker.fetch(new Request('https://unidash.example/api/sync', { method: 'POST', body: '{}' }), env)
    expect(response.status).toBe(400)
    expect(env.ASSETS.fetch).not.toHaveBeenCalled()
  })

  it('sends calendar requests to the calendar part', async () => {
    const response = await worker.fetch(new Request('https://unidash.example/api/calendar/read', { method: 'POST', body: '{"link":"https://example.com/"}' }), makeEnv())
    expect(response.status).toBe(400)
    expect(await response.text()).toContain('college calendar link')
  })

  it('answers 404 for an unknown /api path', async () => {
    const response = await worker.fetch(new Request('https://unidash.example/api/unknown'), makeEnv())
    expect(response.status).toBe(404)
  })

  it('turns a database failure into a plain 500 without leaking details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = {
      prepare: () => {
        throw new Error('secret database detail')
      },
      batch: async () => [],
    }
    const body = {
      deviceId: 'ab'.repeat(16),
      secret: 'S'.repeat(40),
      subscription: { endpoint: 'https://web.push.apple.com/x', p256dh: toBase64Url(publicKey), auth: toBase64Url(new Uint8Array(16).fill(9)) },
      timeZone: 'Asia/Jerusalem',
      hour: 18,
      reminders: [],
    }
    const response = await worker.fetch(new Request('https://unidash.example/api/sync', { method: 'POST', body: JSON.stringify(body) }), makeEnv({ DB: broken }))
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('secret database detail')
  })
})

describe('worker scheduled', () => {
  it('runs without error on an empty database', async () => {
    const waiting: Promise<unknown>[] = []
    await worker.scheduled({}, makeEnv(), { waitUntil: (promise) => void waiting.push(promise) })
    await expect(Promise.all(waiting)).resolves.toBeDefined()
  })

  it('checks a connected calendar in a quiet minute, and only when the calendar key is set', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-22T10:00:00Z'))
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const env = makeEnv({
      VAPID_PUBLIC_KEY: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!,
      CALENDAR_KEY: toBase64Url(new Uint8Array(32).fill(3)),
    })
    const secret = 'S'.repeat(40)
    const id = 'ab'.repeat(16)
    await d1Repository(env.DB).upsertDevice(deviceRow({ id, secretHash: await sha256Hex(secret), updatedAt: Date.now() }))
    const body = JSON.stringify({ deviceId: id, secret, link: 'https://yedion.ono.ac.il/cal' })
    expect((await worker.fetch(new Request('https://unidash.example/api/calendar/watch', { method: 'POST', body }), env)).status).toBe(200)

    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR'))
    const run = async (runEnv: Env) => {
      const waiting: Promise<unknown>[] = []
      await worker.scheduled({}, runEnv, { waitUntil: (promise) => void waiting.push(promise) })
      await Promise.all(waiting)
    }
    await run({ ...env, CALENDAR_KEY: undefined })
    expect(fetched).not.toHaveBeenCalled()
    await run(env)
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(fetched.mock.calls[0][0]).toBe('https://yedion.ono.ac.il/cal')
  })

  it('does not crash when the push keys are not configured; it just reports it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const waiting: Promise<unknown>[] = []
    await worker.scheduled({}, makeEnv({ VAPID_PRIVATE_KEY: '' }), { waitUntil: (promise) => void waiting.push(promise) })
    await expect(Promise.all(waiting)).resolves.toBeDefined()
    expect(error).toHaveBeenCalled()
  })
})

describe('worker rate limit per client', () => {
  const call = (env: Env, ip: string) =>
    worker.fetch(new Request('https://unidash.example/api/nothing', { headers: { 'CF-Connecting-IP': ip } }), env)

  it('answers 429 once a client passes its hourly allowance, without affecting other clients', async () => {
    const env = makeEnv()
    for (let index = 0; index < MAX_API_REQUESTS_PER_HOUR; index += 1) expect((await call(env, '203.0.113.5')).status).toBe(404)
    const limited = await call(env, '203.0.113.5')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('3600')
    expect((await call(env, '203.0.113.6')).status).toBe(404)
  })

  it('never stores the visitor address itself, only a hash', async () => {
    const env = makeEnv()
    await call(env, '203.0.113.77')
    const rows = await env.DB.prepare('SELECT key FROM rate_limits').all<{ key: string }>()
    expect(rows.results.length).toBeGreaterThan(0)
    expect(JSON.stringify(rows.results)).not.toContain('203.0.113.77')
  })

  it('does not count requests for the app files', async () => {
    const env = makeEnv()
    for (let index = 0; index < 5; index += 1) await worker.fetch(new Request('https://unidash.example/', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env)
    const rows = await env.DB.prepare('SELECT COUNT(*) AS total FROM rate_limits').first<{ total: number }>()
    expect(rows?.total).toBe(0)
  })

  it('lets the request through (and logs) when the limiter itself fails, instead of taking the service down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const env = makeEnv()
    const failing = { ...env.DB, prepare: (query: string) => (query.includes('rate_limits') ? (() => { throw new Error('db down') })() : env.DB.prepare(query)) }
    const response = await worker.fetch(new Request('https://unidash.example/api/nothing'), { ...env, DB: failing })
    expect(response.status).toBe(404)
  })
})

