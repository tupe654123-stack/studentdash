// Keeps the reminders server up to date and handles turning reminders on and off.
// The phone sends its push subscription, time zone, chosen hour and its upcoming assignments with the TITLES ENCRYPTED on
// the phone (see reminderCrypto.ts), so the server can time a notification without ever reading what it is about.
// Everything that touches the browser (permission, push, network, storage) comes in through `PushEnvironment`, so tests
// can replace it.
import { fromBase64Url, toBase64Url } from '../domain/base64url'
import { DEFAULT_REMINDER_HOUR, uploadableReminders } from '../domain/reminders'
import type { Assignment } from '../domain/types'
import { VAPID_PUBLIC_KEY } from './pushConfig'
import { encryptTitle, getOrCreateKey, idbKeyStore, type KeyStore } from './reminderCrypto'

export const REMINDER_SETTINGS_KEY = 'unidash.reminders'

/** Longer titles are cut before encrypting, to keep the upload small. */
const MAX_TITLE_CHARS = 150
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
const DEVICE_ID = /^[0-9a-f]{32}$/
const SECRET = /^[A-Za-z0-9_-]{32,128}$/

export interface ReminderSettings {
  enabled: boolean
  /** 0-23: the local hour of the daily notification. */
  hour: number
  /** Random id and secret that tell the server "this is the same phone as before". Never leave the phone except to our server. */
  deviceId: string
  secret: string
  /** The user agreed to receive announcements from the developer (off until they turn it on). */
  announcements: boolean
}

function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function freshSettings(): ReminderSettings {
  return {
    enabled: false,
    hour: DEFAULT_REMINDER_HOUR,
    deviceId: randomHex(16),
    secret: toBase64Url(crypto.getRandomValues(new Uint8Array(32))),
    announcements: false,
  }
}

function isValidSettings(value: unknown): value is ReminderSettings {
  if (typeof value !== 'object' || value === null) return false
  const settings = value as Record<string, unknown>
  return (
    typeof settings.enabled === 'boolean' &&
    (settings.announcements === undefined || typeof settings.announcements === 'boolean') &&
    typeof settings.hour === 'number' &&
    Number.isInteger(settings.hour) &&
    settings.hour >= 0 &&
    settings.hour <= 23 &&
    typeof settings.deviceId === 'string' &&
    DEVICE_ID.test(settings.deviceId) &&
    typeof settings.secret === 'string' &&
    SECRET.test(settings.secret)
  )
}

/** Writes the settings. Returns false when the browser refuses (blocked or full storage); never throws. */
export function saveReminderSettings(settings: ReminderSettings, storage: Pick<Storage, 'setItem'> = window.localStorage): boolean {
  try {
    storage.setItem(REMINDER_SETTINGS_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

/** The saved settings; creates and saves new ones (with a new device id and secret) when nothing usable is saved. */
export function loadReminderSettings(storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage): ReminderSettings {
  try {
    const raw = storage.getItem(REMINDER_SETTINGS_KEY)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (isValidSettings(parsed)) return { ...parsed, announcements: parsed.announcements === true }
    }
  } catch {
    // unreadable or damaged: fall through to fresh settings
  }
  const created = freshSettings()
  saveReminderSettings(created, storage)
  return created
}

/** The upload body. `subscription` is what the browser returned from pushManager.subscribe(...).toJSON(). */
export interface SyncBody {
  deviceId: string
  secret: string
  subscription: { endpoint: string; p256dh: string; auth: string }
  timeZone: string
  hour: number
  announcements: boolean
  reminders: { id: string; dueUtc: number; cipher: string; iv: string }[]
}

/** The server accepts only simple ids; an unusual id (spaces, dots, Hebrew, very long) becomes a stable hash of itself. */
async function safeReminderId(id: string): Promise<string> {
  if (SAFE_ID.test(id)) return id
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))
  return `h${toBase64Url(digest.slice(0, 16))}`
}

export async function buildSyncBody(
  settings: ReminderSettings,
  subscription: PushSubscriptionJSON,
  assignments: readonly Assignment[],
  key: CryptoKey,
  nowMs: number,
  timeZone: string,
): Promise<SyncBody> {
  const { endpoint } = subscription
  const p256dh = subscription.keys?.p256dh
  const auth = subscription.keys?.auth
  if (!endpoint || !p256dh || !auth) throw new Error('The push subscription is missing its address or keys')
  const reminders = await Promise.all(
    uploadableReminders(assignments, nowMs).map(async (reminder) => ({
      id: await safeReminderId(reminder.id),
      dueUtc: reminder.dueUtc,
      ...(await encryptTitle(key, Array.from(reminder.title).slice(0, MAX_TITLE_CHARS).join(''))),
    })),
  )
  return { deviceId: settings.deviceId, secret: settings.secret, subscription: { endpoint, p256dh, auth }, timeZone, hour: settings.hour, announcements: settings.announcements, reminders }
}

export interface PushSubscriptionLike {
  toJSON(): PushSubscriptionJSON
  unsubscribe(): Promise<boolean>
}

