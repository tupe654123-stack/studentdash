// The college calendar on the server. Three requests from the app, and one background check:
//   POST   /api/calendar/read    "fetch this calendar for me" (the college's site does not let another site read it). Nothing is stored.
//   POST   /api/calendar/watch   "keep checking it and notify me about new assignments". The link is stored encrypted.
//   DELETE /api/calendar/watch   "stop, and delete the link"
//   runCalendarCheck             one calendar per run of the minute job; a push message goes out when an assignment is new.
// A calendar link opens the calendar without a password, so it is never written to a log or an error, and only the college's
// own addresses are ever fetched (domain/calendarLink.ts), also after a redirect.
import { fromBase64Url, toBase64Url } from '../src/domain/base64url'
import { normalizeCalendarLink } from '../src/domain/calendarLink'
import { collegeAssignments, type CollegeAssignment } from '../src/domain/collegeCalendar'
import { parseIcs } from '../src/domain/icsImport'
import { MAX_NEW_ASSIGNMENT_ITEMS, localDateAndHour } from '../src/domain/reminders'
import { json, rateLimited, readCredentials, readJsonObject, sameText, sha256Hex } from './api'
import type { Repository } from './repository'
import type { CalendarRow } from './types'
import { InvalidSubscriptionError, sendPush, type PushResult, type VapidKeys } from './webpush'

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
/** How often each calendar is checked. */
export const CHECK_INTERVAL_MS = HOUR_MS
/** One calendar is checked per minute, so more than this could not each be checked about once an hour. */
export const MAX_CALENDARS = 60
/** One client may ask for this many readings in an hour (a whole campus can share one address). */
export const MAX_READS_PER_HOUR = 120
const MAX_CALENDAR_BYTES = 2_000_000
const MAX_REDIRECTS = 3
const FETCH_TIMEOUT_MS = 10_000
/** No check, and so no notification, from 23:00 to 07:00 on the phone's clock. What appears at night is found in the morning. */
const QUIET_FROM_HOUR = 23
const QUIET_UNTIL_HOUR = 7
const MAX_PUSH_TEXT = 150

export type CalendarFetch = { ok: true; text: string } | { ok: false; reason: 'unreachable' | 'notCalendar' }

async function readBytes(response: Response): Promise<Uint8Array | undefined> {
  if (!response.body) return undefined
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_CALENDAR_BYTES) {
      await reader.cancel()
      return undefined
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

function decode(bytes: Uint8Array, contentType: string | null): string {
  const charset = /charset="?([\w-]+)/i.exec(contentType ?? '')?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes) // a charset this runtime does not know
  }
}

/** Fetches the calendar file. `link` must come from normalizeCalendarLink. Never throws, and never says what the link was. */
export async function fetchCalendar(link: string, fetchImpl: typeof fetch): Promise<CalendarFetch> {
  let address = link
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await fetchImpl(address, { redirect: 'manual', headers: { Accept: 'text/calendar, */*' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      if (response.status >= 300 && response.status < 400) {
        const next = normalizeCalendarLink(new URL(response.headers.get('Location') ?? '', address).href)
        // Being sent elsewhere (the sign-in page) means the link does not open the calendar any more.
        if (!next) return { ok: false, reason: 'notCalendar' }
        address = next
        continue
      }
      if (!response.ok) return { ok: false, reason: 'unreachable' }
      const bytes = await readBytes(response)
      const text = bytes ? decode(bytes, response.headers.get('Content-Type')) : ''
      return /^\s*BEGIN:VCALENDAR/i.test(text) ? { ok: true, text } : { ok: false, reason: 'notCalendar' }
    }
    return { ok: false, reason: 'notCalendar' }
  } catch {
    return { ok: false, reason: 'unreachable' }
  }
}

/** What is stored for a phone, encrypted as a whole. `known` is null until the first check, which only takes note. */
interface WatchedCalendar {
  link: string
  known: string[] | null
}

const encoder = new TextEncoder()

/**
 * The key that encrypts the links, made from the push key's secret: that one is already set up, random, and not in the database.
 * If the push key is ever replaced, the phones send their links again the next time the app opens.
 */
export async function calendarKeyFrom(vapidPrivateKey: string | undefined): Promise<string | undefined> {
  if (!vapidPrivateKey) return undefined
  const secret = await crypto.subtle.importKey('raw', encoder.encode(vapidPrivateKey), 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: encoder.encode('unidash calendar links v1') }, secret, 256)
  return toBase64Url(new Uint8Array(bits))
}

