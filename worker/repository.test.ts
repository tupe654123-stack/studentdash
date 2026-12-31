// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { CALENDARS_TABLE, d1Repository, memoryRepository, type Repository } from './repository'
import { deviceRow, sqliteD1 } from './testSupport'
import type { ReminderRow } from './types'

const reminder = (id: string, dueUtc = 1_800_000_000_000): ReminderRow => ({ id, dueUtc, cipher: `cipher-${id}`, iv: `iv-${id}` })

it('the table the worker creates by itself is the one in schema.sql', () => {
  expect(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')).toContain(CALENDARS_TABLE)
})

// The same expectations run against the in-memory repository (used by other tests) and the real SQL one on SQLite.
describe.each<[string, () => Repository]>([
  ['memoryRepository', () => memoryRepository()],
  ['d1Repository (real SQL on SQLite)', () => d1Repository(sqliteD1())],
])('%s', (_name, create) => {
  it('stores and finds a device, and says nothing exists for an unknown id', async () => {
    const repo = create()
    expect(await repo.findDevice('missing')).toBeUndefined()
    await repo.upsertDevice(deviceRow({ id: 'd1', hour: 7, timeZone: 'America/New_York' }))
    expect(await repo.findDevice('d1')).toEqual(deviceRow({ id: 'd1', hour: 7, timeZone: 'America/New_York' }))
    expect(await repo.countDevices()).toBe(1)
  })

  it('an update changes the subscription and settings but keeps the secret and the last-sent date', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1', secretHash: 'first', lastSentDate: null }))
    expect(await repo.claimSend('d1', '2026-11-22')).toBe(true)
    await repo.upsertDevice(deviceRow({ id: 'd1', secretHash: 'second', hour: 9, endpoint: 'https://web.push.apple.com/send/new', syncCount: 5 }))
    const device = await repo.findDevice('d1')
    expect(device).toMatchObject({ hour: 9, endpoint: 'https://web.push.apple.com/send/new', syncCount: 5 })
    expect(device?.secretHash).toBe('first')
    expect(device?.lastSentDate).toBe('2026-11-22')
  })

  it('replaces a device’s reminders as a whole, also when there are more than one chunk of them', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1' }))
    await repo.replaceReminders('d1', [reminder('old')])
    const many = Array.from({ length: 120 }, (_, index) => reminder(`r${index}`, 1_800_000_000_000 + index))
    await repo.replaceReminders('d1', many)
    const stored = (await repo.remindersForDevices(['d1'])).get('d1') ?? []
    expect(stored).toHaveLength(120)
    expect(stored.map((item) => item.id)).not.toContain('old')
    expect(stored.find((item) => item.id === 'r7')).toEqual(reminder('r7', 1_800_000_000_007))
  })

  it('replacing with an empty list removes everything', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1' }))
    await repo.replaceReminders('d1', [reminder('a')])
    await repo.replaceReminders('d1', [])
    expect((await repo.remindersForDevices(['d1'])).get('d1') ?? []).toEqual([])
  })

  it('groups reminders per device and gives an empty list for a device without any', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1' }))
    await repo.upsertDevice(deviceRow({ id: 'd2' }))
    await repo.replaceReminders('d1', [reminder('a'), reminder('b')])
    const grouped = await repo.remindersForDevices(['d1', 'd2'])
    expect(grouped.get('d1')?.map((item) => item.id).sort()).toEqual(['a', 'b'])
    expect(grouped.get('d2') ?? []).toEqual([])
  })

  it('hands out the calendar that waited longest, to one caller only', async () => {
    const repo = create()
    await repo.saveCalendar({ deviceId: 'd1', cipher: 'c1', iv: 'i1', checkedAt: 200 })
    await repo.saveCalendar({ deviceId: 'd2', cipher: 'c2', iv: 'i2', checkedAt: 100 })
    expect(await repo.countCalendars()).toBe(2)
    expect(await repo.nextCalendar(99)).toBeUndefined()
    const row = (await repo.nextCalendar(500))!
    expect(row.deviceId).toBe('d2')
    expect(await repo.claimCalendar(row, 1000)).toBe(true)
    expect(await repo.claimCalendar(row, 1000)).toBe(false)
    expect((await repo.nextCalendar(500))?.deviceId).toBe('d1')
    await repo.updateCalendar(row, 'new', 'i3')
    expect(await repo.findCalendar('d2')).toEqual({ deviceId: 'd2', cipher: 'new', iv: 'i3', checkedAt: 1000 })
    await repo.updateCalendar(row, 'late', 'i4') // the content was replaced since `row` was read
    expect((await repo.findCalendar('d2'))?.cipher).toBe('new')
    await repo.deleteCalendar('d2')
    expect(await repo.findCalendar('d2')).toBeUndefined()
  })

  it('deleting a device, or cleaning up old ones, deletes the calendar too', async () => {
    const repo = create()
    for (const id of ['d1', 'd2', 'd3']) {
      await repo.upsertDevice(deviceRow({ id, updatedAt: id === 'd2' ? 1 : 100 }))
      await repo.saveCalendar({ deviceId: id, cipher: 'c', iv: 'i', checkedAt: 0 })
    }
    await repo.deleteDevice('d1')
    expect(await repo.deleteStaleDevices(50)).toBe(1)
    expect(await repo.findCalendar('d1')).toBeUndefined()
    expect(await repo.findCalendar('d2')).toBeUndefined()
    expect(await repo.findCalendar('d3')).toBeDefined()
  })

  it('deleting a device deletes its reminders and leaves other devices alone', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1' }))
    await repo.upsertDevice(deviceRow({ id: 'd2' }))
    await repo.replaceReminders('d1', [reminder('a')])
    await repo.replaceReminders('d2', [reminder('b')])
    await repo.deleteDevice('d1')
    expect(await repo.findDevice('d1')).toBeUndefined()
    const grouped = await repo.remindersForDevices(['d1', 'd2'])
    expect(grouped.get('d1') ?? []).toEqual([])
    expect(grouped.get('d2')?.map((item) => item.id)).toEqual(['b'])
    expect((await repo.listDevices()).map((device) => device.id)).toEqual(['d2'])
  })

  it('claimSend lets only one caller send per local date, and releaseSend gives the day back', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1', lastSentDate: '2026-11-21' }))
    expect(await repo.claimSend('d1', '2026-11-22')).toBe(true)
    expect(await repo.claimSend('d1', '2026-11-22')).toBe(false)
    await repo.releaseSend('d1', '2026-11-21')
    expect((await repo.findDevice('d1'))?.lastSentDate).toBe('2026-11-21')
    expect(await repo.claimSend('d1', '2026-11-22')).toBe(true)
    expect(await repo.claimSend('d1', '2026-11-23')).toBe(true)
  })

  it('claimSend on an unknown device is false', async () => {
    expect(await create().claimSend('missing', '2026-11-22')).toBe(false)
  })

  it('deleteStaleDevices removes devices not synced since the cutoff, with their reminders, and counts them', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'old', updatedAt: 1000 }))
    await repo.upsertDevice(deviceRow({ id: 'edge', updatedAt: 5000 }))
    await repo.upsertDevice(deviceRow({ id: 'new', updatedAt: 9000 }))
    await repo.replaceReminders('old', [reminder('a')])
    await repo.replaceReminders('new', [reminder('b')])
    expect(await repo.deleteStaleDevices(5000)).toBe(1)
    expect((await repo.listDevices()).map((device) => device.id).sort()).toEqual(['edge', 'new'])
    const grouped = await repo.remindersForDevices(['old', 'new'])
    expect(grouped.get('old') ?? []).toEqual([])
    expect(grouped.get('new')?.map((item) => item.id)).toEqual(['b'])
  })

  it('deleteStaleDevices on an empty database deletes nothing', async () => {
    expect(await create().deleteStaleDevices(5000)).toBe(0)
  })

  it('hitRateLimit allows up to the limit inside a window and then says no', async () => {
    const repo = create()
    const hour = 3_600_000
    for (let index = 0; index < 3; index += 1) expect(await repo.hitRateLimit('k', 1000 + index, hour, 3)).toBe(true)
    expect(await repo.hitRateLimit('k', 2000, hour, 3)).toBe(false)
    expect(await repo.hitRateLimit('k', 2001, hour, 3)).toBe(false)
  })

  it('hitRateLimit starts a new window after the old one ended, and keeps keys apart', async () => {
    const repo = create()
    const hour = 3_600_000
    expect(await repo.hitRateLimit('a', 0, hour, 1)).toBe(true)
    expect(await repo.hitRateLimit('a', 10, hour, 1)).toBe(false)
    expect(await repo.hitRateLimit('b', 10, hour, 1)).toBe(true)
    expect(await repo.hitRateLimit('a', hour + 1, hour, 1)).toBe(true)
  })

  it('deleteStaleRateLimits removes counters whose window started before the cutoff', async () => {
    const repo = create()
    await repo.hitRateLimit('old', 1000, 3_600_000, 5)
    await repo.hitRateLimit('new', 9000, 3_600_000, 5)
    expect(await repo.deleteStaleRateLimits(5000)).toBe(1)
    // 'new' still counts: three more hits with limit 5 starting from its existing count of 1
    expect(await repo.hitRateLimit('new', 9100, 3_600_000, 2)).toBe(true)
    expect(await repo.hitRateLimit('new', 9200, 3_600_000, 2)).toBe(false)
  })

  it('stores whether a device wants announcements, and an update changes that but not which announcement it already got', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1', announcements: false }))
    expect((await repo.findDevice('d1'))?.announcements).toBe(false)
    const first = await repo.addAnnouncement('כותרת', 'גוף', 1000)
    await repo.upsertDevice(deviceRow({ id: 'd1', announcements: true }))
    expect(await repo.claimAnnouncement('d1', first.id)).toBe(true)
    await repo.upsertDevice(deviceRow({ id: 'd1', announcements: false }))
    const device = await repo.findDevice('d1')
    expect(device?.announcements).toBe(false)
    expect(device?.lastAnnouncementId).toBe(first.id)
  })

  it('keeps announcements, newest first, and knows the latest', async () => {
    const repo = create()
    expect(await repo.latestAnnouncement()).toBeUndefined()
    const a = await repo.addAnnouncement('א', 'גוף א', 1000)
    const b = await repo.addAnnouncement('ב', 'גוף ב', 2000)
    expect(b.id).toBeGreaterThan(a.id)
    expect(await repo.latestAnnouncement()).toEqual(b)
    expect((await repo.listAnnouncements(10)).map((item) => item.title)).toEqual(['ב', 'א'])
    expect(await repo.listAnnouncements(1)).toHaveLength(1)
  })

  it('finds only the devices that opted in and have not had this announcement; a claim works once and can be given back', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'yes1', announcements: true }))
    await repo.upsertDevice(deviceRow({ id: 'yes2', announcements: true }))
    await repo.upsertDevice(deviceRow({ id: 'no', announcements: false }))
    const announcement = await repo.addAnnouncement('כ', 'ג', 1000)
    expect((await repo.devicesAwaitingAnnouncement(announcement.id, 10)).map((device) => device.id).sort()).toEqual(['yes1', 'yes2'])
    expect(await repo.devicesAwaitingAnnouncement(announcement.id, 1)).toHaveLength(1)
    expect(await repo.claimAnnouncement('yes1', announcement.id)).toBe(true)
    expect(await repo.claimAnnouncement('yes1', announcement.id)).toBe(false)
    expect((await repo.devicesAwaitingAnnouncement(announcement.id, 10)).map((device) => device.id)).toEqual(['yes2'])
    await repo.releaseAnnouncement('yes1', 0)
    expect((await repo.devicesAwaitingAnnouncement(announcement.id, 10)).map((device) => device.id).sort()).toEqual(['yes1', 'yes2'])
  })

  it('stores feedback, newest first, and deletes it by id', async () => {
    const repo = create()
    await repo.addFeedback('הודעה ראשונה', 'דנה', 1000)
    await repo.addFeedback('הודעה שנייה', '', 2000)
    const list = await repo.listFeedback(10)
    expect(list.map((item) => item.message)).toEqual(['הודעה שנייה', 'הודעה ראשונה'])
    expect(list[1]).toMatchObject({ sender: 'דנה', createdAt: 1000 })
    expect(await repo.countFeedback()).toBe(2)
    expect(await repo.deleteFeedback(list[0].id)).toBe(true)
    expect(await repo.deleteFeedback(list[0].id)).toBe(false)
    expect(await repo.countFeedback()).toBe(1)
  })

  it('counts devices, opt-ins and reminders, and the reminders of each device', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'd1', announcements: true }))
    await repo.upsertDevice(deviceRow({ id: 'd2' }))
    await repo.replaceReminders('d1', [reminder('a'), reminder('b')])
    expect(await repo.stats()).toEqual({ devices: 2, announcementOptIns: 1, reminders: 2 })
    const counts = await repo.reminderCounts()
    expect(counts.get('d1')).toBe(2)
    expect(counts.get('d2') ?? 0).toBe(0)
  })

  it('finds a device by the start of its id', async () => {
    const repo = create()
    await repo.upsertDevice(deviceRow({ id: 'abcdef1234567890abcdef1234567890' }))
    await repo.upsertDevice(deviceRow({ id: 'abcdff0000000000000000000000000f' }))
    expect(await repo.findDevicesByPrefix('abcdef12')).toHaveLength(1)
    expect(await repo.findDevicesByPrefix('abcd')).toHaveLength(2)
    expect(await repo.findDevicesByPrefix('zzzz')).toHaveLength(0)
  })

  it('remembers small facts such as when the cron job last ran', async () => {
    const repo = create()
    expect(await repo.getMeta('cron')).toBeUndefined()
    await repo.setMeta('cron', '1000')
    await repo.setMeta('cron', '2000')
    expect(await repo.getMeta('cron')).toBe('2000')
  })
})

