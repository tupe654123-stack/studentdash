// The two endpoints the app talks to:
//   POST   /api/sync    "this is my push subscription, my time zone, my chosen hour, and my upcoming assignments (titles encrypted)"
//   DELETE /api/device  "forget me"
// There are no accounts. A phone makes up a random device id and a random secret; the server keeps only a hash of the secret,
// and later requests for the same id must present the same secret. Everything coming in is checked before it is stored.
import { fromBase64Url } from '../src/domain/base64url'
import { MAX_UPLOADED_REMINDERS, localDateAndHour } from '../src/domain/reminders'
import type { Repository } from './repository'
import type { DeviceRow, ReminderRow } from './types'
import { isAllowedPushEndpoint, type PushSubscriptionInput } from './webpush'

/** The biggest request body accepted, in bytes. A full upload of 200 reminders is about 130 KB at most in theory; real ones are far smaller. */
export const MAX_BODY_BYTES = 64 * 1024
/** A device may sync this many times in one hour. */
export const MAX_SYNCS_PER_HOUR = 30
/** One client (a hash of its address) may make this many API requests in an hour. Generous: a whole campus can share one address. */
export const MAX_API_REQUESTS_PER_HOUR = 600
/** One client may register this many NEW devices in an hour. */
export const MAX_NEW_DEVICES_PER_HOUR = 30
/** The free Cloudflare plan runs the cron job over every device each minute, so the number of devices is capped. */
export const MAX_DEVICES = 2000

const HOUR_MS = 60 * 60 * 1000
const DEVICE_ID_PATTERN = /^[0-9a-f]{32,64}$/
const SECRET_PATTERN = /^[A-Za-z0-9_-]{32,128}$/
const REMINDER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const CIPHER_PATTERN = /^[A-Za-z0-9_-]{1,1024}$/
const IV_PATTERN = /^[A-Za-z0-9_-]{16}$/
const MIN_DUE_UTC = Date.UTC(2020, 0, 1)
const MAX_DUE_UTC = Date.UTC(2100, 0, 1)
const MAX_ENDPOINT_LENGTH = 1000
const encoder = new TextEncoder()

export type Fail = { ok: false; status: number; message: string }
export type Parsed<T> = { ok: true; value: T } | Fail

const fail = (status: number, message: string): Fail => ({ ok: false, status, message })

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })
}

const failResponse = (failure: Fail): Response => json(failure.status, { error: failure.message })

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The body as text, or undefined when it is bigger than MAX_BODY_BYTES. Stops reading as soon as the limit is passed. */
async function readLimitedText(request: Request): Promise<string | undefined> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_BODY_BYTES) {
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
  return new TextDecoder().decode(bytes)
}

export async function readJsonObject(request: Request): Promise<Parsed<Record<string, unknown>>> {
  const declared = Number(request.headers.get('Content-Length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return fail(413, 'Request body is too large')
  const text = await readLimitedText(request)
  if (text === undefined) return fail(413, 'Request body is too large')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return fail(400, 'Request body is not valid JSON')
  }
  return isRecord(parsed) ? { ok: true, value: parsed } : fail(400, 'Request body must be a JSON object')
}

interface Credentials {
  deviceId: string
  secret: string
}

export function readCredentials(body: Record<string, unknown>): Parsed<Credentials> {
  const { deviceId, secret } = body
  if (typeof deviceId !== 'string' || !DEVICE_ID_PATTERN.test(deviceId)) return fail(400, 'Invalid deviceId')
  if (typeof secret !== 'string' || !SECRET_PATTERN.test(secret)) return fail(400, 'Invalid secret')
  return { ok: true, value: { deviceId, secret } }
}

function readSubscription(value: unknown): Parsed<PushSubscriptionInput> {
  if (!isRecord(value)) return fail(400, 'Invalid subscription')
  const { endpoint, p256dh, auth } = value
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT_LENGTH || !isAllowedPushEndpoint(endpoint)) {
    return fail(400, 'Invalid push endpoint')
  }
  if (typeof p256dh !== 'string' || typeof auth !== 'string') return fail(400, 'Invalid subscription keys')
  try {
    const publicKey = fromBase64Url(p256dh)
    if (publicKey.length !== 65 || publicKey[0] !== 4 || fromBase64Url(auth).length !== 16) return fail(400, 'Invalid subscription keys')
  } catch {
    return fail(400, 'Invalid subscription keys')
  }
  return { ok: true, value: { endpoint, p256dh, auth } }
}

