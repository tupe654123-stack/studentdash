import { describe, expect, it, vi } from 'vitest'
import { collegeIcs } from '../testing/collegeIcs'
import { makeFakePushEnvironment } from '../testing/fakePushEnvironment'
import { memoryStorage } from '../testing/memoryStorage'
import { CALENDAR_LINK_KEY, disconnectCalendar, loadCalendar, readCalendar, saveCalendar, watchSavedCalendar } from './calendarSync'
import { loadReminderSettings, saveReminderSettings } from './pushSync'

const LINK = 'https://yedion.ono.ac.il/cal?token=x'
const answer = (body: object, status = 200) => ({ fetchImpl: vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch })

describe('the saved calendar', () => {
  it('is remembered, and damaged or foreign content counts as not connected', () => {
    const { env, storage } = makeFakePushEnvironment()
    expect(loadCalendar(env)).toBeUndefined()
    expect(saveCalendar(env, { link: LINK, syncedAt: 5 })).toBe(true)
    expect(loadCalendar(env)).toEqual({ link: LINK, syncedAt: 5 })
    for (const damaged of ['{', '5', '{"link":"https://example.com/"}']) {
      storage.setItem(CALENDAR_LINK_KEY, damaged)
      expect(loadCalendar(env)).toBeUndefined()
    }
    expect(saveCalendar({ ...env, storage: memoryStorage({}, true) }, { link: LINK, syncedAt: 5 })).toBe(false)
  })
})

describe('readCalendar', () => {
  it('returns the assignments', async () => {
    const { env } = makeFakePushEnvironment(answer({ calendar: collegeIcs({ title: 'תרגיל 1' }) }))
    expect(await readCalendar(env, LINK)).toMatchObject({ ok: true, found: { assignments: [{ title: 'תרגיל 1' }], classes: [] } })
  })

  it('refuses a file that was cut in the middle: what is missing would look cancelled', async () => {
    const whole = collegeIcs({ title: 'תרגיל 1' }, { title: 'תרגיל 2' })
    const { env } = makeFakePushEnvironment(answer({ calendar: whole.slice(0, whole.lastIndexOf('END:VEVENT')) }))
    expect(await readCalendar(env, LINK)).toEqual({ ok: false, reason: 'unreachable' })
  })

  it('says what went wrong', async () => {
    const reason = async (overrides: object) => readCalendar(makeFakePushEnvironment(overrides).env, LINK)
    expect(await reason(answer({ error: 'notCalendar' }, 502))).toEqual({ ok: false, reason: 'notCalendar' })
    expect(await reason(answer({ error: 'unreachable' }, 502))).toEqual({ ok: false, reason: 'unreachable' })
    expect(await reason({ fetchImpl: async () => Promise.reject(new Error('offline')) })).toEqual({ ok: false, reason: 'offline' })
  })
})

describe('watching and disconnecting', () => {
  it('watches only when a calendar is connected and reminders are on', async () => {
    const { env, fetchImpl, storage } = makeFakePushEnvironment()
    saveCalendar(env, { link: LINK, syncedAt: 0 })
    expect(await watchSavedCalendar(env)).toBe('off')
    expect(fetchImpl).not.toHaveBeenCalled()
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    expect(await watchSavedCalendar(env)).toBe('watching')
  })

  it('keeps the link on the phone when the server could not delete its copy', async () => {
    const failing = makeFakePushEnvironment(answer({}, 500)).env
    saveCalendar(failing, { link: LINK, syncedAt: 0 })
    expect(await disconnectCalendar(failing)).toBe(false)
    expect(loadCalendar(failing)).toBeDefined()
    const working = makeFakePushEnvironment().env
    saveCalendar(working, { link: LINK, syncedAt: 0 })
    expect(await disconnectCalendar(working)).toBe(true)
    expect(loadCalendar(working)).toBeUndefined()
  })
})
