// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { fromBase64Url, toBase64Url } from '../src/domain/base64url'
import { collegeIcs } from '../src/testing/collegeIcs'
import { sha256Hex } from './api'
import { calendarKeyFrom, CHECK_INTERVAL_MS, fetchCalendar, handleCalendar, MAX_CALENDARS, MAX_READS_PER_HOUR, runCalendarCheck } from './calendar'
import { d1Repository, type Repository } from './repository'
import { deviceRow, sqliteD1 } from './testSupport'
import type { PushResult } from './webpush'

const LINK = 'https://yedion.ono.ac.il/cal?token=TOPSECRET'
const KEY = toBase64Url(new Uint8Array(32).fill(3))
const SECRET = 'S'.repeat(40)
const DEVICE = 'ab'.repeat(16)
const VAPID = { publicKey: 'pub', privateKey: 'priv', subject: 'mailto:a@example.com' }
const NOON = Date.parse('2026-11-22T10:00:00Z') // 12:00 in Jerusalem

const answers = (text: string, init?: ResponseInit) => vi.fn(async () => new Response(text, init)) as unknown as typeof fetch

async function repoWithDevice(): Promise<Repository> {
  const repo = d1Repository(sqliteD1())
  await repo.upsertDevice(deviceRow({ id: DEVICE, secretHash: await sha256Hex(SECRET) }))
  return repo
}

function call(repo: Repository, path: string, body: object, { method = 'POST', fetchImpl = answers(collegeIcs()), calendarKey = KEY as string | undefined } = {}) {
  const request = new Request(`https://unidash.example/api/calendar/${path}`, { method, body: JSON.stringify(body) })
  return handleCalendar(request, repo, NOON, 'client', { calendarKey, fetchImpl })
}

const watch = (repo: Repository, link = LINK) => call(repo, 'watch', { deviceId: DEVICE, secret: SECRET, link })

describe('fetchCalendar', () => {
  it('follows a redirect inside the college site, and stops at one that leaves it', async () => {
    const inside = vi.fn(async (url: string) => (url === LINK ? new Response(null, { status: 302, headers: { Location: '/real.ics' } }) : new Response(collegeIcs())))
    expect((await fetchCalendar(LINK, inside as unknown as typeof fetch)).ok).toBe(true)
    const outside = vi.fn(async () => new Response(null, { status: 302, headers: { Location: 'https://login.example.com/' } }))
    expect(await fetchCalendar(LINK, outside as unknown as typeof fetch)).toEqual({ ok: false, reason: 'notCalendar' })
    expect(outside).toHaveBeenCalledTimes(1)
  })

  it('tells apart a page that is no calendar, a server error, a broken connection and a huge file', async () => {
    expect(await fetchCalendar(LINK, answers('<html>'))).toEqual({ ok: false, reason: 'notCalendar' })
    expect(await fetchCalendar(LINK, answers('', { status: 500 }))).toEqual({ ok: false, reason: 'unreachable' })
    const broken = (async () => Promise.reject(new Error('down'))) as unknown as typeof fetch
    expect(await fetchCalendar(LINK, broken)).toEqual({ ok: false, reason: 'unreachable' })
    expect(await fetchCalendar(LINK, answers(`BEGIN:VCALENDAR${'x'.repeat(2_000_001)}`))).toEqual({ ok: false, reason: 'notCalendar' })
  })

  it('reads the charset the site names', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('BEGIN:VCALENDAR '), 0xe0]) // alef in windows-1255
    const fetchImpl = (async () => new Response(bytes, { headers: { 'Content-Type': 'text/calendar; charset=windows-1255' } })) as unknown as typeof fetch
    expect(await fetchCalendar(LINK, fetchImpl)).toEqual({ ok: true, text: 'BEGIN:VCALENDAR א' })
  })
})

