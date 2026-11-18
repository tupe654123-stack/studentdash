// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { handleApi } from '../../worker/api'
import { memoryRepository } from '../../worker/repository'
import { toBase64Url } from '../domain/base64url'
import type { Assignment } from '../domain/types'
import { memoryStorage } from '../testing/memoryStorage'
import {
  REMINDER_SETTINGS_KEY,
  buildSyncBody,
  changeAnnouncements,
  disableReminders,
  enableReminders,
  loadReminderSettings,
  saveReminderSettings,
  syncReminders,
  type PushEnvironment,
} from './pushSync'
import { decryptTitle, generateTitleKey, type KeyStore } from './reminderCrypto'

const NOW = new Date('2026-11-22T12:00:00').getTime()
const publicKeyBytes = new Uint8Array(65).fill(7)
publicKeyBytes[0] = 4
const P256DH = toBase64Url(publicKeyBytes)
const AUTH = toBase64Url(new Uint8Array(16).fill(9))
const VAPID_PUBLIC = toBase64Url(publicKeyBytes)

function assignment(id: string, due: string, title = `Title ${id}`, done = false): Assignment {
  return { id, courseId: 'c', title, due, done, source: 'manual' }
}

function memoryKeyStore(): KeyStore {
  let stored: CryptoKey | undefined
  return {
    load: async () => stored,
    save: async (key) => {
      stored = key
    },
  }
}

function makeEnv(overrides: Partial<PushEnvironment> = {}) {
  let subscribed = false
  const subscription = {
    toJSON: () => ({ endpoint: 'https://web.push.apple.com/send/abc', keys: { p256dh: P256DH, auth: AUTH } }),
    unsubscribe: vi.fn(async () => true),
  }
  const pushManager = {
    getSubscription: vi.fn(async () => (subscribed ? subscription : null)),
    subscribe: vi.fn(async () => {
      subscribed = true
      return subscription
    }),
  }
  const fetchImpl = vi.fn(async () => new Response('{"ok":true}', { status: 200 }))
  const storage = memoryStorage()
  const keyStore = memoryKeyStore()
  const env: PushEnvironment = {
    fetchImpl: fetchImpl as unknown as typeof fetch,
    storage,
    keyStore,
    now: () => NOW,
    timeZone: 'Asia/Jerusalem',
    vapidPublicKey: VAPID_PUBLIC,
    isSupported: () => true,
    permission: () => 'granted',
    requestPermission: async () => 'granted',
    registration: async () => ({ pushManager }),
    ...overrides,
  }
  return { env, fetchImpl, pushManager, subscription, storage, keyStore }
}

/** The JSON body of the n-th request the code under test made. */
function sentBody(fetchImpl: ReturnType<typeof makeEnv>['fetchImpl'], index = 0): { reminders: unknown[] } & Record<string, unknown> {
  const init = (fetchImpl.mock.calls[index] as unknown as [string, RequestInit])[1]
  return JSON.parse(String(init.body))
}

