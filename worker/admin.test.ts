// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX } from '../src/domain/reminders'
import { handleAdmin, type AdminDeps } from './admin'
import { MAX_DEVICES } from './api'
import { memoryRepository, type Repository } from './repository'
import { deviceRow } from './testSupport'
import type { PushResult, VapidKeys } from './webpush'

const NOW = Date.parse('2026-11-22T12:00:00Z')
const KEY = `uda_${'k'.repeat(43)}`
const VAPID: VapidKeys = { subject: 'https://x.example', publicKey: 'pub', privateKey: 'priv' }

async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function setup(overrides: Partial<AdminDeps> = {}, sendResult: PushResult = 'ok') {
  const repo = memoryRepository()
  const send = vi.fn(async () => sendResult)
  const deps: AdminDeps = { adminKeyHash: await sha256Hex(KEY), vapid: VAPID, fetchImpl: vi.fn() as unknown as typeof fetch, send, ...overrides }
  const call = (method: string, path: string, body?: unknown, key: string | null = KEY, client = 'c1', now = NOW) =>
    handleAdmin(
      new Request(`https://x.example/api/admin${path}`, { method, headers: key === null ? {} : { Authorization: `Bearer ${key}` }, body: body === undefined ? undefined : JSON.stringify(body) }),
      repo,
      now,
      client,
      deps,
    )
  return { repo, send, call }
}

const ID_A = 'aaaaaaaa11111111aaaaaaaa11111111'
const ID_B = 'bbbbbbbb22222222bbbbbbbb22222222'

async function withDevices(repo: Repository) {
  await repo.upsertDevice(deviceRow({ id: ID_A, announcements: true, hour: 7, timeZone: 'Asia/Jerusalem', endpoint: 'https://web.push.apple.com/send/SECRET-A', updatedAt: NOW - 1000 }))
  await repo.upsertDevice(deviceRow({ id: ID_B, announcements: false, timeZone: 'Europe/Paris', updatedAt: NOW - 2000 }))
  await repo.replaceReminders(ID_A, [{ id: 'r1', dueUtc: NOW + 1000, cipher: 'c', iv: 'i' }])
}

describe('admin access', () => {
  it('does not exist at all when no admin key is configured', async () => {
    const { call } = await setup({ adminKeyHash: undefined })
    expect((await call('GET', '/stats')).status).toBe(404)
  })

  it('refuses a missing or wrong key', async () => {
    const { call } = await setup()
    expect((await call('GET', '/stats', undefined, null)).status).toBe(401)
    expect((await call('GET', '/stats', undefined, 'uda_wrong')).status).toBe(401)
    expect((await call('GET', '/stats', undefined, `${KEY}x`)).status).toBe(401)
  })

  it('accepts the right key', async () => {
    const { call } = await setup()
    expect((await call('GET', '/stats')).status).toBe(200)
  })

  it('limits how many admin requests one client can make in an hour', async () => {
    const { call } = await setup()
    let last = 200
    for (let index = 0; index < 121; index += 1) last = (await call('GET', '/stats', undefined, 'uda_wrong')).status
    expect(last).toBe(429)
    expect((await call('GET', '/stats', undefined, KEY, 'another-client')).status).toBe(200)
  })

  it('answers 404 for unknown admin paths and 405 for the wrong method', async () => {
    const { call } = await setup()
    expect((await call('GET', '/nothing')).status).toBe(404)
    expect((await call('POST', '/stats')).status).toBe(405)
  })
})

