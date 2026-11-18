import { describe, expect, it, vi } from 'vitest'
import { memoryStorage } from '../testing/memoryStorage'
import { adminRequest, clearAdminKey, loadAdminKey, saveAdminKey, verifyAdminKey } from './adminApi'

const KEY = `uda_${'k'.repeat(43)}`

function fakeFetch(status: number, body: unknown = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
}

describe('admin key storage', () => {
  it('remembers the key on this device, and forgets it', () => {
    const storage = memoryStorage()
    expect(loadAdminKey(storage)).toBeUndefined()
    expect(saveAdminKey(KEY, storage)).toBe(true)
    expect(loadAdminKey(storage)).toBe(KEY)
    clearAdminKey(storage)
    expect(loadAdminKey(storage)).toBeUndefined()
  })

  it('does not crash when the browser blocks storage', () => {
    const blocked = memoryStorage({}, true)
    expect(loadAdminKey(blocked)).toBeUndefined()
    expect(saveAdminKey(KEY, blocked)).toBe(false)
    expect(() => clearAdminKey(blocked)).not.toThrow()
  })
})

describe('adminRequest', () => {
  it('sends the key as a bearer token and a JSON body, and returns the parsed answer', async () => {
    const fetchImpl = fakeFetch(200, { devices: 2 })
    const result = await adminRequest<{ devices: number }>(KEY, 'POST', '/announce', { title: 'א', body: 'ב' }, fetchImpl as unknown as typeof fetch)
    expect(result).toEqual({ ok: true, status: 200, data: { devices: 2 } })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/admin/announce')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`)
    expect(JSON.parse(String(init.body))).toEqual({ title: 'א', body: 'ב' })
  })

  it('reports the status when the server refuses, without data it cannot read', async () => {
    expect(await adminRequest(KEY, 'GET', '/stats', undefined, fakeFetch(401) as unknown as typeof fetch)).toMatchObject({ ok: false, status: 401 })
  })

  it('reports status 0 when there is no network instead of throwing', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('offline')
    })
    expect(await adminRequest(KEY, 'GET', '/stats', undefined, offline as unknown as typeof fetch)).toEqual({ ok: false, status: 0 })
  })
})

describe('verifyAdminKey', () => {
  it.each([
    [200, 'ok'],
    [401, 'wrong'],
    [404, 'unavailable'],
    [429, 'unavailable'],
    [500, 'unavailable'],
  ] as const)('status %i means %s', async (status, expected) => {
    expect(await verifyAdminKey(KEY, fakeFetch(status) as unknown as typeof fetch)).toBe(expected)
  })

  it('says unavailable when there is no network', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('offline')
    })
    expect(await verifyAdminKey(KEY, offline as unknown as typeof fetch)).toBe('unavailable')
  })
})
