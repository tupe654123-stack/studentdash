// The job that runs every minute (see "triggers" in wrangler.jsonc). It finds phones whose chosen hour has come and that have not
// been notified today, and sends each ONE push message listing the assignments due within the next days (titles stay encrypted).
//   - A day is "claimed" before sending, so two jobs at the same moment, or a repeat in the next minute, cannot send twice.
//   - If the push service says the phone is gone, the phone is forgotten; if it only had a hiccup, the day is given back and
//     the next run tries again.
import { MAX_DIGEST_ITEMS, isReminderTime, localDateAndHour, pickDigest, type ReminderPayload } from '../src/domain/reminders'
import type { Repository } from './repository'
import type { DeviceRow } from './types'
import { InvalidSubscriptionError, MAX_PAYLOAD_BYTES, assertVapidKeys, sendPush, type PushResult, type VapidKeys } from './webpush'

/**
 * Phones handled per run. The free Cloudflare plan allows few CPU milliseconds and 50 outgoing requests per run, and every push
 * costs encryption work and requests. With a run every minute this is up to 300 notifications an hour.
 */
export const DEFAULT_BATCH = 5
/** Phones that get an announcement per run (smaller than DEFAULT_BATCH: it runs only when the daily job had nothing to do). */
const ANNOUNCEMENT_BATCH = 3

/** Reminders are looked up for this many phones at a time (D1 allows 100 values per query). */
const LOOKUP_CHUNK = 20
/** At most this many lookups per run, to stay far below the 50-requests-per-run limit. */
const MAX_LOOKUPS = 10

/** A phone that has not synced for this long is forgotten: reminders for an app nobody opens any more are not kept. */
export const DEVICE_RETENTION_DAYS = 60

const DAY_MS = 24 * 60 * 60 * 1000

/** Removes abandoned phones and their data. Returns how many phones were removed. */
export async function runCleanup(repo: Repository, now: number): Promise<number> {
  await repo.deleteStaleRateLimits(now - 2 * DAY_MS) // request counters are only needed for an hour; keep none for long
  return repo.deleteStaleDevices(now - DEVICE_RETENTION_DAYS * DAY_MS)
}

/** True only in the first minute of 03:00 UTC. The job runs every minute, so the daily cleanup happens once a day. */
export function isCleanupTime(now: number): boolean {
  const moment = new Date(now)
  return moment.getUTCHours() === 3 && moment.getUTCMinutes() === 0
}

type SendFn = typeof sendPush

export interface CronResult {
  sent: number
  removed: number
  retried: number
  skipped: number
}

const encoder = new TextEncoder()

/** The message bytes. If it would be too big for one push, the last reminders move into the "and N more" count. */
function buildPayload(items: ReminderPayload['items'], hidden: number): Uint8Array<ArrayBuffer> {
  const kept = [...items]
  let hiddenCount = hidden
  for (;;) {
    const bytes = encoder.encode(JSON.stringify({ v: 1, items: kept, hidden: hiddenCount } satisfies ReminderPayload))
    if (bytes.length <= MAX_PAYLOAD_BYTES || kept.length === 0) return bytes
    kept.pop()
    hiddenCount += 1
  }
}

function localDateOrUndefined(now: number, timeZone: string): { date: string; hour: number } | undefined {
  try {
    return localDateAndHour(now, timeZone)
  } catch {
    return undefined // a stored time zone the runtime does not know: skip this phone, keep the run going
  }
}

/**
 * Sends the newest announcement from the developer to the phones that opted in and have not had it yet, a few phones per run
 * (like the daily notifications, to stay inside the free plan's limits).
 */
