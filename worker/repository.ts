// All reading and writing of the reminders database goes through this interface, so the API and the cron job can be
// tested against an in-memory version while production uses Cloudflare D1 (SQLite).
import type { AnnouncementRow, CalendarRow, D1Database, DeviceRow, FeedbackRow, ReminderRow } from './types'

export interface Repository {
  findDevice(id: string): Promise<DeviceRow | undefined>
  countDevices(): Promise<number>
  /** Creates the device, or updates its subscription and settings. The secret hash and the last-sent date are never overwritten. */
  upsertDevice(device: DeviceRow): Promise<void>
  /** Replaces ALL reminders of the device with this list (an empty list clears them). */
  replaceReminders(deviceId: string, reminders: ReminderRow[]): Promise<void>
  /** Removes the device and its reminders. */
  deleteDevice(id: string): Promise<void>
  listDevices(): Promise<DeviceRow[]>
  /** The reminders of several devices in one query; a device without reminders may be missing from the result. */
  remindersForDevices(ids: string[]): Promise<Map<string, ReminderRow[]>>
  /** Atomically marks `localDate` as sent. True for the one caller that got it; false if it was already taken or the device is gone. */
  claimSend(id: string, localDate: string): Promise<boolean>
  /** Gives a claimed day back (the push could not be delivered), restoring the previous last-sent date. */
  releaseSend(id: string, previousDate: string | null): Promise<void>
  /** Removes every device that has not synced since `cutoffMs` (epoch ms), with its reminders. Returns how many devices were removed. */
  deleteStaleDevices(cutoffMs: number): Promise<number>
  /**
   * Counts one hit for `key` in a window of `windowMs` that starts at the first hit. True while the count is within `limit`.
   * One atomic step, so concurrent requests cannot slip past the limit.
   */
  hitRateLimit(key: string, now: number, windowMs: number, limit: number): Promise<boolean>
  /** Removes counters whose window started before `cutoffMs`. Returns how many were removed. */
  deleteStaleRateLimits(cutoffMs: number): Promise<number>
  addAnnouncement(title: string, body: string, now: number): Promise<AnnouncementRow>
  latestAnnouncement(): Promise<AnnouncementRow | undefined>
  listAnnouncements(limit: number): Promise<AnnouncementRow[]>
  /** Devices that opted in and have not yet received announcement `announcementId` (or a newer one). */
  devicesAwaitingAnnouncement(announcementId: number, limit: number): Promise<DeviceRow[]>
  /** Atomically marks the announcement as received. True for the one caller that got it. */
  claimAnnouncement(deviceId: string, announcementId: number): Promise<boolean>
  releaseAnnouncement(deviceId: string, previousId: number): Promise<void>
  addFeedback(message: string, sender: string, now: number): Promise<void>
  listFeedback(limit: number): Promise<FeedbackRow[]>
  deleteFeedback(id: number): Promise<boolean>
  countFeedback(): Promise<number>
  stats(): Promise<{ devices: number; announcementOptIns: number; reminders: number }>
  /** How many reminders each device has. */
  reminderCounts(): Promise<Map<string, number>>
  findDevicesByPrefix(prefix: string): Promise<DeviceRow[]>
  findCalendar(deviceId: string): Promise<CalendarRow | undefined>
  countCalendars(): Promise<number>
  /** Creates or replaces the device's calendar. */
  saveCalendar(row: CalendarRow): Promise<void>
  deleteCalendar(deviceId: string): Promise<void>
  /** The calendar that waited longest, if its last check was at or before `checkedBefore`. */
  nextCalendar(checkedBefore: number): Promise<CalendarRow | undefined>
  /** Atomically marks the calendar as checked at `now`. True for the one caller that got it. */
  claimCalendar(row: CalendarRow, now: number): Promise<boolean>
  /** Stores new content, unless the phone replaced or removed its calendar since `row` was read. */
  updateCalendar(row: CalendarRow, cipher: string, iv: string): Promise<void>
  getMeta(key: string): Promise<string | undefined>
  setMeta(key: string, value: string): Promise<void>
}

