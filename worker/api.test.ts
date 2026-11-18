// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { toBase64Url } from '../src/domain/base64url'
import { MAX_BODY_BYTES, MAX_DEVICES, MAX_NEW_DEVICES_PER_HOUR, MAX_SYNCS_PER_HOUR, handleApi } from './api'
import { memoryRepository, type Repository } from './repository'

const NOW = Date.UTC(2026, 10, 22, 12, 0, 0)
const HOUR_MS = 60 * 60 * 1000
const DEVICE_ID = 'ab'.repeat(16)
const SECRET = 'S'.repeat(40)

const publicKey = new Uint8Array(65).fill(7)
publicKey[0] = 4
const SUBSCRIPTION = {
  endpoint: 'https://web.push.apple.com/send/abc',
  p256dh: toBase64Url(publicKey),
  auth: toBase64Url(new Uint8Array(16).fill(9)),
}

const reminder = (id: string, dueUtc = NOW + 2 * 24 * HOUR_MS) => ({ id, dueUtc, cipher: 'Y2lwaGVy', iv: toBase64Url(new Uint8Array(12).fill(3)) })

function syncBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    deviceId: DEVICE_ID,
    secret: SECRET,
    subscription: SUBSCRIPTION,
    timeZone: 'Asia/Jerusalem',
    hour: 18,
    reminders: [reminder('a'), reminder('b')],
    ...overrides,
  }
}

function post(body: unknown, path = '/api/sync', method = 'POST'): Request {
  return new Request(`https://unidash.example${path}`, { method, body: typeof body === 'string' ? body : JSON.stringify(body) })
}

const sync = (repo: Repository, body: unknown, now = NOW) => handleApi(post(body), repo, now)