export async function runAnnouncements(
  repo: Repository,
  vapid: VapidKeys,
  fetchImpl: typeof fetch,
  now: number,
  options: { batch?: number; send?: SendFn } = {},
): Promise<{ sent: number; removed: number; retried: number }> {
  const result = { sent: 0, removed: 0, retried: 0 }
  const announcement = await repo.latestAnnouncement()
  if (!announcement) return result
  const send = options.send ?? sendPush
  if (!options.send) await assertVapidKeys(vapid)
  const authorizations = new Map<string, string>()
  const payload = encoder.encode(JSON.stringify({ v: 1, kind: 'announcement', title: announcement.title, body: announcement.body }))
  for (const device of await repo.devicesAwaitingAnnouncement(announcement.id, options.batch ?? ANNOUNCEMENT_BATCH)) {
    if (!(await repo.claimAnnouncement(device.id, announcement.id))) continue
    let outcome: PushResult
    try {
      outcome = await send(device, payload, vapid, fetchImpl, Math.floor(now / 1000), authorizations)
    } catch (error) {
      outcome = error instanceof InvalidSubscriptionError ? 'gone' : 'retry'
    }
    if (outcome === 'ok') {
      result.sent += 1
    } else if (outcome === 'gone') {
      await repo.deleteDevice(device.id)
      result.removed += 1
    } else {
      await repo.releaseAnnouncement(device.id, device.lastAnnouncementId)
      result.retried += 1
    }
  }
  return result
}

/** Sends the day's notification to every phone that is due, up to `options.batch` phones. `now` is epoch milliseconds. */
export async function runCron(
  repo: Repository,
  vapid: VapidKeys,
  fetchImpl: typeof fetch,
  now: number,
  options: { batch?: number; send?: SendFn } = {},
): Promise<CronResult> {
  const batch = options.batch ?? DEFAULT_BATCH
  const send = options.send ?? sendPush
  // Broken server keys fail the whole run loudly, before anything is claimed, sent or deleted.
  if (!options.send) await assertVapidKeys(vapid)
  const authorizations = new Map<string, string>() // one signed token per push service for this whole run
  const result: CronResult = { sent: 0, removed: 0, retried: 0, skipped: 0 }

  const candidates: { device: DeviceRow; localDate: string }[] = []
  for (const device of await repo.listDevices()) {
    const local = localDateOrUndefined(now, device.timeZone)
    if (local && isReminderTime(now, device.timeZone, device.hour) && device.lastSentDate !== local.date) candidates.push({ device, localDate: local.date })
    else result.skipped += 1
  }

  let attempts = 0
  for (let lookups = 0, start = 0; start < candidates.length && attempts < batch && lookups < MAX_LOOKUPS; lookups += 1, start += LOOKUP_CHUNK) {
    const chunk = candidates.slice(start, start + LOOKUP_CHUNK)
    const reminders = await repo.remindersForDevices(chunk.map((candidate) => candidate.device.id))
    for (const { device, localDate } of chunk) {
      if (attempts >= batch) break
      const items = (reminders.get(device.id) ?? []).map((row) => ({ dueUtc: row.dueUtc, cipher: row.cipher, iv: row.iv }))
      const { shown, hidden } = pickDigest(items, now, device.timeZone)
      if (shown.length === 0 || !(await repo.claimSend(device.id, localDate))) {
        result.skipped += 1
        continue
      }
      attempts += 1
      const payload = buildPayload(
        shown.slice(0, MAX_DIGEST_ITEMS).map((item) => ({ d: item.dueUtc, c: item.cipher, i: item.iv })),
        hidden,
      )
      let outcome: PushResult
      try {
        outcome = await send(device, payload, vapid, fetchImpl, Math.floor(now / 1000), authorizations)
      } catch (error) {
        // Only a phone whose own keys are unusable is forgotten (the app registers again the next time it opens).
        // Any other failure is OURS or temporary, and must never delete phones: give the day back and try again.
        outcome = error instanceof InvalidSubscriptionError ? 'gone' : 'retry'
      }
      if (outcome === 'ok') {
        result.sent += 1
      } else if (outcome === 'gone') {
        await repo.deleteDevice(device.id)
        result.removed += 1
      } else {
        await repo.releaseSend(device.id, device.lastSentDate)
        result.retried += 1
      }
    }
  }
  return result
}