/** A repository that keeps everything in memory. Used by tests. */
export function memoryRepository(): Repository {
  const devices = new Map<string, DeviceRow>()
  const reminders = new Map<string, ReminderRow[]>()
  const counters = new Map<string, { windowStart: number; count: number }>()
  const announcements: AnnouncementRow[] = []
  const feedback: FeedbackRow[] = []
  const meta = new Map<string, string>()
  const calendars = new Map<string, CalendarRow>()
  return {
    async findDevice(id) {
      const device = devices.get(id)
      return device ? { ...device } : undefined
    },
    async countDevices() {
      return devices.size
    },
    async upsertDevice(device) {
      const existing = devices.get(device.id)
      devices.set(device.id, existing
          ? { ...device, secretHash: existing.secretHash, lastSentDate: existing.lastSentDate, lastAnnouncementId: existing.lastAnnouncementId }
          : { ...device })
    },
    async replaceReminders(deviceId, rows) {
      reminders.set(deviceId, rows.map((row) => ({ ...row })))
    },
    async deleteDevice(id) {
      devices.delete(id)
      reminders.delete(id)
      calendars.delete(id)
    },
    async listDevices() {
      return [...devices.values()].map((device) => ({ ...device }))
    },
    async remindersForDevices(ids) {
      return new Map(ids.map((id) => [id, (reminders.get(id) ?? []).map((row) => ({ ...row }))]))
    },
    async claimSend(id, localDate) {
      const device = devices.get(id)
      if (!device || device.lastSentDate === localDate) return false
      devices.set(id, { ...device, lastSentDate: localDate })
      return true
    },
    async releaseSend(id, previousDate) {
      const device = devices.get(id)
      if (device) devices.set(id, { ...device, lastSentDate: previousDate })
    },
    async deleteStaleDevices(cutoffMs) {
      const stale = [...devices.values()].filter((device) => device.updatedAt < cutoffMs)
      for (const device of stale) {
        devices.delete(device.id)
        reminders.delete(device.id)
        calendars.delete(device.id)
      }
      return stale.length
    },
    async hitRateLimit(key, now, windowMs, limit) {
      const current = counters.get(key)
      const next = !current || current.windowStart + windowMs <= now ? { windowStart: now, count: 1 } : { windowStart: current.windowStart, count: current.count + 1 }
      counters.set(key, next)
      return next.count <= limit
    },
    async deleteStaleRateLimits(cutoffMs) {
      const stale = [...counters].filter(([, counter]) => counter.windowStart < cutoffMs)
      for (const [key] of stale) counters.delete(key)
      return stale.length
    },
    async addAnnouncement(title, body, now) {
      const row = { id: announcements.length + 1, title, body, createdAt: now }
      announcements.push(row)
      return { ...row }
    },
    async latestAnnouncement() {
      const row = announcements.at(-1)
      return row ? { ...row } : undefined
    },
    async listAnnouncements(limit) {
      return [...announcements].reverse().slice(0, limit).map((row) => ({ ...row }))
    },
    async devicesAwaitingAnnouncement(announcementId, limit) {
      return [...devices.values()]
        .filter((device) => device.announcements && device.lastAnnouncementId < announcementId)
        .slice(0, limit)
        .map((device) => ({ ...device }))
    },
    async claimAnnouncement(deviceId, announcementId) {
      const device = devices.get(deviceId)
      if (!device || device.lastAnnouncementId >= announcementId) return false
      devices.set(deviceId, { ...device, lastAnnouncementId: announcementId })
      return true
    },
    async releaseAnnouncement(deviceId, previousId) {
      const device = devices.get(deviceId)
      if (device) devices.set(deviceId, { ...device, lastAnnouncementId: previousId })
    },
    async addFeedback(message, sender, now) {
      feedback.push({ id: (feedback.at(-1)?.id ?? 0) + 1, message, sender, createdAt: now })
    },
    async listFeedback(limit) {
      return [...feedback].reverse().slice(0, limit).map((row) => ({ ...row }))
    },
    async deleteFeedback(id) {
      const index = feedback.findIndex((row) => row.id === id)
      if (index === -1) return false
      feedback.splice(index, 1)
      return true
    },
    async countFeedback() {
      return feedback.length
    },
    async stats() {
      let reminderTotal = 0
      for (const rows of reminders.values()) reminderTotal += rows.length
      return { devices: devices.size, announcementOptIns: [...devices.values()].filter((device) => device.announcements).length, reminders: reminderTotal }
    },
    async reminderCounts() {
      return new Map([...reminders].map(([id, rows]) => [id, rows.length]))
    },
    async findDevicesByPrefix(prefix) {
      return [...devices.values()].filter((device) => device.id.startsWith(prefix)).slice(0, 5).map((device) => ({ ...device }))
    },
    async findCalendar(deviceId) {
      const row = calendars.get(deviceId)
      return row ? { ...row } : undefined
    },
    async countCalendars() {
      return calendars.size
    },
    async saveCalendar(row) {
      calendars.set(row.deviceId, { ...row })
    },
    async deleteCalendar(deviceId) {
      calendars.delete(deviceId)
    },
    async nextCalendar(checkedBefore) {
      const [row] = [...calendars.values()].filter((item) => item.checkedAt <= checkedBefore).sort((a, b) => a.checkedAt - b.checkedAt)
      return row ? { ...row } : undefined
    },
    async claimCalendar(row, now) {
      const current = calendars.get(row.deviceId)
      if (!current || current.checkedAt !== row.checkedAt) return false
      calendars.set(row.deviceId, { ...current, checkedAt: now })
      return true
    },
    async updateCalendar(row, cipher, iv) {
      const current = calendars.get(row.deviceId)
      if (current && current.iv === row.iv) calendars.set(row.deviceId, { ...current, cipher, iv })
    },
    async getMeta(key) {
      return meta.get(key)
    },
    async setMeta(key, value) {
      meta.set(key, value)
    },
  }
}