describe('POST /api/calendar/read', () => {
  it('returns the calendar and stores nothing', async () => {
    const repo = await repoWithDevice()
    const response = await call(repo, 'read', { link: LINK }, { fetchImpl: answers(collegeIcs({ title: 'תרגיל 1' })) })
    expect(((await response.json()) as { calendar: string }).calendar).toContain('תרגיל 1')
    expect(await repo.countCalendars()).toBe(0)
  })

  it('refuses any other site without fetching it', async () => {
    const fetchImpl = answers('')
    expect((await call(await repoWithDevice(), 'read', { link: 'https://example.com/a.ics' }, { fetchImpl })).status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('has an hourly limit, and never repeats the link in an error', async () => {
    const repo = await repoWithDevice()
    const failed = await call(repo, 'read', { link: LINK }, { fetchImpl: answers('<html>') })
    expect(failed.status).toBe(502)
    expect(await failed.text()).not.toContain('TOPSECRET')
    for (let index = 1; index < MAX_READS_PER_HOUR; index += 1) await repo.hitRateLimit('calendar:client', NOON, 3_600_000, MAX_READS_PER_HOUR)
    expect((await call(repo, 'read', { link: LINK })).status).toBe(429)
  })
})

describe('/api/calendar/watch', () => {
  it('stores the link only as ciphertext, and keeps the row when the same link is sent again', async () => {
    const repo = await repoWithDevice()
    expect((await watch(repo)).status).toBe(200)
    const row = await repo.findCalendar(DEVICE)
    expect(JSON.stringify(row)).not.toContain('TOPSECRET')
    expect((await watch(repo)).status).toBe(200)
    expect(await repo.findCalendar(DEVICE)).toEqual(row)
    await watch(repo, `${LINK}2`)
    expect((await repo.findCalendar(DEVICE))?.cipher).not.toBe(row?.cipher)
  })

  it('needs a known device and its secret, also for deleting', async () => {
    const repo = await repoWithDevice()
    await watch(repo)
    const wrong = { deviceId: DEVICE, secret: 'X'.repeat(40), link: LINK }
    expect((await call(repo, 'watch', wrong)).status).toBe(401)
    expect((await call(repo, 'watch', wrong, { method: 'DELETE' })).status).toBe(401)
    expect((await call(repo, 'watch', { ...wrong, deviceId: 'cd'.repeat(16) })).status).toBe(404)
    expect(await repo.countCalendars()).toBe(1)
    expect((await call(repo, 'watch', { deviceId: DEVICE, secret: SECRET }, { method: 'DELETE' })).status).toBe(200)
    expect(await repo.countCalendars()).toBe(0)
  })

  it('stores nothing without the key, for another site, or when full', async () => {
    const repo = await repoWithDevice()
    const body = { deviceId: DEVICE, secret: SECRET, link: LINK }
    const request = new Request('https://unidash.example/api/calendar/watch', { method: 'POST', body: JSON.stringify(body) })
    expect((await handleCalendar(request, repo, NOON, 'client', { fetchImpl: answers('') })).status).toBe(503)
    expect((await call(repo, 'watch', { ...body, link: 'https://example.com/' })).status).toBe(400)
    for (let index = 0; index < MAX_CALENDARS; index += 1) await repo.saveCalendar({ deviceId: `d${index}`, cipher: 'c', iv: 'i', checkedAt: 0 })
    expect((await watch(repo)).status).toBe(503)
    expect(await repo.findCalendar(DEVICE)).toBeUndefined()
  })
})

describe('runCalendarCheck', () => {
  const pushes = (result: PushResult = 'ok') => vi.fn(async (..._args: unknown[]) => result)
  const check = (repo: Repository, calendar: string, hours: number, send = pushes(), key = KEY) =>
    runCalendarCheck(repo, key, VAPID, answers(calendar), NOON + hours * CHECK_INTERVAL_MS, { send: send as never })
  const payload = (send: ReturnType<typeof pushes>) => JSON.parse(new TextDecoder().decode(send.mock.calls[0][1] as Uint8Array)) as unknown
  const ONE = collegeIcs({ title: 'תרגיל 1' })
  const TWO = collegeIcs({ title: 'תרגיל 1' }, { title: 'תרגיל 2' })

  async function connected(): Promise<Repository> {
    const repo = await repoWithDevice()
    await watch(repo)
    return repo
  }

  it('only takes note the first time, then notifies once about each new assignment', async () => {
    const repo = await connected()
    const send = pushes()
    expect(await check(repo, ONE, 0, send)).toBe('noted')
    expect(await check(repo, ONE, 1, send)).toBe('unchanged')
    expect(send).not.toHaveBeenCalled()
    expect(await check(repo, TWO, 2, send)).toBe('sent')
    expect(payload(send)).toEqual({ v: 1, kind: 'newAssignments', items: [{ title: 'תרגיל 2', course: 'מבוא לתכנות' }], hidden: 0 })
    expect(await check(repo, TWO, 3, send)).toBe('unchanged')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('checks a calendar at most once per interval', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    expect(await check(repo, TWO, 0.5)).toBe('idle')
  })

  it('stays quiet at night and finds the assignment in the morning', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    expect(await check(repo, TWO, 12)).toBe('quiet') // midnight
    expect(await check(repo, TWO, 20)).toBe('sent') // 08:00
  })

  it('does not notify about a postponed or an old assignment', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    const send = pushes()
    expect(await check(repo, collegeIcs({ title: 'תרגיל 1', day: '20261220' }), 1, send)).toBe('unchanged')
    expect(await check(repo, collegeIcs({ title: 'ישן', day: '20261001' }), 2, send)).toBe('noted')
    expect(send).not.toHaveBeenCalled()
  })

  it('tries again after a failed push or a failed reading, so nothing is lost', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    expect(await check(repo, TWO, 1, pushes('retry'))).toBe('retry')
    expect(await check(repo, '<html>', 2)).toBe('failed')
    expect(await check(repo, TWO, 3)).toBe('sent')
  })

  it('notifies about a new assignment that has the name of an earlier one', async () => {
    const repo = await connected()
    const earlier = { title: 'תרגיל 1', day: '20261110' } // its deadline is over
    await check(repo, collegeIcs(earlier), 0)
    const send = pushes()
    expect(await check(repo, collegeIcs(earlier, { title: 'תרגיל 1', day: '20261220' }), 1, send)).toBe('sent')
    expect(payload(send)).toMatchObject({ items: [{ title: 'תרגיל 1' }], hidden: 0 })
  })

  it('takes no note of half a file, so the other half is not announced as new', async () => {
    const repo = await connected()
    const send = pushes()
    expect(await check(repo, TWO.slice(0, TWO.lastIndexOf('END:VEVENT')), 0, send)).toBe('failed')
    expect(await check(repo, TWO, 1, send)).toBe('noted')
    expect(send).not.toHaveBeenCalled()
  })

  it('removes a phone that no longer exists, with its link', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    expect(await check(repo, TWO, 1, pushes('gone'))).toBe('removed')
    expect(await repo.countCalendars()).toBe(0)
    expect(await repo.findDevice(DEVICE)).toBeUndefined()
  })

  it('fails quietly after the key was replaced, until the phone sends its link again', async () => {
    const repo = await connected()
    const other = toBase64Url(new Uint8Array(32).fill(4))
    expect(await check(repo, ONE, 0, pushes(), other)).toBe('failed')
  })

  it('names five assignments and counts the rest', async () => {
    const repo = await connected()
    await check(repo, ONE, 0)
    const send = pushes()
    await check(repo, collegeIcs(...Array.from({ length: 8 }, (_, index) => ({ title: `חדש ${index}` }))), 1, send)
    expect(payload(send)).toMatchObject({ hidden: 3, items: { length: 5 } })
  })
})

describe('calendarKeyFrom', () => {
  it('makes one fixed 32-byte key from the push secret, never the secret itself, and none without it', async () => {
    const key = await calendarKeyFrom('push-secret')
    expect(fromBase64Url(key!)).toHaveLength(32)
    expect(await calendarKeyFrom('push-secret')).toBe(key)
    expect(await calendarKeyFrom('another')).not.toBe(key)
    expect(await calendarKeyFrom('')).toBeUndefined()
  })
})
