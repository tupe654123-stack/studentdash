// Pure rules for the daily "assignments due soon" notification. Nothing here reads the clock or the network:
// the caller passes `now` (epoch milliseconds) and the device's IANA time zone.
// Used by the phone (what to upload, how to word the notification) and by the server (who is due, what is in the window).
import type { Assignment } from './types'

/** The first notification for an assignment comes this many calendar days before it is due. */
export const REMINDER_DAYS_BEFORE = 4
/** The hour of day (local time) at which the daily notification is sent, unless the user chose another. */
export const DEFAULT_REMINDER_HOUR = 18
/** A notification lists at most this many assignments (a push message must stay under about 4 KB). */
export const MAX_DIGEST_ITEMS = 12
/** The phone uploads at most this many assignments (the earliest ones). */
export const MAX_UPLOADED_REMINDERS = 200

const MS_PER_DAY = 24 * 60 * 60 * 1000

interface LocalParts {
  date: string
  hour: number
  minute: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone)
  if (cached) return cached
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  formatters.set(timeZone, created)
  return created
}

function localParts(ms: number, timeZone: string): LocalParts {
  const parts: Record<string, string> = {}
  for (const part of formatterFor(timeZone).formatToParts(ms)) parts[part.type] = part.value
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) }
}

/** The calendar date ("YYYY-MM-DD") and hour (0-23) that `ms` has in `timeZone`. Throws for an unknown zone. */
export function localDateAndHour(ms: number, timeZone: string): { date: string; hour: number } {
  const { date, hour } = localParts(ms, timeZone)
  return { date, hour }
}

/** Whole calendar days from one "YYYY-MM-DD" to another (negative if the second is earlier). */
function daysBetweenDates(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY)
}

/** The notification may go out this many hours after the chosen hour (starting with it), so a late or failed run is not a lost day. */
export const REMINDER_CATCH_UP_HOURS = 2

/** True from the chosen local hour for REMINDER_CATCH_UP_HOURS hours, never past midnight (18:00-19:59 for 18, only 23:xx for 23). */
export function isReminderTime(nowMs: number, timeZone: string, hour: number): boolean {
  const current = localParts(nowMs, timeZone).hour
  return current >= hour && current < hour + REMINDER_CATCH_UP_HOURS
}

/** True when the assignment is still ahead and its due date is at most REMINDER_DAYS_BEFORE calendar days away. */
export function isInWindow(dueMs: number, nowMs: number, timeZone: string): boolean {
  if (!(dueMs > nowMs)) return false
  const days = daysBetweenDates(localParts(nowMs, timeZone).date, localParts(dueMs, timeZone).date)
  return days <= REMINDER_DAYS_BEFORE
}

/** The items for today's notification: in the window, earliest first, at most MAX_DIGEST_ITEMS; `hidden` counts the rest. */
export function pickDigest<T extends { dueUtc: number }>(
  items: readonly T[],
  nowMs: number,
  timeZone: string,
): { shown: T[]; hidden: number } {
  const inWindow = items.filter((item) => isInWindow(item.dueUtc, nowMs, timeZone)).sort((a, b) => a.dueUtc - b.dueUtc)
  return { shown: inWindow.slice(0, MAX_DIGEST_ITEMS), hidden: Math.max(0, inWindow.length - MAX_DIGEST_ITEMS) }
}

/** What the phone sends to the server: open assignments that are still ahead, earliest first (due time as epoch ms). */
export function uploadableReminders(
  assignments: readonly Assignment[],
  nowMs: number,
): { id: string; dueUtc: number; title: string }[] {
  return assignments
    .filter((assignment) => !assignment.done)
    .map((assignment) => ({ id: assignment.id, dueUtc: new Date(assignment.due).getTime(), title: assignment.title }))
    .filter((reminder) => reminder.dueUtc > nowMs)
    .sort((a, b) => a.dueUtc - b.dueUtc)
    .slice(0, MAX_UPLOADED_REMINDERS)
}

const two = (value: number): string => String(value).padStart(2, '0')

function whenText(dueMs: number, nowMs: number, timeZone: string): string {
  const due = localParts(dueMs, timeZone)
  const days = daysBetweenDates(localParts(nowMs, timeZone).date, due.date)
  const day = days <= 0 ? 'היום' : days === 1 ? 'מחר' : `בעוד ${days} ימים`
  return `${day} ${two(due.hour)}:${two(due.minute)}`
}