describe('POST /api/sync', () => {
  it('creates the device and stores its reminders, keeping only a hash of the secret', async () => {
    const repo = memoryRepository()
    const response = await sync(repo, syncBody())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, reminders: 2 })
    const device = await repo.findDevice(DEVICE_ID)
    expect(device).toMatchObject({ endpoint: SUBSCRIPTION.endpoint, timeZone: 'Asia/Jerusalem', hour: 18, lastSentDate: null })
    expect(device?.secretHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(device)).not.toContain(SECRET)
    expect((await repo.remindersForDevices([DEVICE_ID])).get(DEVICE_ID)).toHaveLength(2)
  })

  it('a later sync replaces the reminders and updates the settings', async () => {
    const repo = memoryRepository()
    await sync(repo, syncBody())
    const response = await sync(repo, syncBody({ hour: 7, reminders: [reminder('c')] }), NOW + 1000)
    expect(response.status).toBe(200)
    expect((await repo.findDevice(DEVICE_ID))?.hour).toBe(7)
    expect((await repo.remindersForDevices([DEVICE_ID])).get(DEVICE_ID)?.map((item) => item.id)).toEqual(['c'])
  })

  it('an empty reminder list is allowed and clears the old ones', async () => {
    const repo = memoryRepository()
    await sync(repo, syncBody())
    expect((await sync(repo, syncBody({ reminders: [] }))).status).toBe(200)
    expect((await repo.remindersForDevices([DEVICE_ID])).get(DEVICE_ID)).toEqual([])
  })

  it('refuses a different secret for a known device and changes nothing', async () => {
    const repo = memoryRepository()
    await sync(repo, syncBody())
    const response = await sync(repo, syncBody({ secret: 'T'.repeat(40), reminders: [reminder('evil')] }))
    expect(response.status).toBe(401)
    expect((await repo.remindersForDevices([DEVICE_ID])).get(DEVICE_ID)?.map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('refuses a body that is too big (by header and by actual size)', async () => {
    const repo = memoryRepository()
    const declared = new Request('https://unidash.example/api/sync', { method: 'POST', headers: { 'Content-Length': String(MAX_BODY_BYTES + 1) }, body: '{}' })
    expect((await handleApi(declared, repo, NOW)).status).toBe(413)
    const big = JSON.stringify(syncBody({ padding: 'x'.repeat(MAX_BODY_BYTES) }))
    expect((await handleApi(post(big), repo, NOW)).status).toBe(413)
    expect(await repo.countDevices()).toBe(0)
  })

  it('stops reading an oversized streamed body early instead of loading all of it into memory', async () => {
    const repo = memoryRepository()
    let pulled = 0
    const chunk = new Uint8Array(10 * 1024).fill(120)
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1
        if (pulled > 200) controller.close()
        else controller.enqueue(chunk)
      },
    })
    const request = new Request('https://unidash.example/api/sync', { method: 'POST', body: stream, duplex: 'half' } as RequestInit)
    expect((await handleApi(request, repo, NOW)).status).toBe(413)
    expect(pulled).toBeLessThan(20)
  })

  it('refuses more than 200 reminders', async () => {
    const many = Array.from({ length: 201 }, (_, index) => reminder(`r${index}`))
    expect((await sync(memoryRepository(), syncBody({ reminders: many }))).status).toBe(400)
  })

  it('refuses a push address that is not a real push service', async () => {
    const repo = memoryRepository()
    for (const endpoint of ['https://evil.example/x', 'http://web.push.apple.com/x', 'https://127.0.0.1/x', 'nonsense']) {
      expect((await sync(repo, syncBody({ subscription: { ...SUBSCRIPTION, endpoint } }))).status).toBe(400)
    }
    expect(await repo.countDevices()).toBe(0)
  })

  it('refuses subscription keys of the wrong size', async () => {
    const repo = memoryRepository()
    expect((await sync(repo, syncBody({ subscription: { ...SUBSCRIPTION, p256dh: 'AAAA' } }))).status).toBe(400)
    expect((await sync(repo, syncBody({ subscription: { ...SUBSCRIPTION, auth: 'AAAA' } }))).status).toBe(400)
  })

  it('refuses an unknown time zone and an hour outside 0-23', async () => {
    const repo = memoryRepository()
    expect((await sync(repo, syncBody({ timeZone: 'Mars/Olympus' }))).status).toBe(400)
    expect((await sync(repo, syncBody({ hour: 24 }))).status).toBe(400)
    expect((await sync(repo, syncBody({ hour: -1 }))).status).toBe(400)
    expect((await sync(repo, syncBody({ hour: 7.5 }))).status).toBe(400)
  })

  it('refuses a reminder that carries anything besides the encrypted fields (so a title can never be stored)', async () => {
    const repo = memoryRepository()
    const withTitle = { ...reminder('a'), title: 'Secret homework' }
    expect((await sync(repo, syncBody({ reminders: [withTitle] }))).status).toBe(400)
    expect(await repo.countDevices()).toBe(0)
  })

  it('refuses duplicate reminder ids and malformed reminder fields', async () => {
    const repo = memoryRepository()
    expect((await sync(repo, syncBody({ reminders: [reminder('a'), reminder('a')] }))).status).toBe(400)
    expect((await sync(repo, syncBody({ reminders: [{ ...reminder('a'), dueUtc: 'soon' }] }))).status).toBe(400)
    expect((await sync(repo, syncBody({ reminders: [{ ...reminder('a'), cipher: 'not base64!' }] }))).status).toBe(400)
    expect((await sync(repo, syncBody({ reminders: [{ ...reminder('a'), iv: 'short' }] }))).status).toBe(400)
    expect((await sync(repo, syncBody({ reminders: [{ ...reminder('a'), id: 'bad id!' }] }))).status).toBe(400)
  })

  it('refuses a missing or badly formed device id or secret, and non-JSON', async () => {
    const repo = memoryRepository()
    expect((await sync(repo, syncBody({ deviceId: 'short' }))).status).toBe(400)
    expect((await sync(repo, syncBody({ secret: 'tooshort' }))).status).toBe(400)
    expect((await sync(repo, syncBody({ secret: 'has spaces and symbols!!!!!!!!!!!!!!!!!!!!!!!' }))).status).toBe(400)
    expect((await handleApi(post('not json'), repo, NOW)).status).toBe(400)
    expect((await handleApi(post('[1,2]'), repo, NOW)).status).toBe(400)
  })

  it(`allows ${MAX_SYNCS_PER_HOUR} syncs in an hour and answers 429 to the next, then starts over in the next hour`, async () => {
    const repo = memoryRepository()
    for (let index = 0; index < MAX_SYNCS_PER_HOUR; index += 1) {
      expect((await sync(repo, syncBody(), NOW + index)).status).toBe(200)
    }
    expect((await sync(repo, syncBody(), NOW + 100)).status).toBe(429)
    expect((await sync(repo, syncBody(), NOW + HOUR_MS + 1)).status).toBe(200)
  })

  it('stops creating new devices at the cap but keeps serving existing ones', async () => {
    const base = memoryRepository()
    await sync(base, syncBody())
    const full: Repository = { ...base, countDevices: async () => MAX_DEVICES }
    const other = syncBody({ deviceId: 'cd'.repeat(16) })
    expect((await sync(full, other)).status).toBe(503)
    expect((await sync(full, syncBody(), NOW + 1000)).status).toBe(200)
  })

  it(`allows ${MAX_NEW_DEVICES_PER_HOUR} new devices an hour from one client and answers 429 to the next, but never limits syncing an existing device`, async () => {
    const repo = memoryRepository()
    const idFor = (index: number) => index.toString(16).padStart(32, '0')
    for (let index = 0; index < MAX_NEW_DEVICES_PER_HOUR; index += 1) {
      expect((await handleApi(post(syncBody({ deviceId: idFor(index + 1) })), repo, NOW + index, 'client-1')).status).toBe(200)
    }
    const blocked = await handleApi(post(syncBody({ deviceId: idFor(999) })), repo, NOW + 100, 'client-1')
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('Retry-After')).toBe('3600')
    expect(await repo.findDevice(idFor(999))).toBeUndefined()
    // an already registered device is not a new registration
    expect((await handleApi(post(syncBody({ deviceId: idFor(1) })), repo, NOW + 200, 'client-1')).status).toBe(200)
    // another client is not affected
    expect((await handleApi(post(syncBody({ deviceId: idFor(999) })), repo, NOW + 300, 'client-2')).status).toBe(200)
  })

  it('answers with JSON that must not be cached', async () => {
    const response = await sync(memoryRepository(), syncBody())
    expect(response.headers.get('Content-Type')).toContain('application/json')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })
})

