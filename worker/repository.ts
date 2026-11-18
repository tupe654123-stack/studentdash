// All reading and writing of the reminders database goes through this interface, so the API and the cron job can be
// tested against an in-memory version while production uses Cloudflare D1 (SQLite).
import type { D1Database, DeviceRow, ReminderRow } from './types'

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
}

/** A repository that keeps everything in memory. Used by tests. */
export function memoryRepository(): Repository {
  const devices = new Map<string, DeviceRow>()
  const reminders = new Map<string, ReminderRow[]>()
  const counters = new Map<string, { windowStart: number; count: number }>()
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
      devices.set(device.id, existing ? { ...device, secretHash: existing.secretHash, lastSentDate: existing.lastSentDate } : { ...device })
    },
    async replaceReminders(deviceId, rows) {
      reminders.set(deviceId, rows.map((row) => ({ ...row })))
    },
    async deleteDevice(id) {
      devices.delete(id)
      reminders.delete(id)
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
          `INSERT INTO devices (id, endpoint, p256dh, auth, time_zone, hour, secret_hash, last_sent_date, sync_window_start, sync_count, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth,
             time_zone = excluded.time_zone, hour = excluded.hour, sync_window_start = excluded.sync_window_start,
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
      await db.batch([db.prepare('DELETE FROM reminders WHERE device_id = ?').bind(id), db.prepare('DELETE FROM devices WHERE id = ?').bind(id)])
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
        db.prepare('DELETE FROM devices WHERE updated_at < ?').bind(cutoffMs),
      ])
      return results[1].meta.changes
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
  }
}