/** The notification's headline and one line per assignment. An entry without a title (could not be decrypted) says just "הגשה". */
export function digestText(
  entries: readonly { title?: string; dueUtc: number }[],
  hidden: number,
  nowMs: number,
  timeZone: string,
): { title: string; body: string } {
  const total = entries.length + hidden
  if (total === 0) return { title: 'UniDash', body: 'יש לך הגשות בקרוב' }
  const lines = entries.map((entry) => `${entry.title ?? 'הגשה'} — ${whenText(entry.dueUtc, nowMs, timeZone)}`)
  if (hidden > 0) lines.push(`ועוד ${hidden}`)
  // No "UniDash:" prefix: the phone already shows the app name above the notification.
  const title = total === 1 ? 'הגשה בימים הקרובים' : `${total} הגשות בימים הקרובים`
  return { title, body: lines.join('\n') }
}

/**
 * The push message the server sends to a phone: the assignments due soon, each as its due time (epoch ms)
 * and its ENCRYPTED title (`c` = ciphertext, `i` = iv, both base64url), plus how many more did not fit.
 */
export interface ReminderPayload {
  v: 1
  items: { d: number; c: string; i: string }[]
  hidden: number
}

function isPayloadItem(value: unknown): value is { d: number; c: string; i: string } {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return Number.isFinite(item.d) && typeof item.c === 'string' && typeof item.i === 'string'
}

/** Checks data that arrived in a push message. Returns undefined for anything that is not exactly our format. */
export function parseReminderPayload(data: unknown): ReminderPayload | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const payload = data as Record<string, unknown>
  if (payload.v !== 1 || !Array.isArray(payload.items) || payload.items.length > MAX_DIGEST_ITEMS) return undefined
  if (!payload.items.every(isPayloadItem)) return undefined
  if (typeof payload.hidden !== 'number' || !Number.isInteger(payload.hidden) || payload.hidden < 0) return undefined
  return { v: 1, items: payload.items.map((item) => ({ d: item.d, c: item.c, i: item.i })), hidden: payload.hidden }
}

/** An announcement from the developer: a short headline and a short text. */
export const ANNOUNCEMENT_TITLE_MAX = 60
export const ANNOUNCEMENT_BODY_MAX = 200

/** A new assignment found in the college calendar. A push message is encrypted for the one phone it goes to. */
export interface NewAssignmentItem {
  title: string
  course: string
}
/** A "new assignments" notification names at most this many; the rest are counted. */
export const MAX_NEW_ASSIGNMENT_ITEMS = 5

function isNewAssignmentItem(value: unknown): value is NewAssignmentItem {
  if (typeof value !== 'object' || value === null) return false
  const { title, course } = value as Record<string, unknown>
  return typeof title === 'string' && title.trim() !== '' && typeof course === 'string'
}

/** The headline and text of the "new assignments" notification. */
export function newAssignmentsText(items: readonly NewAssignmentItem[], hidden: number): { title: string; body: string } {
  const total = items.length + hidden
  const lines = items.map(({ title, course }) => (course ? `${title} (${course})` : title))
  if (hidden > 0) lines.push(`ועוד ${hidden}`)
  return { title: total === 1 ? 'נכנסה מטלה חדשה' : `נכנסו ${total} מטלות חדשות`, body: lines.join('\n') }
}

/** Everything the server may push to a phone. A message without a "kind" is a daily reminder (the first format). */
export type PushMessage =
  | { kind: 'reminders'; payload: ReminderPayload }
  | { kind: 'announcement'; title: string; body: string }
  | { kind: 'test' }
  | { kind: 'newAssignments'; items: NewAssignmentItem[]; hidden: number }

/** Reads a push message. Returns undefined for anything that is not exactly one of the formats above. */
export function parsePushMessage(data: unknown): PushMessage | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const message = data as Record<string, unknown>
  if (message.kind === undefined) {
    const payload = parseReminderPayload(data)
    return payload ? { kind: 'reminders', payload } : undefined
  }
  if (message.v !== 1) return undefined
  if (message.kind === 'test') return { kind: 'test' }
  if (message.kind === 'newAssignments') {
    const { items, hidden } = message
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_NEW_ASSIGNMENT_ITEMS || !items.every(isNewAssignmentItem)) return undefined
    if (typeof hidden !== 'number' || !Number.isInteger(hidden) || hidden < 0) return undefined
    return { kind: 'newAssignments', items: items.map(({ title, course }) => ({ title, course })), hidden }
  }
  if (message.kind === 'announcement') {
    const { title, body } = message
    if (typeof title !== 'string' || typeof body !== 'string') return undefined
    if (title.trim() === '' || body.trim() === '' || title.length > ANNOUNCEMENT_TITLE_MAX || body.length > ANNOUNCEMENT_BODY_MAX) return undefined
    return { kind: 'announcement', title, body }
  }
  return undefined
}