export interface PushRegistrationLike {
  pushManager: {
    getSubscription(): Promise<PushSubscriptionLike | null>
    subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array<ArrayBuffer> }): Promise<PushSubscriptionLike>
  }
}

/** Everything the code here needs from the browser, so tests can swap it. */
export interface PushEnvironment {
  fetchImpl: typeof fetch
  storage: Pick<Storage, 'getItem' | 'setItem'>
  keyStore: KeyStore
  now(): number
  timeZone: string
  /** The server's public push key; empty until the server side is set up. */
  vapidPublicKey: string
  isSupported(): boolean
  permission(): NotificationPermission
  requestPermission(): Promise<NotificationPermission>
  registration(): Promise<PushRegistrationLike>
}

/** The real browser. */
export function browserEnvironment(): PushEnvironment {
  return {
    fetchImpl: (input, init) => fetch(input, init),
    // Looked up on every use, so a browser that blocks storage fails inside loadReminderSettings (which handles it), not here.
    storage: { getItem: (name) => window.localStorage.getItem(name), setItem: (name, value) => window.localStorage.setItem(name, value) },
    keyStore: idbKeyStore(),
    now: () => Date.now(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    vapidPublicKey: VAPID_PUBLIC_KEY,
    isSupported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    permission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    registration: () => navigator.serviceWorker.ready,
  }
}

async function currentSubscription(env: PushEnvironment): Promise<PushSubscriptionLike> {
  const { pushManager } = await env.registration()
  return (
    (await pushManager.getSubscription()) ??
    (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(env.vapidPublicKey) }))
  )
}

export type SyncResult = 'synced' | 'skipped' | 'failed'

async function upload(env: PushEnvironment, settings: ReminderSettings, assignments: readonly Assignment[]): Promise<'synced' | 'failed'> {
  try {
    const subscription = await currentSubscription(env)
    const key = await getOrCreateKey(env.keyStore)
    const body = await buildSyncBody(settings, subscription.toJSON(), assignments, key, env.now(), env.timeZone)
    const response = await env.fetchImpl('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return response.ok ? 'synced' : 'failed'
  } catch {
    return 'failed' // no network, push service unreachable, ...: the caller shows "try again later"
  }
}

export type EnableResult = 'enabled' | 'unavailable' | 'unsupported' | 'denied' | 'failed'

/**
 * Turns reminders on. Must be called from a tap (iOS only shows the permission question after one). Nothing is saved as
 * "on" unless the server accepted the first upload.
 */
export async function enableReminders(env: PushEnvironment, assignments: readonly Assignment[]): Promise<EnableResult> {
  if (!env.vapidPublicKey) return 'unavailable'
  if (!env.isSupported()) return 'unsupported'
  if ((await env.requestPermission()) !== 'granted') return 'denied'
  const settings = loadReminderSettings(env.storage)
  if ((await upload(env, { ...settings, enabled: true }, assignments)) !== 'synced') return 'failed'
  // If the phone will not remember it, reminders would silently be "off" at the next launch: do not claim success.
  if (!saveReminderSettings({ ...settings, enabled: true }, env.storage)) return 'failed'
  return 'enabled'
}

/** Sends the current assignments to the server when reminders are on and still allowed; otherwise does nothing. */
export async function syncReminders(env: PushEnvironment, assignments: readonly Assignment[]): Promise<SyncResult> {
  const settings = loadReminderSettings(env.storage)
  if (!settings.enabled || !env.vapidPublicKey || !env.isSupported() || env.permission() !== 'granted') return 'skipped'
  return upload(env, settings, assignments)
}

/** Remembers the chosen hour and uploads it. */
export async function changeReminderHour(env: PushEnvironment, hour: number, assignments: readonly Assignment[]): Promise<SyncResult> {
  const settings = loadReminderSettings(env.storage)
  saveReminderSettings({ ...settings, hour }, env.storage)
  return syncReminders(env, assignments)
}

/** Remembers whether the user wants announcements from the developer, and uploads the choice. */
export async function changeAnnouncements(env: PushEnvironment, wanted: boolean, assignments: readonly Assignment[]): Promise<SyncResult> {
  const settings = loadReminderSettings(env.storage)
  saveReminderSettings({ ...settings, announcements: wanted }, env.storage)
  return syncReminders(env, assignments)
}

async function existingSubscription(env: PushEnvironment): Promise<PushSubscriptionLike | null> {
  return (await env.registration()).pushManager.getSubscription()
}

/** Turns reminders off here at once, then asks the server to forget this phone. `serverCleared` is false when that did not work. */
export async function disableReminders(env: PushEnvironment): Promise<{ serverCleared: boolean }> {
  const settings = loadReminderSettings(env.storage)
  saveReminderSettings({ ...settings, enabled: false }, env.storage)
  let serverCleared = false
  try {
    const response = await env.fetchImpl('/api/device', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: settings.deviceId, secret: settings.secret }),
    })
    serverCleared = response.ok
  } catch {
    serverCleared = false // offline: the server forgets this phone by itself once the push service reports it gone
  }
  try {
    await (await existingSubscription(env))?.unsubscribe()
  } catch {
    // The phone-side subscription could not be removed; it is harmless without a matching server record.
  }
  return { serverCleared }
}