describe('loadReminderSettings', () => {
  it('creates and remembers a device id and a secret the first time', () => {
    const storage = memoryStorage()
    const first = loadReminderSettings(storage)
    expect(first).toMatchObject({ enabled: false, hour: 18 })
    expect(first.deviceId).toMatch(/^[0-9a-f]{32}$/)
    expect(first.secret).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(loadReminderSettings(storage)).toEqual(first)
  })

  it('starts over with fresh ids when the stored settings are damaged', () => {
    const storage = memoryStorage({ [REMINDER_SETTINGS_KEY]: '{not json' })
    expect(loadReminderSettings(storage).deviceId).toMatch(/^[0-9a-f]{32}$/)
    const odd = memoryStorage({ [REMINDER_SETTINGS_KEY]: JSON.stringify({ enabled: 'yes', hour: 99, deviceId: 'x', secret: 'y' }) })
    expect(loadReminderSettings(odd)).toMatchObject({ enabled: false, hour: 18 })
  })

  it('announcements from the developer are off by default, and settings saved before they existed still load', () => {
    const old = memoryStorage({
      [REMINDER_SETTINGS_KEY]: JSON.stringify({ enabled: true, hour: 7, deviceId: 'ab'.repeat(16), secret: 'S'.repeat(43) }),
    })
    expect(loadReminderSettings(old)).toMatchObject({ enabled: true, hour: 7, announcements: false })
    expect(loadReminderSettings(memoryStorage()).announcements).toBe(false)
  })

  it('keeps what was saved', () => {
    const storage = memoryStorage()
    const settings = loadReminderSettings(storage)
    saveReminderSettings({ ...settings, enabled: true, hour: 7 }, storage)
    expect(loadReminderSettings(storage)).toMatchObject({ enabled: true, hour: 7, deviceId: settings.deviceId, secret: settings.secret })
  })
})

describe('buildSyncBody', () => {
  const subscription = { endpoint: 'https://web.push.apple.com/send/abc', keys: { p256dh: P256DH, auth: AUTH } }
  const settings = { enabled: true, hour: 18, deviceId: 'ab'.repeat(16), secret: 'S'.repeat(43), announcements: false }

  it('sends encrypted titles only, never the titles themselves', async () => {
    const key = await generateTitleKey()
    const body = await buildSyncBody(settings, subscription, [assignment('a', '2026-11-24T23:59:00', 'Secret homework')], key, NOW, 'Asia/Jerusalem')
    expect(JSON.stringify(body)).not.toContain('Secret homework')
    expect(body.reminders).toHaveLength(1)
    expect(await decryptTitle(key, body.reminders[0].cipher, body.reminders[0].iv)).toBe('Secret homework')
    expect(body).toMatchObject({ deviceId: settings.deviceId, secret: settings.secret, hour: 18, timeZone: 'Asia/Jerusalem' })
    expect(body.subscription).toEqual({ endpoint: subscription.endpoint, p256dh: P256DH, auth: AUTH })
  })

  it('leaves out finished and past assignments', async () => {
    const key = await generateTitleKey()
    const body = await buildSyncBody(
      settings,
      subscription,
      [assignment('open', '2026-11-24T23:59:00'), assignment('done', '2026-11-24T23:59:00', 'x', true), assignment('past', '2026-11-20T23:59:00')],
      key,
      NOW,
      'Asia/Jerusalem',
    )
    expect(body.reminders.map((reminder) => reminder.id)).toEqual(['open'])
  })

  it('shortens a very long title before encrypting it', async () => {
    const key = await generateTitleKey()
    const body = await buildSyncBody(settings, subscription, [assignment('a', '2026-11-24T23:59:00', 'א'.repeat(500))], key, NOW, 'Asia/Jerusalem')
    const title = await decryptTitle(key, body.reminders[0].cipher, body.reminders[0].iv)
    expect(title).toHaveLength(150)
  })

  it('refuses a subscription that has no keys', async () => {
    await expect(buildSyncBody(settings, { endpoint: 'https://web.push.apple.com/x' }, [], await generateTitleKey(), NOW, 'Asia/Jerusalem')).rejects.toThrow()
  })

  it('produces exactly what the server accepts (the real API code runs on it)', async () => {
    const key = await generateTitleKey()
    const body = await buildSyncBody(settings, subscription, [assignment('a', '2026-11-24T23:59:00'), assignment('b', '2026-11-25T10:00:00')], key, NOW, 'Asia/Jerusalem')
    const repo = memoryRepository()
    const response = await handleApi(new Request('https://unidash.example/api/sync', { method: 'POST', body: JSON.stringify(body) }), repo, NOW)
    expect(response.status).toBe(200)
    expect((await repo.remindersForDevices([settings.deviceId])).get(settings.deviceId)).toHaveLength(2)
  })
})