describe('admin stats and devices', () => {
  it('reports counts, capacity, feedback and when the minute job last ran', async () => {
    const { repo, call } = await setup()
    await withDevices(repo)
    await repo.addFeedback('מעולה', '', NOW)
    await repo.setMeta('cron_last_run', String(NOW - 5000))
    const body = await (await call('GET', '/stats')).json()
    expect(body).toEqual({ devices: 2, announcementOptIns: 1, reminders: 1, capacity: MAX_DEVICES, feedback: 1, cronLastRunAt: NOW - 5000 })
  })

  it('says null when the minute job has never reported', async () => {
    const { call } = await setup()
    expect(((await (await call('GET', '/stats')).json()) as { cronLastRunAt: unknown }).cronLastRunAt).toBeNull()
  })

  it('lists devices masked: a short ref, zone, hour, opt-in, last sync and reminder count, and nothing secret', async () => {
    const { repo, call } = await setup()
    await withDevices(repo)
    const text = await (await call('GET', '/devices')).text()
    expect(text).not.toContain('SECRET-A')
    expect(text).not.toContain(ID_A)
    expect(text).not.toContain('hash')
    const list = JSON.parse(text) as { ref: string; reminders: number; announcements: boolean }[]
    expect(list).toHaveLength(2)
    expect(list.find((device) => device.ref === 'aaaaaaaa')).toMatchObject({ announcements: true, hour: 7, timeZone: 'Asia/Jerusalem', updatedAt: NOW - 1000, reminders: 1 })
  })

  it('removes a device by its ref, and says when the ref matches nothing or is too short', async () => {
    const { repo, call } = await setup()
    await withDevices(repo)
    expect((await call('DELETE', '/devices/aaaaaaaa')).status).toBe(200)
    expect(await repo.findDevice(ID_A)).toBeUndefined()
    expect((await call('DELETE', '/devices/cccccccc')).status).toBe(404)
    expect((await call('DELETE', '/devices/aa')).status).toBe(400)
    expect(await repo.findDevice(ID_B)).toBeDefined()
  })

  it('refuses to remove when the ref matches more than one device', async () => {
    const { repo, call } = await setup()
    await repo.upsertDevice(deviceRow({ id: 'abababab00000000000000000000000a' }))
    await repo.upsertDevice(deviceRow({ id: 'abababab00000000000000000000000b' }))
    expect((await call('DELETE', '/devices/abababab')).status).toBe(409)
  })

  it('sends a test notification to one device right now', async () => {
    const { repo, call, send } = await setup()
    await withDevices(repo)
    const response = await call('POST', '/devices/aaaaaaaa/test')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ result: 'ok' })
    expect(send).toHaveBeenCalledTimes(1)
    const sentPayload = (send.mock.calls[0] as unknown as [unknown, Uint8Array])[1]
    expect(JSON.parse(new TextDecoder().decode(sentPayload))).toEqual({ v: 1, kind: 'test' })
  })

  it('forgets a device whose push address is gone when the test finds out', async () => {
    const { repo, call } = await setup({}, 'gone')
    await withDevices(repo)
    expect(await (await call('POST', '/devices/aaaaaaaa/test')).json()).toEqual({ result: 'gone' })
    expect(await repo.findDevice(ID_A)).toBeUndefined()
  })
})

describe('admin announcements', () => {
  it('saves an announcement for everyone who opted in', async () => {
    const { repo, call } = await setup()
    const response = await call('POST', '/announce', { title: 'גרסה חדשה', body: 'סגור ופתח את האפליקציה' })
    expect(response.status).toBe(200)
    expect((await repo.latestAnnouncement())?.title).toBe('גרסה חדשה')
  })

  it('refuses empty or too long text', async () => {
    const { call } = await setup()
    expect((await call('POST', '/announce', { title: '', body: 'x' })).status).toBe(400)
    expect((await call('POST', '/announce', { title: 'x', body: '   ' })).status).toBe(400)
    expect((await call('POST', '/announce', { title: 'x'.repeat(ANNOUNCEMENT_TITLE_MAX + 1), body: 'y' })).status).toBe(400)
    expect((await call('POST', '/announce', { title: 'x', body: 'y'.repeat(ANNOUNCEMENT_BODY_MAX + 1) })).status).toBe(400)
    expect((await call('POST', '/announce', { title: 5, body: 'y' })).status).toBe(400)
  })

  it('allows one announcement an hour', async () => {
    const { call } = await setup()
    expect((await call('POST', '/announce', { title: 'א', body: 'ב' })).status).toBe(200)
    expect((await call('POST', '/announce', { title: 'ג', body: 'ד' }, KEY, 'c1', NOW + 1000)).status).toBe(429)
    expect((await call('POST', '/announce', { title: 'ג', body: 'ד' }, KEY, 'c1', NOW + 3_600_001)).status).toBe(200)
  })

  it('lists the announcements sent, newest first', async () => {
    const { call } = await setup()
    await call('POST', '/announce', { title: 'ראשונה', body: 'א' })
    await call('POST', '/announce', { title: 'שנייה', body: 'ב' }, KEY, 'c1', NOW + 3_700_000)
    const list = (await (await call('GET', '/announcements')).json()) as { title: string }[]
    expect(list.map((item) => item.title)).toEqual(['שנייה', 'ראשונה'])
  })
})

describe('admin feedback', () => {
  it('lists feedback and deletes a message', async () => {
    const { repo, call } = await setup()
    await repo.addFeedback('הכול טוב', 'דנה', NOW)
    const list = (await (await call('GET', '/feedback')).json()) as { id: number; message: string; sender: string }[]
    expect(list).toEqual([expect.objectContaining({ message: 'הכול טוב', sender: 'דנה' })])
    expect((await call('DELETE', `/feedback/${list[0].id}`)).status).toBe(200)
    expect((await call('DELETE', `/feedback/${list[0].id}`)).status).toBe(404)
    expect(await repo.countFeedback()).toBe(0)
  })
})