interface DeviceRecord {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  time_zone: string
  hour: number
  secret_hash: string
  last_sent_date: string | null
  announcements: number
  last_announcement_id: number
  sync_window_start: number
  sync_count: number
  updated_at: number
}

interface ReminderRecord {
  device_id: string
  id: string
  due_utc: number
  cipher: string
  iv: string
}

/** The same as in schema.sql (a test compares them). */
export const CALENDARS_TABLE = `CREATE TABLE IF NOT EXISTS calendars (
  device_id TEXT PRIMARY KEY,
  cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  checked_at INTEGER NOT NULL
)`

const withCalendarTable = new WeakSet<D1Database>()

/** Adds the calendars table to a database made before it existed, so releasing needs no manual step. Runs once per worker start. */
export async function ensureCalendarTable(db: D1Database): Promise<void> {
  if (withCalendarTable.has(db)) return
  await db.prepare(CALENDARS_TABLE).run()
  withCalendarTable.add(db)
}

interface CalendarRecord {
  device_id: string
  cipher: string
  iv: string
  checked_at: number
}

const toCalendar = (record: CalendarRecord): CalendarRow => ({ deviceId: record.device_id, cipher: record.cipher, iv: record.iv, checkedAt: record.checked_at })

interface AnnouncementRecord {
  id: number
  title: string
  body: string
  created_at: number
}

interface FeedbackRecord {
  id: number
  message: string
  sender: string
  created_at: number
}

function toAnnouncement(record: AnnouncementRecord): AnnouncementRow {
  return { id: record.id, title: record.title, body: record.body, createdAt: record.created_at }
}

function toDevice(record: DeviceRecord): DeviceRow {
  return {
    id: record.id,
    endpoint: record.endpoint,
    p256dh: record.p256dh,
    auth: record.auth,
    timeZone: record.time_zone,
    hour: record.hour,
    secretHash: record.secret_hash,
    lastSentDate: record.last_sent_date,
    announcements: record.announcements === 1,
    lastAnnouncementId: record.last_announcement_id,
    syncWindowStart: record.sync_window_start,
    syncCount: record.sync_count,
    updatedAt: record.updated_at,
  }
}

/** Reminders are inserted this many per statement (D1 limits the size of one statement and the queries per request). */
const INSERT_CHUNK = 50