describe('announcements opt-in', () => {
  const subscription = { endpoint: 'https://web.push.apple.com/send/abc', keys: { p256dh: P256DH, auth: AUTH } }
  const settings = { enabled: true, hour: 18, deviceId: 'ab'.repeat(16), secret: 'S'.repeat(43), announcements: true }

  it('is part of what is sent to the server, and the server keeps it', async () => {
    const key = await generateTitleKey()
    const body = await buildSyncBody(settings, subscription, [], key, NOW, 'Asia/Jerusalem')
    expect(body.announcements).toBe(true)
    const repo = memoryRepository()
    expect((await handleApi(new Request('https://unidash.example/api/sync', { method: 'POST', body: JSON.stringify(body) }), repo, NOW)).status).toBe(200)
    expect((await repo.findDevice(settings.deviceId))?.announcements).toBe(true)
  })

  it('changeAnnouncements remembers the choice and uploads it', async () => {
    const { env, fetchImpl, storage } = makeEnv()
    await enableReminders(env, [])
    fetchImpl.mockClear()
    expect(await changeAnnouncements(env, true, [])).toBe('synced')
    expect(sentBody(fetchImpl)).toMatchObject({ announcements: true })
    expect(loadReminderSettings(storage).announcements).toBe(true)
  })
})

describe('buildSyncBody ids', () => {
  const subscription = { endpoint: 'https://web.push.apple.com/send/abc', keys: { p256dh: P256DH, auth: AUTH } }
  const settings = { enabled: true, hour: 18, deviceId: 'ab'.repeat(16), secret: 'S'.repeat(43), announcements: false }

  it('turns assignment ids the server would refuse into safe ones, so one odd id cannot break the whole sync', async () => {
    const key = await generateTitleKey()
    const odd = [assignment('ical:abc.def@moodle', '2026-11-24T23:59:00'), assignment('שם בעברית', '2026-11-25T23:59:00'), assignment('x'.repeat(100), '2026-11-26T23:59:00')]
    const body = await buildSyncBody(settings, subscription, odd, key, NOW, 'Asia/Jerusalem')
    expect(new Set(body.reminders.map((reminder) => reminder.id)).size).toBe(3)
    const repo = memoryRepository()
    const response = await handleApi(new Request('https://unidash.example/api/sync', { method: 'POST', body: JSON.stringify(body) }), repo, NOW)
    expect(response.status).toBe(200)
  })

  it('keeps ids that are already safe, so the same assignment always has the same id', async () => {
    const key = await generateTitleKey()
    const first = await buildSyncBody(settings, subscription, [assignment('ds-1', '2026-11-24T23:59:00'), assignment('a b', '2026-11-25T23:59:00')], key, NOW, 'Asia/Jerusalem')
    const second = await buildSyncBody(settings, subscription, [assignment('a b', '2026-11-25T23:59:00'), assignment('ds-1', '2026-11-24T23:59:00')], key, NOW, 'Asia/Jerusalem')
    expect(first.reminders[0].id).toBe('ds-1')
    expect(first.reminders[1].id).toBe(second.reminders[1].id)
  })
})

