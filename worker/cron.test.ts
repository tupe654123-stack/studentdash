// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { parseReminderPayload } from '../src/domain/reminders'
import { DEFAULT_BATCH, DEVICE_RETENTION_DAYS, isCleanupTime, runAnnouncements, runCleanup, runCron } from './cron'
import { memoryRepository, type Repository } from './repository'
import { deviceRow } from './testSupport'
import type { ReminderRow } from './types'
import { InvalidSubscriptionError, MAX_PAYLOAD_BYTES, type PushResult, type VapidKeys } from './webpush'

/** Sunday 22 November 2026, 18:05 in Jerusalem (UTC+2). */
const NOW = Date.parse('2026-11-22T18:05:00+02:00')
const DAY_MS = 24 * 60 * 60 * 1000
const VAPID: VapidKeys = { subject: 'mailto:owner@example.com', publicKey: 'pub', privateKey: 'priv' }

const reminder = (id: string, dueUtc = NOW + 2 * DAY_MS, cipher = `cipher-${id}`): ReminderRow => ({ id, dueUtc, cipher, iv: `iv-${id}` })

async function addDevice(repo: Repository, id: string, overrides = {}, reminders: ReminderRow[] = [reminder('a')]): Promise<void> {
  await repo.upsertDevice(deviceRow({ id, ...overrides }))
  await repo.replaceReminders(id, reminders)
}

function fakeSend(result: PushResult | Error = 'ok') {
  const calls: { endpoint: string; payload: Uint8Array<ArrayBuffer> }[] = []
  const send = vi.fn(async (sub: { endpoint: string }, payload: Uint8Array<ArrayBuffer>) => {
    calls.push({ endpoint: sub.endpoint, payload })
    if (result instanceof Error) throw result
    return result
  })
  return { send, calls }
}

const run = (repo: Repository, send: ReturnType<typeof fakeSend>['send'], options: { batch?: number } = {}, now = NOW) =>
  runCron(repo, VAPID, fetch, now, { ...options, send })

