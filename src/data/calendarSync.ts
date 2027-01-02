// The phone's side of the college calendar: remembers the link, asks our server to fetch the calendar, and turns background
// checks on and off. The link is a secret (it opens the calendar without a password), so it has its own place in the phone's
// storage and is not part of the app data: it never gets into a backup file or a course pack.
import { normalizeCalendarLink } from '../domain/calendarLink'
import { readCollegeCalendar, type CollegeCalendar } from '../domain/collegeClasses'
import { parseIcs } from '../domain/icsImport'
import { loadReminderSettings, type PushEnvironment } from './pushSync'

export const CALENDAR_LINK_KEY = 'unidash.collegeCalendar'

type Env = Pick<PushEnvironment, 'fetchImpl' | 'storage'>

export interface SavedCalendar {
  link: string
  /** Epoch ms of the last successful reading. */
  syncedAt: number
}

/** A calendar that was not read for this long may be missing a new deadline, so the app says so. */
export const STALE_AFTER_MS = 2 * 24 * 60 * 60 * 1000

export const isStale = ({ syncedAt }: SavedCalendar, now: number): boolean => now - syncedAt > STALE_AFTER_MS

export function loadCalendar(env: Env): SavedCalendar | undefined {
  try {
    const saved = JSON.parse(env.storage.getItem(CALENDAR_LINK_KEY) || 'null') as Partial<SavedCalendar> | null
    const link = typeof saved?.link === 'string' ? normalizeCalendarLink(saved.link) : undefined
    return link ? { link, syncedAt: typeof saved?.syncedAt === 'number' ? saved.syncedAt : 0 } : undefined
  } catch {
    return undefined
  }
}

/** Returns false when the phone refuses to store it. */
export function saveCalendar(env: Env, calendar: SavedCalendar | undefined): boolean {
  try {
    env.storage.setItem(CALENDAR_LINK_KEY, calendar ? JSON.stringify(calendar) : '')
    return true
  } catch {
    return false
  }
}

const send = (env: Env, path: string, method: 'POST' | 'DELETE', body: object): Promise<Response> =>
  env.fetchImpl(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export type CalendarReading = { ok: true; found: CollegeCalendar } | { ok: false; reason: 'offline' | 'unreachable' | 'notCalendar' }

/** Reads the assignments and classes of the calendar behind the link. Never throws. */
export async function readCalendar(env: Env, link: string): Promise<CalendarReading> {
  try {
    const response = await send(env, '/api/calendar/read', 'POST', { link })
    const body = (await response.json()) as { calendar?: unknown; error?: unknown }
    if (!response.ok || typeof body.calendar !== 'string') return { ok: false, reason: body.error === 'notCalendar' ? 'notCalendar' : 'unreachable' }
    const { events, error } = parseIcs(body.calendar)
    return error ? { ok: false, reason: 'unreachable' } : { ok: true, found: readCollegeCalendar(events) }
  } catch {
    return { ok: false, reason: 'offline' }
  }
}

/** "off" = the reminders are off, so there is no phone to notify. */
export type WatchResult = 'watching' | 'off' | 'failed'

/** Asks the server to check the connected calendar in the background. Safe to repeat: the server keeps what it already has. */
export async function watchSavedCalendar(env: PushEnvironment): Promise<WatchResult> {
  const calendar = loadCalendar(env)
  const { enabled, deviceId, secret } = loadReminderSettings(env.storage)
  if (!calendar || !enabled || env.permission() !== 'granted') return 'off'
  try {
    return (await send(env, '/api/calendar/watch', 'POST', { deviceId, secret, link: calendar.link })).ok ? 'watching' : 'failed'
  } catch {
    return 'failed'
  }
}

/** Deletes the link from the server first, then from the phone. False when the server could not be reached: nothing was deleted. */
export async function disconnectCalendar(env: Env): Promise<boolean> {
  const { deviceId, secret } = loadReminderSettings(env.storage)
  try {
    if (!(await send(env, '/api/calendar/watch', 'DELETE', { deviceId, secret })).ok) return false
  } catch {
    return false
  }
  return saveCalendar(env, undefined)
}

const two = (value: number): string => String(value).padStart(2, '0')

/** The local time in the form the assignments use, "YYYY-MM-DDTHH:mm". */
export function localMinute(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`
}