function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false
  try {
    localDateAndHour(0, value)
    return true
  } catch {
    return false
  }
}

const REMINDER_KEYS = new Set(['id', 'dueUtc', 'cipher', 'iv'])

function readReminders(value: unknown): Parsed<ReminderRow[]> {
  if (!Array.isArray(value) || value.length > MAX_UPLOADED_REMINDERS) return fail(400, 'Invalid reminders list')
  const seen = new Set<string>()
  const rows: ReminderRow[] = []
  for (const item of value) {
    // Only these four fields are accepted, so a plain-text title can never slip into the database.
    if (!isRecord(item) || Object.keys(item).length !== REMINDER_KEYS.size || !Object.keys(item).every((key) => REMINDER_KEYS.has(key))) {
      return fail(400, 'Invalid reminder')
    }
    const { id, dueUtc, cipher, iv } = item
    if (typeof id !== 'string' || !REMINDER_ID_PATTERN.test(id) || seen.has(id)) return fail(400, 'Invalid reminder id')
    if (typeof dueUtc !== 'number' || !Number.isSafeInteger(dueUtc) || dueUtc < MIN_DUE_UTC || dueUtc > MAX_DUE_UTC) return fail(400, 'Invalid due time')
    if (typeof cipher !== 'string' || !CIPHER_PATTERN.test(cipher)) return fail(400, 'Invalid cipher')
    if (typeof iv !== 'string' || !IV_PATTERN.test(iv)) return fail(400, 'Invalid iv')
    seen.add(id)
    rows.push({ id, dueUtc, cipher, iv })
  }
  return { ok: true, value: rows }
}

interface SyncRequest extends Credentials {
  subscription: PushSubscriptionInput
  timeZone: string
  hour: number
  /** The phone wants announcements from the developer (older apps do not send this: no). */
  announcements: boolean
  reminders: ReminderRow[]
}