describe('enableReminders', () => {
  it('says the feature is not available when the server key is not configured, without asking for anything', async () => {
    const { env, fetchImpl } = makeEnv({ vapidPublicKey: '' })
    expect(await enableReminders(env, [])).toBe('unavailable')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('says unsupported (for example in a Safari tab instead of the installed app) without asking or calling the server', async () => {
    const requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
    const { env, fetchImpl } = makeEnv({ isSupported: () => false, requestPermission })
    expect(await enableReminders(env, [])).toBe('unsupported')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('says denied when the user refuses notifications and does not call the server', async () => {
    const { env, fetchImpl, storage } = makeEnv({ requestPermission: async () => 'denied' })
    expect(await enableReminders(env, [])).toBe('denied')
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(loadReminderSettings(storage).enabled).toBe(false)
  })

  it('subscribes with the server key, syncs once and turns reminders on', async () => {
    const { env, fetchImpl, pushManager, storage } = makeEnv()
    expect(await enableReminders(env, [assignment('a', '2026-11-24T23:59:00')])).toBe('enabled')
    expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: publicKeyBytes })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect((fetchImpl.mock.calls[0] as unknown[])[0]).toBe('/api/sync')
    expect(sentBody(fetchImpl).reminders).toHaveLength(1)
    expect(loadReminderSettings(storage).enabled).toBe(true)
  })

  it('stays off and says failed when the server does not accept the first sync', async () => {
    const { env, storage } = makeEnv({ fetchImpl: (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch })
    expect(await enableReminders(env, [])).toBe('failed')
    expect(loadReminderSettings(storage).enabled).toBe(false)
  })

  it('does not claim success when the phone refuses to remember that reminders are on', async () => {
    const { env } = makeEnv({ storage: memoryStorage({}, true) })
    expect(await enableReminders(env, [])).toBe('failed')
  })

  it('stays off and says failed when there is no network', async () => {
    const { env, storage } = makeEnv({
      fetchImpl: (async () => {
        throw new TypeError('offline')
      }) as unknown as typeof fetch,
    })
    expect(await enableReminders(env, [])).toBe('failed')
    expect(loadReminderSettings(storage).enabled).toBe(false)
  })
})

describe('syncReminders', () => {
  it('does nothing while reminders are off', async () => {
    const { env, fetchImpl } = makeEnv()
    expect(await syncReminders(env, [])).toBe('skipped')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('does nothing when notifications are no longer allowed', async () => {
    const { env, fetchImpl, storage } = makeEnv({ permission: () => 'denied' })
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    expect(await syncReminders(env, [])).toBe('skipped')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('sends the current assignments when reminders are on', async () => {
    const { env, fetchImpl, storage } = makeEnv()
    await enableReminders(env, [])
    fetchImpl.mockClear()
    expect(await syncReminders(env, [assignment('a', '2026-11-24T23:59:00'), assignment('b', '2026-11-25T23:59:00')])).toBe('synced')
    expect(sentBody(fetchImpl).reminders).toHaveLength(2)
    expect(loadReminderSettings(storage).enabled).toBe(true)
  })

  it('subscribes again quietly when the phone lost its subscription', async () => {
    const { env, pushManager, storage } = makeEnv()
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    expect(await syncReminders(env, [])).toBe('synced')
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1)
  })

  it('reports failed when the server refuses (for example too many syncs)', async () => {
    const { env, storage } = makeEnv({ fetchImpl: (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch })
    saveReminderSettings({ ...loadReminderSettings(storage), enabled: true }, storage)
    expect(await syncReminders(env, [])).toBe('failed')
  })
})

describe('disableReminders', () => {
  it('turns reminders off, unsubscribes the phone and asks the server to forget it', async () => {
    const { env, fetchImpl, subscription, storage } = makeEnv()
    await enableReminders(env, [])
    const { deviceId, secret } = loadReminderSettings(storage)
    fetchImpl.mockClear()
    expect(await disableReminders(env)).toEqual({ serverCleared: true })
    expect(loadReminderSettings(storage).enabled).toBe(false)
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/device')
    expect(init.method).toBe('DELETE')
    expect(JSON.parse(String(init.body))).toEqual({ deviceId, secret })
  })

  it('still turns reminders off here when the server cannot be reached, and says so', async () => {
    const { env, storage } = makeEnv()
    await enableReminders(env, [])
    const offline = {
      ...env,
      fetchImpl: (async () => {
        throw new TypeError('offline')
      }) as unknown as typeof fetch,
    }
    expect(await disableReminders(offline)).toEqual({ serverCleared: false })
    expect(loadReminderSettings(storage).enabled).toBe(false)
  })
})