function importKey(calendarKey: string): Promise<CryptoKey> {
  const bytes = fromBase64Url(calendarKey)
  if (bytes.length !== 32) throw new Error('The calendar key must be 32 bytes')
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** The device id is bound to the ciphertext, so one phone's row cannot be swapped for another's. */
async function seal(calendarKey: string, deviceId: string, content: WatchedCalendar): Promise<{ cipher: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(deviceId) }, await importKey(calendarKey), encoder.encode(JSON.stringify(content)))
  return { cipher: toBase64Url(new Uint8Array(encrypted)), iv: toBase64Url(iv) }
}

/** Undefined when it cannot be opened (the key was replaced); the phone sends its link again the next time the app opens. */
async function unseal(calendarKey: string, row: CalendarRow): Promise<WatchedCalendar | undefined> {
  const key = await importKey(calendarKey)
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(row.iv), additionalData: encoder.encode(row.deviceId) }, key, fromBase64Url(row.cipher))
    return JSON.parse(new TextDecoder().decode(plain)) as WatchedCalendar
  } catch {
    return undefined
  }
}

interface CalendarOptions {
  calendarKey?: string
  fetchImpl: typeof fetch
}

async function handleRead(body: Record<string, unknown>, repo: Repository, now: number, client: string, fetchImpl: typeof fetch): Promise<Response> {
  const link = typeof body.link === 'string' ? normalizeCalendarLink(body.link) : undefined
  if (!link) return json(400, { error: 'Not a college calendar link' })
  if (!(await repo.hitRateLimit(`calendar:${client}`, now, HOUR_MS, MAX_READS_PER_HOUR))) return rateLimited()
  const result = await fetchCalendar(link, fetchImpl)
  return result.ok ? json(200, { calendar: result.text }) : json(502, { error: result.reason })
}

async function handleWatch(body: Record<string, unknown>, repo: Repository, stop: boolean, calendarKey: string | undefined): Promise<Response> {
  const credentials = readCredentials(body)
  if (!credentials.ok) return json(credentials.status, { error: credentials.message })
  const { deviceId, secret } = credentials.value
  const device = await repo.findDevice(deviceId)
  if (!device) return stop ? json(200, { ok: true }) : json(404, { error: 'Unknown device' })
  if (!sameText(device.secretHash, await sha256Hex(secret))) return json(401, { error: 'Wrong secret for this device' })
  if (stop) {
    await repo.deleteCalendar(deviceId)
    return json(200, { ok: true })
  }
  const link = typeof body.link === 'string' ? normalizeCalendarLink(body.link) : undefined
  if (!link) return json(400, { error: 'Not a college calendar link' })
  if (!calendarKey) return json(503, { error: 'Background checks are not set up' })
  const existing = await repo.findCalendar(deviceId)
  if (existing) {
    if ((await unseal(calendarKey, existing))?.link === link) return json(200, { ok: true }) // sent again on every app open
  } else if ((await repo.countCalendars()) >= MAX_CALENDARS) {
    return json(503, { error: 'Too many calendars right now' })
  }
  await repo.saveCalendar({ deviceId, ...(await seal(calendarKey, deviceId, { link, known: null })), checkedAt: 0 })
  return json(200, { ok: true })
}