describe('runCron', () => {
  it('sends one notification to a device whose hour has come, with only the encrypted fields', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send, calls } = fakeSend()
    const result = await run(repo, send)
    expect(result).toMatchObject({ sent: 1, removed: 0, retried: 0 })
    expect(send).toHaveBeenCalledTimes(1)
    const payload = JSON.parse(new TextDecoder().decode(calls[0].payload))
    expect(Object.keys(payload).sort()).toEqual(['hidden', 'items', 'v'])
    expect(payload.items).toEqual([{ d: NOW + 2 * DAY_MS, c: 'cipher-a', i: 'iv-a' }])
    expect(parseReminderPayload(payload)).toBeDefined()
    expect((await repo.findDevice('d1'))?.lastSentDate).toBe('2026-11-22')
  })

  it('sends only once a day even when the job runs again and again', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend()
    await run(repo, send)
    await run(repo, send, {}, NOW + 60_000)
    await run(repo, send, {}, NOW + 30 * 60_000)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('still sends in the hour after the chosen one when the first hour was missed, but not later than that', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend()
    await run(repo, send, {}, NOW + 90 * 60_000)
    expect(send).toHaveBeenCalledTimes(1)
    const lateRepo = memoryRepository()
    await addDevice(lateRepo, 'd2')
    const late = fakeSend()
    await run(lateRepo, late.send, {}, NOW + 125 * 60_000)
    expect(late.send).not.toHaveBeenCalled()
  })

  it('sends again on the next day', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend()
    await run(repo, send)
    await run(repo, send, {}, NOW + DAY_MS)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('two jobs running at the same moment still send once', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend()
    await Promise.all([run(repo, send), run(repo, send)])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('uses the device’s own time zone: it is only 11:05 in New York', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'ny', { timeZone: 'America/New_York' })
    const { send } = fakeSend()
    await run(repo, send)
    expect(send).not.toHaveBeenCalled()
    expect((await repo.findDevice('ny'))?.lastSentDate).toBeNull()
  })

  it('stays quiet when nothing is due within the window (and does not use up the day)', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1', {}, [reminder('far', NOW + 10 * DAY_MS)])
    const { send } = fakeSend()
    expect(await run(repo, send)).toMatchObject({ sent: 0 })
    expect(send).not.toHaveBeenCalled()
    expect((await repo.findDevice('d1'))?.lastSentDate).toBeNull()
  })

  it('removes a device whose push subscription is gone', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend('gone')
    expect(await run(repo, send)).toMatchObject({ sent: 0, removed: 1 })
    expect(await repo.findDevice('d1')).toBeUndefined()
  })

  it('removes a device whose stored keys cannot be used at all', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend(new InvalidSubscriptionError('Invalid subscription public key'))
    expect(await run(repo, send)).toMatchObject({ removed: 1 })
    expect(await repo.findDevice('d1')).toBeUndefined()
  })

  it('gives the day back after a temporary failure so the next run tries again', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1', { lastSentDate: '2026-11-21' })
    const failing = fakeSend('retry')
    expect(await run(repo, failing.send)).toMatchObject({ sent: 0, retried: 1 })
    expect((await repo.findDevice('d1'))?.lastSentDate).toBe('2026-11-21')
    const working = fakeSend('ok')
    expect(await run(repo, working.send, {}, NOW + 60_000)).toMatchObject({ sent: 1 })
  })

  it('handles only a few devices per run and leaves the rest for the next run', async () => {
    const repo = memoryRepository()
    for (let index = 0; index < 8; index += 1) await addDevice(repo, `d${index}`)
    const { send } = fakeSend()
    expect(DEFAULT_BATCH).toBe(5)
    await run(repo, send, { batch: 5 })
    expect(send).toHaveBeenCalledTimes(5)
    await run(repo, send, { batch: 5 }, NOW + 60_000)
    expect(send).toHaveBeenCalledTimes(8)
  })

  it('moves reminders that would not fit in one push message into the "and N more" count', async () => {
    const repo = memoryRepository()
    const bulky = Array.from({ length: 12 }, (_, index) => reminder(`r${index}`, NOW + DAY_MS + index * 1000, 'c'.repeat(1024)))
    await addDevice(repo, 'd1', {}, bulky)
    const { send, calls } = fakeSend()
    await run(repo, send)
    expect(calls[0].payload.length).toBeLessThanOrEqual(MAX_PAYLOAD_BYTES)
    const payload = parseReminderPayload(JSON.parse(new TextDecoder().decode(calls[0].payload)))
    expect(payload).toBeDefined()
    expect((payload?.items.length ?? 0) + (payload?.hidden ?? 0)).toBe(12)
    expect(payload?.hidden).toBeGreaterThan(0)
  })

  it('skips a device with an unusable stored time zone instead of failing the whole run', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'bad', { timeZone: 'Mars/Olympus' })
    await addDevice(repo, 'good')
    const { send } = fakeSend()
    expect(await run(repo, send)).toMatchObject({ sent: 1 })
  })

  it('keeps the phone and gives the day back when sending fails for any other reason (a server problem must never delete phones)', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const { send } = fakeSend(new Error('crypto exploded'))
    expect(await run(repo, send)).toMatchObject({ sent: 0, removed: 0, retried: 1 })
    expect(await repo.findDevice('d1')).toBeDefined()
    expect((await repo.findDevice('d1'))?.lastSentDate).toBeNull()
  })

  it('refuses to run at all when the server push keys are broken, and touches nothing', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1')
    const fetchSpy = vi.fn()
    await expect(runCron(repo, { subject: 'mailto:a@b.c', publicKey: 'x', privateKey: 'y' }, fetchSpy as unknown as typeof fetch, NOW)).rejects.toThrow()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(await repo.findDevice('d1')).toBeDefined()
    expect((await repo.findDevice('d1'))?.lastSentDate).toBeNull()
  })
})

