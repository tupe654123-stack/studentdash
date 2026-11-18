// The admin API (/api/admin/*), for the owner only. Every request must carry the admin key as "Authorization: Bearer <key>".
// The server stores only a hash of the key (the ADMIN_KEY_HASH secret); without that secret the admin API does not exist.
// The admin can see counts and a masked list of devices (never push addresses, secrets or assignment titles), send an announcement
// to the phones that opted in, send a test notification to one phone, and read or delete feedback.
import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX } from '../src/domain/reminders'
import { MAX_DEVICES, json, readJsonObject, sameText, sha256Hex } from './api'
import type { Repository } from './repository'
import { InvalidSubscriptionError, sendPush, type PushResult, type VapidKeys } from './webpush'

export interface AdminDeps {
  /** SHA-256 (hex) of the admin key, from the ADMIN_KEY_HASH secret. */
  adminKeyHash: string | undefined
  vapid: VapidKeys
  fetchImpl: typeof fetch
  /** Replaceable in tests. */
  send?: typeof sendPush
}

const HOUR_MS = 60 * 60 * 1000
/** All admin requests of one client in an hour. The key has 256 bits, so guessing it is hopeless; this only stops floods. */
const MAX_ADMIN_REQUESTS_PER_HOUR = 120
const REF = /^[0-9a-f]{8,32}$/
const encoder = new TextEncoder()

function bearerKey(request: Request): string | undefined {
  const match = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')
  return match?.[1]
}

async function isAuthorized(request: Request, adminKeyHash: string): Promise<boolean> {
  const key = bearerKey(request)
  return key !== undefined && sameText(await sha256Hex(key), adminKeyHash)
}

async function uniqueDevice(repo: Repository, ref: string) {
  if (!REF.test(ref)) return { error: json(400, { error: 'Invalid device ref' }) }
  const matches = await repo.findDevicesByPrefix(ref)
  if (matches.length === 0) return { error: json(404, { error: 'No such device' }) }
  if (matches.length > 1) return { error: json(409, { error: 'The ref matches more than one device, use a longer one' }) }
  return { device: matches[0] }
}

async function sendTest(repo: Repository, ref: string, now: number, deps: AdminDeps): Promise<Response> {
  const found = await uniqueDevice(repo, ref)
  if (found.error) return found.error
  const send = deps.send ?? sendPush
  let result: PushResult
  try {
    result = await send(found.device, encoder.encode(JSON.stringify({ v: 1, kind: 'test' })), deps.vapid, deps.fetchImpl, Math.floor(now / 1000))
  } catch (error) {
    result = error instanceof InvalidSubscriptionError ? 'gone' : 'retry'
  }
  if (result === 'gone') await repo.deleteDevice(found.device.id)
  return json(200, { result })
}

async function announce(request: Request, repo: Repository, now: number): Promise<Response> {
  const body = await readJsonObject(request)
  if (!body.ok) return json(body.status, { error: body.message })
  const title = typeof body.value.title === 'string' ? body.value.title.trim() : ''
  const text = typeof body.value.body === 'string' ? body.value.body.trim() : ''
  if (title === '' || text === '') return json(400, { error: 'The title and the text are required' })
  if (title.length > ANNOUNCEMENT_TITLE_MAX || text.length > ANNOUNCEMENT_BODY_MAX) return json(400, { error: 'The text is too long' })
  if (!(await repo.hitRateLimit('announce', now, HOUR_MS, 1))) return json(429, { error: 'Only one announcement an hour' }, { 'Retry-After': '3600' })
  const row = await repo.addAnnouncement(title, text, now)
  return json(200, { ok: true, id: row.id })
}

/** Routes one /api/admin request. `client` is the anonymous client id (see api.ts clientKeyFor). */
export async function handleAdmin(request: Request, repo: Repository, now: number, client: string, deps: AdminDeps): Promise<Response> {
  if (!deps.adminKeyHash) return json(404, { error: 'Not found' })
  if (!(await repo.hitRateLimit(`admin:${client}`, now, HOUR_MS, MAX_ADMIN_REQUESTS_PER_HOUR))) {
    return json(429, { error: 'Too many requests' }, { 'Retry-After': '3600' })
  }
  if (!(await isAuthorized(request, deps.adminKeyHash))) return json(401, { error: 'Unauthorized' })

  const path = new URL(request.url).pathname.replace(/^\/api\/admin/, '')
  const method = request.method
  const wrongMethod = (allowed: string) => json(405, { error: `Use ${allowed}` }, { Allow: allowed })

  if (path === '/stats') {
    if (method !== 'GET') return wrongMethod('GET')
    const [stats, feedback, lastRun] = await Promise.all([repo.stats(), repo.countFeedback(), repo.getMeta('cron_last_run')])
    return json(200, { ...stats, capacity: MAX_DEVICES, feedback, cronLastRunAt: lastRun === undefined ? null : Number(lastRun) })
  }
  if (path === '/devices') {
    if (method !== 'GET') return wrongMethod('GET')
    const [devices, counts] = await Promise.all([repo.listDevices(), repo.reminderCounts()])
    const list = devices
      .map((device) => ({
        ref: device.id.slice(0, 8),
        timeZone: device.timeZone,
        hour: device.hour,
        announcements: device.announcements,
        updatedAt: device.updatedAt,
        lastSentDate: device.lastSentDate,
        reminders: counts.get(device.id) ?? 0,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
    return json(200, list)
  }
  const deviceRoute = /^\/devices\/([0-9a-zA-Z]+)(\/test)?$/.exec(path)
  if (deviceRoute) {
    const [, ref, test] = deviceRoute
    if (test) return method === 'POST' ? sendTest(repo, ref, now, deps) : wrongMethod('POST')
    if (method !== 'DELETE') return wrongMethod('DELETE')
    const found = await uniqueDevice(repo, ref)
    if (found.error) return found.error
    await repo.deleteDevice(found.device.id)
    return json(200, { ok: true })
  }
  if (path === '/announce') return method === 'POST' ? announce(request, repo, now) : wrongMethod('POST')
  if (path === '/announcements') return method === 'GET' ? json(200, await repo.listAnnouncements(10)) : wrongMethod('GET')
  if (path === '/feedback') return method === 'GET' ? json(200, await repo.listFeedback(100)) : wrongMethod('GET')
  const feedbackRoute = /^\/feedback\/(\d+)$/.exec(path)
  if (feedbackRoute) {
    if (method !== 'DELETE') return wrongMethod('DELETE')
    return (await repo.deleteFeedback(Number(feedbackRoute[1]))) ? json(200, { ok: true }) : json(404, { error: 'No such message' })
  }
  return json(404, { error: 'Not found' })
}