export async function handleCalendar(request: Request, repo: Repository, now: number, client: string, options: CalendarOptions): Promise<Response> {
  const { pathname } = new URL(request.url)
  const reading = pathname === '/api/calendar/read'
  if (!reading && pathname !== '/api/calendar/watch') return json(404, { error: 'Not found' })
  const stop = !reading && request.method === 'DELETE'
  if (request.method !== 'POST' && !stop) return json(405, { error: 'Method not allowed' }, { Allow: reading ? 'POST' : 'POST, DELETE' })
  const body = await readJsonObject(request)
  if (!body.ok) return json(body.status, { error: body.message })
  return reading ? handleRead(body.value, repo, now, client, options.fetchImpl) : handleWatch(body.value, repo, stop, options.calendarKey)
}

function isQuiet(now: number, timeZone: string): boolean {
  const { hour } = localDateAndHour(now, timeZone)
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR
}

function newAssignmentsPayload(fresh: readonly CollegeAssignment[]): Uint8Array<ArrayBuffer> {
  const items = fresh.slice(0, MAX_NEW_ASSIGNMENT_ITEMS).map(({ title, course }) => ({ title: title.slice(0, MAX_PUSH_TEXT), course: course.slice(0, MAX_PUSH_TEXT) }))
  return encoder.encode(JSON.stringify({ v: 1, kind: 'newAssignments', items, hidden: fresh.length - items.length }))
}

export type CheckOutcome = 'idle' | 'quiet' | 'unchanged' | 'noted' | 'sent' | 'retry' | 'removed' | 'failed'

/** Checks the one calendar that waited longest (if it is due) and notifies its phone about assignments not seen before. */
export async function runCalendarCheck(
  repo: Repository,
  calendarKey: string,
  vapid: VapidKeys,
  fetchImpl: typeof fetch,
  now: number,
  options: { send?: typeof sendPush } = {},
): Promise<CheckOutcome> {
  const row = await repo.nextCalendar(now - CHECK_INTERVAL_MS)
  if (!row || !(await repo.claimCalendar(row, now))) return 'idle'
  const device = await repo.findDevice(row.deviceId)
  if (!device) {
    await repo.deleteCalendar(row.deviceId)
    return 'removed'
  }
  if (isQuiet(now, device.timeZone)) return 'quiet'
  const watched = await unseal(calendarKey, row)
  if (!watched) return 'failed'
  const result = await fetchCalendar(watched.link, fetchImpl)
  if (!result.ok) return 'failed'

  const { events, error } = parseIcs(result.text)
  if (error) return 'failed' // half a file: noting it as the first reading would announce the other half as new

  const prints = await Promise.all(
    collegeAssignments(events).map(async (assignment) => ({ assignment, print: (await sha256Hex(assignment.key)).slice(0, 16) })),
  )
  const known = new Set(watched.known ?? [])
  const unseen = prints.filter(({ print }) => !known.has(print))
  if (unseen.length === 0 && watched.known !== null) return 'unchanged'
  // The server's clock zone may differ from the calendar's, so "already past" allows a day.
  const fresh = watched.known === null ? [] : unseen.filter(({ assignment }) => Date.parse(`${assignment.due}Z`) > now - DAY_MS).map(({ assignment }) => assignment)

  if (fresh.length > 0) {
    let outcome: PushResult
    try {
      outcome = await (options.send ?? sendPush)(device, newAssignmentsPayload(fresh), vapid, fetchImpl, Math.floor(now / 1000))
    } catch (problem) {
      outcome = problem instanceof InvalidSubscriptionError ? 'gone' : 'retry'
    }
    if (outcome === 'gone') {
      await repo.deleteDevice(device.id)
      return 'removed'
    }
    if (outcome === 'retry') return 'retry' // not remembered as seen, so the next check tries again
  }
  const sealed = await seal(calendarKey, row.deviceId, { link: watched.link, known: [...known, ...unseen.map(({ print }) => print)] })
  await repo.updateCalendar(row, sealed.cipher, sealed.iv)
  return fresh.length > 0 ? 'sent' : 'noted'
}