describe('runCleanup', () => {
  it(`forgets phones that have not synced for ${DEVICE_RETENTION_DAYS} days (their data is not kept forever) and keeps the others`, async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'abandoned', { updatedAt: NOW - (DEVICE_RETENTION_DAYS + 1) * DAY_MS })
    await addDevice(repo, 'active', { updatedAt: NOW - (DEVICE_RETENTION_DAYS - 1) * DAY_MS })
    expect(await runCleanup(repo, NOW)).toBe(1)
    expect(await repo.findDevice('abandoned')).toBeUndefined()
    expect(await repo.findDevice('active')).toBeDefined()
  })
})

describe('isCleanupTime', () => {
  it('is true only in the first minute of 03:00 UTC, so the daily cleanup runs once', () => {
    expect(isCleanupTime(Date.parse('2026-11-22T03:00:10Z'))).toBe(true)
    expect(isCleanupTime(Date.parse('2026-11-22T03:01:00Z'))).toBe(false)
    expect(isCleanupTime(Date.parse('2026-11-22T04:00:00Z'))).toBe(false)
  })
})

describe('runAnnouncements', () => {
  it('sends the newest announcement once to every phone that opted in, and to nobody else', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'yes1', { announcements: true })
    await addDevice(repo, 'yes2', { announcements: true })
    await addDevice(repo, 'no', { announcements: false })
    await repo.addAnnouncement('גרסה חדשה', 'סגור ופתח', NOW)
    const { send, calls } = fakeSend()
    expect(await runAnnouncements(repo, VAPID, fetch, NOW, { send })).toMatchObject({ sent: 2 })
    expect(JSON.parse(new TextDecoder().decode(calls[0].payload))).toEqual({ v: 1, kind: 'announcement', title: 'גרסה חדשה', body: 'סגור ופתח' })
    expect(await runAnnouncements(repo, VAPID, fetch, NOW + 60_000, { send })).toMatchObject({ sent: 0 })
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('does nothing when there is no announcement', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'd1', { announcements: true })
    const { send } = fakeSend()
    expect(await runAnnouncements(repo, VAPID, fetch, NOW, { send })).toMatchObject({ sent: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it('handles only a few phones per run', async () => {
    const repo = memoryRepository()
    for (let index = 0; index < 5; index += 1) await addDevice(repo, `d${index}`, { announcements: true })
    await repo.addAnnouncement('כ', 'ג', NOW)
    const { send } = fakeSend()
    await runAnnouncements(repo, VAPID, fetch, NOW, { send, batch: 2 })
    expect(send).toHaveBeenCalledTimes(2)
    await runAnnouncements(repo, VAPID, fetch, NOW + 1, { send, batch: 2 })
    await runAnnouncements(repo, VAPID, fetch, NOW + 2, { send, batch: 2 })
    expect(send).toHaveBeenCalledTimes(5)
  })

  it('forgets a phone that is gone, and gives the announcement back after a temporary failure', async () => {
    const repo = memoryRepository()
    await addDevice(repo, 'gone', { announcements: true })
    await repo.addAnnouncement('כ', 'ג', NOW)
    expect(await runAnnouncements(repo, VAPID, fetch, NOW, { send: fakeSend('gone').send })).toMatchObject({ removed: 1 })
    expect(await repo.findDevice('gone')).toBeUndefined()

    const repo2 = memoryRepository()
    await addDevice(repo2, 'late', { announcements: true })
    await repo2.addAnnouncement('כ', 'ג', NOW)
    expect(await runAnnouncements(repo2, VAPID, fetch, NOW, { send: fakeSend('retry').send })).toMatchObject({ retried: 1 })
    expect(await runAnnouncements(repo2, VAPID, fetch, NOW + 1, { send: fakeSend('ok').send })).toMatchObject({ sent: 1 })
  })
})