/** The real repository, on a Cloudflare D1 database that has worker/schema.sql applied. */
export function d1Repository(db: D1Database): Repository {
  return {
    async findDevice(id) {
      const record = await db.prepare('SELECT * FROM devices WHERE id = ?').bind(id).first<DeviceRecord>()
      return record ? toDevice(record) : undefined
    },
    async countDevices() {
      const row = await db.prepare('SELECT COUNT(*) AS total FROM devices').first<{ total: number }>()
      return row?.total ?? 0
    },
    async upsertDevice(device) {
      await db
        .prepare(
          `INSERT INTO devices (id, endpoint, p256dh, auth, time_zone, hour, secret_hash, last_sent_date, announcements, last_announcement_id, sync_window_start, sync_count, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth,
             time_zone = excluded.time_zone, hour = excluded.hour, announcements = excluded.announcements, sync_window_start = excluded.sync_window_start,
             sync_count = excluded.sync_count, updated_at = excluded.updated_at`,
        )
        .bind(
          device.id,
          device.endpoint,
          device.p256dh,
          device.auth,
          device.timeZone,
          device.hour,
          device.secretHash,
          device.lastSentDate,
          device.announcements ? 1 : 0,
          device.lastAnnouncementId,
          device.syncWindowStart,
          device.syncCount,
          device.updatedAt,
        )
        .run()
    },
    async replaceReminders(deviceId, rows) {
      const statements = [db.prepare('DELETE FROM reminders WHERE device_id = ?').bind(deviceId)]
      for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
        statements.push(
          db
            .prepare(
              `INSERT INTO reminders (device_id, id, due_utc, cipher, iv)
               SELECT ?1, json_extract(value, '$.id'), json_extract(value, '$.dueUtc'), json_extract(value, '$.cipher'), json_extract(value, '$.iv')
               FROM json_each(?2)`,
            )
            .bind(deviceId, JSON.stringify(rows.slice(start, start + INSERT_CHUNK))),
        )
      }
      await db.batch(statements)
    },
    async deleteDevice(id) {
      await db.batch([
        db.prepare('DELETE FROM reminders WHERE device_id = ?').bind(id),
        db.prepare('DELETE FROM calendars WHERE device_id = ?').bind(id),
        db.prepare('DELETE FROM devices WHERE id = ?').bind(id),
      ])
    },
    async listDevices() {
      const { results } = await db.prepare('SELECT * FROM devices').all<DeviceRecord>()
      return results.map(toDevice)
    },
    async remindersForDevices(ids) {
      const grouped = new Map<string, ReminderRow[]>(ids.map((id) => [id, []]))
      if (ids.length === 0) return grouped
      const placeholders = ids.map(() => '?').join(', ')
      const { results } = await db
        .prepare(`SELECT device_id, id, due_utc, cipher, iv FROM reminders WHERE device_id IN (${placeholders})`)
        .bind(...ids)
        .all<ReminderRecord>()
      for (const record of results) {
        grouped.get(record.device_id)?.push({ id: record.id, dueUtc: record.due_utc, cipher: record.cipher, iv: record.iv })
      }
      return grouped
    },
    async claimSend(id, localDate) {
      const result = await db
        .prepare('UPDATE devices SET last_sent_date = ? WHERE id = ? AND (last_sent_date IS NULL OR last_sent_date != ?)')
        .bind(localDate, id, localDate)
        .run()
      return result.meta.changes > 0
    },
    async releaseSend(id, previousDate) {
      await db.prepare('UPDATE devices SET last_sent_date = ? WHERE id = ?').bind(previousDate, id).run()
    },
    async deleteStaleDevices(cutoffMs) {
      const results = await db.batch([
        db.prepare('DELETE FROM reminders WHERE device_id IN (SELECT id FROM devices WHERE updated_at < ?)').bind(cutoffMs),
        db.prepare('DELETE FROM calendars WHERE device_id IN (SELECT id FROM devices WHERE updated_at < ?)').bind(cutoffMs),
        db.prepare('DELETE FROM devices WHERE updated_at < ?').bind(cutoffMs),
      ])
      return results[2].meta.changes
    },
    async hitRateLimit(key, now, windowMs, limit) {
      const row = await db
        .prepare(
          `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
           ON CONFLICT(key) DO UPDATE SET
             count = CASE WHEN window_start + ?3 <= ?2 THEN 1 ELSE count + 1 END,
             window_start = CASE WHEN window_start + ?3 <= ?2 THEN ?2 ELSE window_start END
           RETURNING count`,
        )
        .bind(key, now, windowMs)
        .first<{ count: number }>()
      return (row?.count ?? 1) <= limit
    },
    async deleteStaleRateLimits(cutoffMs) {
      const result = await db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(cutoffMs).run()
      return result.meta.changes
    },
    async addAnnouncement(title, body, now) {
      const row = await db.prepare('INSERT INTO announcements (title, body, created_at) VALUES (?, ?, ?) RETURNING id').bind(title, body, now).first<{ id: number }>()
      return { id: row?.id ?? 0, title, body, createdAt: now }
    },
    async latestAnnouncement() {
      const row = await db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 1').first<AnnouncementRecord>()
      return row ? toAnnouncement(row) : undefined
    },
    async listAnnouncements(limit) {
      const { results } = await db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT ?').bind(limit).all<AnnouncementRecord>()
      return results.map(toAnnouncement)
    },
    async devicesAwaitingAnnouncement(announcementId, limit) {
      const { results } = await db
        .prepare('SELECT * FROM devices WHERE announcements = 1 AND last_announcement_id < ? ORDER BY id LIMIT ?')
        .bind(announcementId, limit)
        .all<DeviceRecord>()
      return results.map(toDevice)
    },
    async claimAnnouncement(deviceId, announcementId) {
      const result = await db
        .prepare('UPDATE devices SET last_announcement_id = ? WHERE id = ? AND last_announcement_id < ?')
        .bind(announcementId, deviceId, announcementId)
        .run()
      return result.meta.changes > 0
    },
    async releaseAnnouncement(deviceId, previousId) {
      await db.prepare('UPDATE devices SET last_announcement_id = ? WHERE id = ?').bind(previousId, deviceId).run()
    },
    async addFeedback(message, sender, now) {
      await db.prepare('INSERT INTO feedback (message, sender, created_at) VALUES (?, ?, ?)').bind(message, sender, now).run()
    },
    async listFeedback(limit) {
      const { results } = await db.prepare('SELECT * FROM feedback ORDER BY id DESC LIMIT ?').bind(limit).all<FeedbackRecord>()
      return results.map((row) => ({ id: row.id, message: row.message, sender: row.sender, createdAt: row.created_at }))
    },
    async deleteFeedback(id) {
      const result = await db.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run()
      return result.meta.changes > 0
    },
    async countFeedback() {
      const row = await db.prepare('SELECT COUNT(*) AS total FROM feedback').first<{ total: number }>()
      return row?.total ?? 0
    },
    async stats() {
      const row = await db
        .prepare(
          'SELECT (SELECT COUNT(*) FROM devices) AS devices, (SELECT COUNT(*) FROM devices WHERE announcements = 1) AS opt, (SELECT COUNT(*) FROM reminders) AS reminders',
        )
        .first<{ devices: number; opt: number; reminders: number }>()
      return { devices: row?.devices ?? 0, announcementOptIns: row?.opt ?? 0, reminders: row?.reminders ?? 0 }
    },
    async reminderCounts() {
      const { results } = await db.prepare('SELECT device_id, COUNT(*) AS total FROM reminders GROUP BY device_id').all<{ device_id: string; total: number }>()
      return new Map(results.map((row) => [row.device_id, row.total]))
    },
    async findDevicesByPrefix(prefix) {
      const { results } = await db.prepare('SELECT * FROM devices WHERE id LIKE ? LIMIT 5').bind(`${prefix}%`).all<DeviceRecord>()
      return results.map(toDevice)
    },
    async findCalendar(deviceId) {
      const record = await db.prepare('SELECT * FROM calendars WHERE device_id = ?').bind(deviceId).first<CalendarRecord>()
      return record ? toCalendar(record) : undefined
    },
    async countCalendars() {
      const row = await db.prepare('SELECT COUNT(*) AS total FROM calendars').first<{ total: number }>()
      return row?.total ?? 0
    },
    async saveCalendar(row) {
      await db
        .prepare(
          `INSERT INTO calendars (device_id, cipher, iv, checked_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(device_id) DO UPDATE SET cipher = excluded.cipher, iv = excluded.iv, checked_at = excluded.checked_at`,
        )
        .bind(row.deviceId, row.cipher, row.iv, row.checkedAt)
        .run()
    },
    async deleteCalendar(deviceId) {
      await db.prepare('DELETE FROM calendars WHERE device_id = ?').bind(deviceId).run()
    },
    async nextCalendar(checkedBefore) {
      const record = await db.prepare('SELECT * FROM calendars WHERE checked_at <= ? ORDER BY checked_at LIMIT 1').bind(checkedBefore).first<CalendarRecord>()
      return record ? toCalendar(record) : undefined
    },
    async claimCalendar(row, now) {
      const result = await db.prepare('UPDATE calendars SET checked_at = ? WHERE device_id = ? AND checked_at = ?').bind(now, row.deviceId, row.checkedAt).run()
      return result.meta.changes > 0
    },
    async updateCalendar(row, cipher, iv) {
      await db.prepare('UPDATE calendars SET cipher = ?, iv = ? WHERE device_id = ? AND iv = ?').bind(cipher, iv, row.deviceId, row.iv).run()
    },
    async getMeta(key) {
      const row = await db.prepare('SELECT value FROM meta WHERE key = ?').bind(key).first<{ value: string }>()
      return row?.value
    },
    async setMeta(key, value) {
      await db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run()
    },
  }
}
