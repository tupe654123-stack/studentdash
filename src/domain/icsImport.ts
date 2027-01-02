// Reads a calendar file (.ics, the standard every college, Moodle and Google Calendar can export) into plain events.
// Pure: no clock, no storage. What to do with the events (assignment or event, which course) is decided on screen.
// It never throws: a bad file gives no events, and a file that is too big or has too many events gives an error message.
import { isWebLink } from './links'

const MAX_CHARS = 3_000_000
const MAX_EVENTS = 2000
const MAX_TITLE = 200
const MAX_NOTE = 1000

export interface IcsEvent {
  uid: string
  summary: string
  /** "YYYY-MM-DD", in the device's local time. */
  date: string
  /** "HH:mm"; absent for an all-day event. */
  start?: string
  /** "HH:mm", only when the event ends on the same day. */
  end?: string
  /** "YYYY-MM-DDTHH:mm", local: when a timed event ends, also when that is on another day. */
  endsAt?: string
  allDay: boolean
  location?: string
  description?: string
  url?: string
  /** Moodle puts the course name here. */
  categories: string[]
  /** True when the file says the event repeats (a weekly class). Only the first date is read. */
  repeats: boolean
}

export interface IcsResult {
  events: IcsEvent[]
  /** Events that had no readable start date. */
  skipped: number
  error?: string
}

type Kind = 'assignment' | 'event'

const pad = (value: number): string => String(value).padStart(2, '0')

function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_match, character: string) => (character === 'n' || character === 'N' ? '\n' : character))
}

interface Property {
  name: string
  params: string
  value: string
}

function parseLine(line: string): Property | null {
  const colon = line.indexOf(':')
  if (colon < 1) return null
  const head = line.slice(0, colon)
  const semicolon = head.indexOf(';')
  return {
    name: (semicolon === -1 ? head : head.slice(0, semicolon)).toUpperCase(),
    params: semicolon === -1 ? '' : head.slice(semicolon + 1).toUpperCase(),
    value: line.slice(colon + 1),
  }
}

interface When {
  date: string
  time?: string
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/** "20261124", "20261124T140000" or "20261124T120000Z" -> a local date (and time). Null when it cannot be read. */
function parseWhen(property: Property | undefined): When | null {
  if (!property) return null
  const value = property.value.trim()
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value)
  if (dateOnly) {
    const [year, month, day] = [Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3])]
    return isRealDate(year, month, day) ? { date: `${year}-${pad(month)}-${pad(day)}` } : null
  }
  const full = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(value)
  if (!full) return null
  const [year, month, day, hours, minutes] = [Number(full[1]), Number(full[2]), Number(full[3]), Number(full[4]), Number(full[5])]
  if (!isRealDate(year, month, day) || hours > 23 || minutes > 59) return null
  if (full[7]) {
    const local = new Date(Date.UTC(year, month - 1, day, hours, minutes))
    return { date: `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`, time: `${pad(local.getHours())}:${pad(local.getMinutes())}` }
  }
  return { date: `${year}-${pad(month)}-${pad(day)}`, time: `${pad(hours)}:${pad(minutes)}` }
}

function buildEvent(properties: Property[]): IcsEvent | null {
  const find = (name: string): Property | undefined => properties.find((property) => property.name === name)
  const start = parseWhen(find('DTSTART'))
  if (!start) return null
  const end = parseWhen(find('DTEND'))
  const summary = unescapeText(find('SUMMARY')?.value ?? '').trim().slice(0, MAX_TITLE) || 'ללא שם'
  const location = unescapeText(find('LOCATION')?.value ?? '').trim()
  const description = unescapeText(find('DESCRIPTION')?.value ?? '').trim()
  const link = (find('URL')?.value ?? '').trim()
  const categories = unescapeText(find('CATEGORIES')?.value ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  const uid = find('UID')?.value.trim() || `${start.date}-${start.time ?? 'all-day'}-${summary}`
  return {
    uid,
    summary,
    date: start.date,
    allDay: start.time === undefined,
    ...(start.time !== undefined && { start: start.time }),
    // An end before the start (a broken file) is dropped: saving it would make the loader refuse all the data.
    ...(start.time !== undefined && end?.time !== undefined && end.date === start.date && end.time >= start.time && { end: end.time }),
    ...(start.time !== undefined && end?.time !== undefined && `${end.date}T${end.time}` >= `${start.date}T${start.time}` && { endsAt: `${end.date}T${end.time}` }),
    ...(location !== '' && { location: location.slice(0, MAX_TITLE) }),
    ...(description !== '' && { description: description.slice(0, MAX_NOTE) }),
    ...(isWebLink(link) && { url: link }),
    categories,
    repeats: find('RRULE') !== undefined,
  }
}

/** Reads every event of a calendar file. */
export function parseIcs(text: string): IcsResult {
  if (text.length > MAX_CHARS) return { events: [], skipped: 0, error: 'הקובץ גדול מדי' }
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const events: IcsEvent[] = []
  let skipped = 0
  let current: Property[] | null = null
  let nested = 0 // inside a VALARM (or another block) within an event: its lines are not the event's

  for (const line of lines) {
    const property = parseLine(line)
    if (!property) continue
    if (property.name === 'BEGIN' && property.value.toUpperCase() === 'VEVENT') {
      current = []
      nested = 0
    } else if (property.name === 'END' && property.value.toUpperCase() === 'VEVENT') {
      const cancelled = current?.some((item) => item.name === 'STATUS' && item.value.trim().toUpperCase() === 'CANCELLED')
      const event = current && !cancelled ? buildEvent(current) : null
      if (event) events.push(event)
      else if (!cancelled) skipped += 1
      current = null
      if (events.length > MAX_EVENTS) return { events: [], skipped: 0, error: `הקובץ מכיל יותר מדי אירועים (מעל ${MAX_EVENTS})` }
    } else if (current) {
      if (property.name === 'BEGIN') nested += 1
      else if (property.name === 'END') nested = Math.max(0, nested - 1)
      else if (nested === 0) current.push(property)
    }
  }
  // The connection broke in the middle of an event: what comes after it is missing, and would look deleted.
  if (current) return { events: [], skipped: 0, error: 'הקובץ נקטע באמצע' }
  return { events, skipped }
}

/** A first guess of what an event is, from its title (the user can change it): a deadline looks like an assignment. */
export function guessKind(summary: string): Kind {
  return /הגשה|תאריך אחרון|מועד אחרון|due\b|deadline|assignment|submit/i.test(summary) ? 'assignment' : 'event'
}