describe('POST /api/feedback', () => {
  const send = (repo: Repository, body: unknown, client = 'c1', now = NOW) => handleApi(post(body, '/api/feedback'), repo, now, client)

  it('stores a short message, with the name the friend typed (optional)', async () => {
    const repo = memoryRepository()
    expect((await send(repo, { message: '  האפליקציה מעולה  ', sender: ' דנה ' })).status).toBe(200)
    expect((await repo.listFeedback(5))[0]).toMatchObject({ message: 'האפליקציה מעולה', sender: 'דנה' })
    expect((await send(repo, { message: 'בלי שם' })).status).toBe(200)
  })

  it('refuses empty, too long or malformed messages', async () => {
    const repo = memoryRepository()
    expect((await send(repo, { message: '   ' })).status).toBe(400)
    expect((await send(repo, { message: 'x'.repeat(501) })).status).toBe(400)
    expect((await send(repo, { message: 'x', sender: 'y'.repeat(41) })).status).toBe(400)
    expect((await send(repo, { message: 5 })).status).toBe(400)
    expect(await repo.countFeedback()).toBe(0)
  })

  it('allows five messages an hour per client', async () => {
    const repo = memoryRepository()
    for (let index = 0; index < 5; index += 1) expect((await send(repo, { message: `m${index}` })).status).toBe(200)
    expect((await send(repo, { message: 'one more' })).status).toBe(429)
    expect((await send(repo, { message: 'other client' }, 'c2')).status).toBe(200)
  })

  it('stops accepting when the inbox is full', async () => {
    const repo = memoryRepository()
    for (let index = 0; index < 1000; index += 1) await repo.addFeedback('x', '', NOW)
    expect((await send(repo, { message: 'late' })).status).toBe(503)
  })
})

describe('DELETE /api/device', () => {
  const remove = (repo: Repository, body: unknown) => handleApi(post(body, '/api/device', 'DELETE'), repo, NOW)

  it('removes the device and its reminders when the secret matches', async () => {
    const repo = memoryRepository()
    await sync(repo, syncBody())
    expect((await remove(repo, { deviceId: DEVICE_ID, secret: SECRET })).status).toBe(200)
    expect(await repo.findDevice(DEVICE_ID)).toBeUndefined()
    expect((await repo.remindersForDevices([DEVICE_ID])).get(DEVICE_ID) ?? []).toEqual([])
  })

  it('refuses the wrong secret and keeps everything', async () => {
    const repo = memoryRepository()
    await sync(repo, syncBody())
    expect((await remove(repo, { deviceId: DEVICE_ID, secret: 'T'.repeat(40) })).status).toBe(401)
    expect(await repo.findDevice(DEVICE_ID)).toBeDefined()
  })

  it('is fine to ask again for a device that is already gone', async () => {
    expect((await remove(memoryRepository(), { deviceId: DEVICE_ID, secret: SECRET })).status).toBe(200)
  })

  it('refuses a malformed request', async () => {
    expect((await remove(memoryRepository(), { deviceId: 'x' })).status).toBe(400)
  })
})

describe('routing', () => {
  it('answers 404 for an unknown path and 405 for the wrong method on a known one', async () => {
    const repo = memoryRepository()
    expect((await handleApi(post({}, '/api/nothing'), repo, NOW)).status).toBe(404)
    expect((await handleApi(new Request('https://unidash.example/api/sync'), repo, NOW)).status).toBe(405)
    expect((await handleApi(post({}, '/api/device', 'POST'), repo, NOW)).status).toBe(405)
  })
})