function parseSync(body: Record<string, unknown>): Parsed<SyncRequest> {
  const credentials = readCredentials(body)
  if (!credentials.ok) return credentials
  const subscription = readSubscription(body.subscription)
  if (!subscription.ok) return subscription
  if (!isValidTimeZone(body.timeZone)) return fail(400, 'Invalid timeZone')
  if (typeof body.hour !== 'number' || !Number.isInteger(body.hour) || body.hour < 0 || body.hour > 23) return fail(400, 'Invalid hour')
  if (body.announcements !== undefined && typeof body.announcements !== 'boolean') return fail(400, 'Invalid announcements flag')
  const reminders = readReminders(body.reminders)
  if (!reminders.ok) return reminders
  return {
    ok: true,
    value: { ...credentials.value, subscription: subscription.value, timeZone: body.timeZone, hour: body.hour, announcements: body.announcements === true, reminders: reminders.value },
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Compares two strings in time that does not depend on where they first differ. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return difference === 0
}

async function handleSync(request: Request, repo: Repository, now: number, client: string): Promise<Response> {
  const body = await readJsonObject(request)
  if (!body.ok) return failResponse(body)
  const parsed = parseSync(body.value)
  if (!parsed.ok) return failResponse(parsed)
  const sync = parsed.value

  const secretHash = await sha256Hex(sync.secret)
  const existing = await repo.findDevice(sync.deviceId)
  if (existing && !sameText(existing.secretHash, secretHash)) return json(401, { error: 'Wrong secret for this device' })
  if (!existing) {
    if ((await repo.countDevices()) >= MAX_DEVICES) return json(503, { error: 'Too many devices right now' })
    if (!(await repo.hitRateLimit(`new:${client}`, now, HOUR_MS, MAX_NEW_DEVICES_PER_HOUR))) return rateLimited()
  }

  const newWindow = !existing || now - existing.syncWindowStart >= HOUR_MS
  const syncCount = newWindow ? 1 : existing.syncCount + 1
  if (syncCount > MAX_SYNCS_PER_HOUR) return json(429, { error: 'Too many syncs, try again later' }, { 'Retry-After': '3600' })

  const device: DeviceRow = {
    id: sync.deviceId,
    endpoint: sync.subscription.endpoint,
    p256dh: sync.subscription.p256dh,
    auth: sync.subscription.auth,
    timeZone: sync.timeZone,
    hour: sync.hour,
    secretHash,
    lastSentDate: existing?.lastSentDate ?? null,
    announcements: sync.announcements,
    lastAnnouncementId: existing?.lastAnnouncementId ?? 0,
    syncWindowStart: newWindow ? now : existing.syncWindowStart,
    syncCount,
    updatedAt: now,
  }
  await repo.upsertDevice(device)
  await repo.replaceReminders(sync.deviceId, sync.reminders)
  return json(200, { ok: true, reminders: sync.reminders.length })
}

async function handleDelete(request: Request, repo: Repository): Promise<Response> {
  const body = await readJsonObject(request)
  if (!body.ok) return failResponse(body)
  const credentials = readCredentials(body.value)
  if (!credentials.ok) return failResponse(credentials)
  const existing = await repo.findDevice(credentials.value.deviceId)
  if (!existing) return json(200, { ok: true })
  if (!sameText(existing.secretHash, await sha256Hex(credentials.value.secret))) return json(401, { error: 'Wrong secret for this device' })
  await repo.deleteDevice(existing.id)
  return json(200, { ok: true })
}

/** The answer when a client has used up its allowance. */
export function rateLimited(): Response {
  return json(429, { error: 'Too many requests, try again later' }, { 'Retry-After': '3600' })
}

/**
 * A stable, anonymous id for the client of this request: a hash of its address, the day and an optional secret salt.
 * The address itself is never stored, and the id changes every day.
 */
export async function clientKeyFor(request: Request, now: number, salt = ''): Promise<string> {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  return (await sha256Hex(`${address}|${new Date(now).toISOString().slice(0, 10)}|${salt}`)).slice(0, 32)
}

const MAX_FEEDBACK_CHARS = 500
const MAX_SENDER_CHARS = 40
const MAX_FEEDBACK_ITEMS = 1000
const MAX_FEEDBACK_PER_HOUR = 5

/** A short message from a friend (no account needed). Anonymous apart from the name they may type. */
async function handleFeedback(request: Request, repo: Repository, now: number, client: string): Promise<Response> {
  const body = await readJsonObject(request)
  if (!body.ok) return failResponse(body)
  const message = typeof body.value.message === 'string' ? body.value.message.trim() : ''
  const sender = body.value.sender === undefined ? '' : typeof body.value.sender === 'string' ? body.value.sender.trim() : undefined
  if (message === '' || message.length > MAX_FEEDBACK_CHARS) return json(400, { error: 'The message must be 1-500 characters' })
  if (sender === undefined || sender.length > MAX_SENDER_CHARS) return json(400, { error: 'The name must be at most 40 characters' })
  if ((await repo.countFeedback()) >= MAX_FEEDBACK_ITEMS) return json(503, { error: 'The inbox is full right now' })
  if (!(await repo.hitRateLimit(`feedback:${client}`, now, HOUR_MS, MAX_FEEDBACK_PER_HOUR))) return rateLimited()
  await repo.addFeedback(message, sender, now)
  return json(200, { ok: true })
}

/** Routes one /api request. `now` is the current time in epoch milliseconds; `client` is clientKeyFor(...) (anonymous). */
export async function handleApi(request: Request, repo: Repository, now: number, client = 'unknown'): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (pathname === '/api/sync') {
    return request.method === 'POST' ? handleSync(request, repo, now, client) : json(405, { error: 'Use POST' }, { Allow: 'POST' })
  }
  if (pathname === '/api/feedback') {
    return request.method === 'POST' ? handleFeedback(request, repo, now, client) : json(405, { error: 'Use POST' }, { Allow: 'POST' })
  }
  if (pathname === '/api/device') {
    return request.method === 'DELETE' ? handleDelete(request, repo) : json(405, { error: 'Use DELETE' }, { Allow: 'DELETE' })
  }
  return json(404, { error: 'Not found' })
}
