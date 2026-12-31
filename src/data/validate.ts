// The single gate for data entering the app (seed file, backup file, localStorage).
// Hand-written on purpose: no schema library to learn. Every parser builds a NEW
// object from known fields only, so unknown keys (and "__proto__") are dropped.
import { sanitizePreferences } from '../domain/preferences'
import { MAX_LINK_LENGTH, isWebLink } from '../domain/links'
import { MAX_LIST_ITEMS, MAX_TEXT_LENGTH, MAX_USER_ITEMS } from '../domain/limits'
import { TERM_ID } from '../domain/terms'
import type { AppData, Assignment, Break, CalendarClass, ClassException, ClassMeeting, Course, Exam, ExtraClass, PersonalEvent, Semester } from '../domain/types'
import { isRecord } from './guards'
import { CURRENT_SCHEMA_VERSION, migrate } from './migrate'

export type ParseResult = { ok: true; data: AppData } | { ok: false; errors: string[] }

const MAX_TEXT = MAX_TEXT_LENGTH
const MAX_NOTE = 1000
/** The longest reminder we accept: 30 days, in minutes. */
const MAX_REMIND_MINUTES = 30 * 24 * 60
/** Lists that older saved data does not have. */
const OPTIONAL_LISTS = ['personalEvents', 'exceptions', 'extraClasses', 'breaks', 'calendarClasses']
const COLOR = /^#[0-9A-Fa-f]{6}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DATETIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
const BUILDINGS = ['A', 'B', 'C'] as const
const EXCEPTION_KINDS = ['cancelled', 'changed'] as const
const MOEDS = ['A', 'B'] as const
const SOURCES = ['manual', 'ical'] as const
const COLLEGE_STATES = ['submitted'] as const

type Source = Record<string, unknown>

function readText(src: Source, key: string, path: string, errors: string[], max = MAX_TEXT): string | undefined {
  const value = src[key]
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push(`${path}.${key}: expected non-empty text`)
    return undefined
  }
  if (value.length > max) {
    errors.push(`${path}.${key}: longer than ${max} characters`)
    return undefined
  }
  return value
}

function readMatching(src: Source, key: string, path: string, errors: string[], pattern: RegExp, hint: string): string | undefined {
  const value = readText(src, key, path, errors)
  if (value !== undefined && !pattern.test(value)) {
    errors.push(`${path}.${key}: expected ${hint}`)
    return undefined
  }
  return value
}

function isRealDate(iso: string): boolean {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function readDate(src: Source, key: string, path: string, errors: string[]): string | undefined {
  const value = readMatching(src, key, path, errors, DATE, 'a date like 2026-11-16')
  if (value !== undefined && !isRealDate(value)) {
    errors.push(`${path}.${key}: not a real calendar date`)
    return undefined
  }
  return value
}

function readChoice<T extends string>(src: Source, key: string, path: string, errors: string[], choices: readonly T[]): T | undefined {
  const value = src[key]
  const match = choices.find((choice) => choice === value)
  if (match === undefined) errors.push(`${path}.${key}: expected one of ${choices.join(', ')}`)
  return match
}

function readUrl(src: Source, key: string, path: string, errors: string[]): string | undefined {
  const value = readText(src, key, path, errors, MAX_LINK_LENGTH)
  if (value !== undefined && !isWebLink(value)) {
    errors.push(`${path}.${key}: only http(s) links are allowed`)
    return undefined
  }
  return value
}

/** Runs `read` only when the optional field is present. */
function optional<T>(src: Source, key: string, read: () => T | undefined): T | undefined {
  return src[key] === undefined ? undefined : read()
}

function readList(src: Source, key: string, errors: string[], max = MAX_LIST_ITEMS): unknown[] {
  const value = src[key]
  if (value === undefined && OPTIONAL_LISTS.includes(key)) return [] // older data has none: not an error
  if (!Array.isArray(value)) {
    errors.push(`${key}: expected a list`)
    return []
  }
  if (value.length > max) {
    errors.push(`${key}: more than ${max} items`)
    return []
  }
  return value
}

function parseCourse(raw: unknown, path: string, errors: string[]): Course | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const id = readText(raw, 'id', path, errors)
  const code = readText(raw, 'code', path, errors)
  const name = readText(raw, 'name', path, errors)
  const color = readMatching(raw, 'color', path, errors, COLOR, 'a color like #F5C842')
  // Only a hint for sorting courses into semesters, so a bad one is dropped and never makes the data unreadable.
  const terms = Array.isArray(raw.terms) ? raw.terms.filter((term): term is string => typeof term === 'string' && TERM_ID.test(term)) : []
  return id && code && name && color ? { id, code, name, color, ...(terms.length > 0 && { terms }) } : undefined
}

function parseMeeting(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): ClassMeeting | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const weekday = raw.weekday
  const weekdayOk = typeof weekday === 'number' && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6
  if (!weekdayOk) errors.push(`${path}.weekday: expected a whole number 0-6 (0 = Sunday)`)
  const start = readMatching(raw, 'start', path, errors, TIME, 'a time like 09:00')
  const end = readMatching(raw, 'end', path, errors, TIME, 'a time like 11:00')
  if (start && end && start >= end) errors.push(`${path}.start: must be earlier than end`)
  const room = optional(raw, 'room', () => readText(raw, 'room', path, errors))
  const building = optional(raw, 'building', () => readChoice(raw, 'building', path, errors, BUILDINGS))
  const placeOk = (raw.room === undefined || room !== undefined) && (raw.building === undefined || building !== undefined)
  if (!courseId || !courseIds.has(courseId) || !weekdayOk || !start || !end || start >= end || !placeOk) return undefined
  return {
    courseId,
    weekday: weekday as ClassMeeting['weekday'],
    start,
    end,
    ...(room !== undefined && { room }),
    ...(building !== undefined && { building }),
  }
}

function parseExam(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): Exam | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const id = readText(raw, 'id', path, errors)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const date = readDate(raw, 'date', path, errors)
  const start = optional(raw, 'start', () => readMatching(raw, 'start', path, errors, TIME, 'a time like 09:00'))
  const room = optional(raw, 'room', () => readText(raw, 'room', path, errors))
  const building = optional(raw, 'building', () => readChoice(raw, 'building', path, errors, BUILDINGS))
  const moed = optional(raw, 'moed', () => readChoice(raw, 'moed', path, errors, MOEDS))
  if (!id || !courseId || !courseIds.has(courseId) || !date) return undefined
  return {
    id,
    courseId,
    date,
    ...(start !== undefined && { start }),
    ...(room !== undefined && { room }),
    ...(building !== undefined && { building }),
    ...(moed !== undefined && { moed }),
  }
}

function readReminder(src: Source, path: string, errors: string[]): number | undefined {
  const value = src.remindMinutes
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_REMIND_MINUTES) {
    errors.push(`${path}.remindMinutes: expected a whole number of minutes from 0 to ${MAX_REMIND_MINUTES}`)
    return undefined
  }
  return value
}

function parseAssignment(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): Assignment | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const id = readText(raw, 'id', path, errors)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const title = readText(raw, 'title', path, errors)
  const due = readMatching(raw, 'due', path, errors, DATETIME, 'a date and time like 2026-11-23T23:59:00')
  if (due !== undefined && !isRealDate(due.slice(0, 10))) errors.push(`${path}.due: not a real calendar date`)
  if (typeof raw.done !== 'boolean') errors.push(`${path}.done: expected true or false`)
  const source = readChoice(raw, 'source', path, errors, SOURCES)
  const url = optional(raw, 'url', () => readUrl(raw, 'url', path, errors))
  const pdfUrl = optional(raw, 'pdfUrl', () => readUrl(raw, 'pdfUrl', path, errors))
  const remindMinutes = optional(raw, 'remindMinutes', () => readReminder(raw, path, errors))
  const college = optional(raw, 'college', () => readChoice(raw, 'college', path, errors, COLLEGE_STATES))
  const ready = id && courseId && courseIds.has(courseId) && title && due && isRealDate(due.slice(0, 10)) && source
  if (!ready || typeof raw.done !== 'boolean') return undefined
  return {
    id,
    courseId,
    title,
    due,
    done: raw.done,
    source,
    ...(url !== undefined && { url }),
    ...(pdfUrl !== undefined && { pdfUrl }),
    ...(remindMinutes !== undefined && { remindMinutes }),
    ...(college !== undefined && { college }),
  }
}

function parseException(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): ClassException | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const weekday = raw.weekday
  const weekdayOk = typeof weekday === 'number' && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6
  if (!weekdayOk) errors.push(`${path}.weekday: expected a whole number 0-6 (0 = Sunday)`)
  const start = readMatching(raw, 'start', path, errors, TIME, 'a time like 09:00')
  const date = readDate(raw, 'date', path, errors)
  const kind = readChoice(raw, 'kind', path, errors, EXCEPTION_KINDS)
  const room = optional(raw, 'room', () => readText(raw, 'room', path, errors))
  const building = optional(raw, 'building', () => readChoice(raw, 'building', path, errors, BUILDINGS))
  const placeOk = (raw.room === undefined || room !== undefined) && (raw.building === undefined || building !== undefined)
  if (kind === 'changed' && room === undefined && building === undefined) errors.push(`${path}: a changed class needs a room or building`)
  if (!courseId || !courseIds.has(courseId) || !weekdayOk || !start || !date || !kind || !placeOk) return undefined
  if (kind === 'changed' && room === undefined && building === undefined) return undefined
  return {
    courseId,
    weekday: weekday as ClassException['weekday'],
    start,
    date,
    kind,
    ...(room !== undefined && { room }),
    ...(building !== undefined && { building }),
  }
}

function parseExtraClass(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): ExtraClass | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const id = readText(raw, 'id', path, errors)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const date = readDate(raw, 'date', path, errors)
  const start = readMatching(raw, 'start', path, errors, TIME, 'a time like 09:00')
  const end = readMatching(raw, 'end', path, errors, TIME, 'a time like 11:00')
  if (start && end && start >= end) errors.push(`${path}.start: must be earlier than end`)
  const room = optional(raw, 'room', () => readText(raw, 'room', path, errors))
  const building = optional(raw, 'building', () => readChoice(raw, 'building', path, errors, BUILDINGS))
  const placeOk = (raw.room === undefined || room !== undefined) && (raw.building === undefined || building !== undefined)
  if (!id || !courseId || !courseIds.has(courseId) || !date || !start || !end || start >= end || !placeOk) return undefined
  return { id, courseId, date, start, end, ...(room !== undefined && { room }), ...(building !== undefined && { building }) }
}

function parseCalendarClass(raw: unknown, path: string, courseIds: Set<string>, errors: string[]): CalendarClass | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const courseId = readText(raw, 'courseId', path, errors)
  if (courseId !== undefined && !courseIds.has(courseId)) errors.push(`${path}.courseId: unknown course "${courseId}"`)
  const date = readDate(raw, 'date', path, errors)
  const start = readMatching(raw, 'start', path, errors, TIME, 'a time like 09:00')
  const end = readMatching(raw, 'end', path, errors, TIME, 'a time like 11:00')
  if (start && end && start >= end) errors.push(`${path}.start: must be earlier than end`)
  const room = optional(raw, 'room', () => readText(raw, 'room', path, errors))
  if (!courseId || !courseIds.has(courseId) || !date || !start || !end || start >= end || (raw.room !== undefined && room === undefined)) return undefined
  return { courseId, date, start, end, ...(room !== undefined && { room }) }
}

function parseBreak(raw: unknown, path: string, errors: string[]): Break | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const from = readDate(raw, 'from', path, errors)
  const to = readDate(raw, 'to', path, errors)
  const label = readText(raw, 'label', path, errors)
  if (from && to && from > to) errors.push(`${path}.from: must not be later than "to"`)
  if (!from || !to || !label || from > to) return undefined
  return { from, to, label }
}

function parsePersonalEvent(raw: unknown, path: string, errors: string[]): PersonalEvent | undefined {
  if (!isRecord(raw)) return void errors.push(`${path}: expected an object`)
  const id = readText(raw, 'id', path, errors)
  const title = readText(raw, 'title', path, errors)
  const date = readDate(raw, 'date', path, errors)
  const start = optional(raw, 'start', () => readMatching(raw, 'start', path, errors, TIME, 'a time like 14:00'))
  const end = optional(raw, 'end', () => readMatching(raw, 'end', path, errors, TIME, 'a time like 15:00'))
  const note = optional(raw, 'note', () => readText(raw, 'note', path, errors, MAX_NOTE))
  if (end !== undefined && start === undefined && raw.start === undefined) errors.push(`${path}.end: an end time needs a start time`)
  if (start !== undefined && end !== undefined && end < start) errors.push(`${path}.end: the end is before the start`)
  const sane = (end === undefined || (start !== undefined && end >= start))
  if (!id || !title || !date || !sane) return undefined
  return { id, title, date, ...(start !== undefined && { start }), ...(end !== undefined && { end }), ...(note !== undefined && { note }) }
}

function parseSemester(raw: unknown, errors: string[]): Semester | undefined {
  if (!isRecord(raw)) return void errors.push('semester: expected an object')
  const start = readDate(raw, 'start', 'semester', errors)
  const end = readDate(raw, 'end', 'semester', errors)
  if (start && end && start > end) errors.push('semester: start must not be after end')
  return start && end && start <= end ? { start, end } : undefined
}

function parseAll<T>(items: unknown[], parse: (raw: unknown, path: string) => T | undefined, name: string): T[] {
  return items.flatMap((raw, index) => parse(raw, `${name}[${index}]`) ?? [])
}

function checkUniqueIds(items: Array<{ id: string }>, name: string, errors: string[]): void {
  const seen = new Set<string>()
  items.forEach((item, index) => {
    if (seen.has(item.id)) errors.push(`${name}[${index}].id: duplicate id "${item.id}"`)
    seen.add(item.id)
  })
}

/**
 * Checks anything that wants to become app data. Accepts the hand-written seed
 * shape and the stored/backup blob shape. Never throws.
 */
export function parseAppData(input: unknown): ParseResult {
  const raw = migrate(input)
  if (!isRecord(raw)) return { ok: false, errors: ['input: expected an object'] }
  if (raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    return { ok: false, errors: [`schemaVersion: unsupported version ${String(raw.schemaVersion)}`] }
  }

  const errors: string[] = []
  const isSample = raw.isSample === undefined ? false : raw.isSample
  if (typeof isSample !== 'boolean') errors.push('isSample: expected true or false')
  const semester = parseSemester(raw.semester, errors)
  const courses = parseAll(readList(raw, 'courses', errors), (r, p) => parseCourse(r, p, errors), 'courses')
  const courseIds = new Set(courses.map((course) => course.id))
  const meetings = parseAll(readList(raw, 'meetings', errors), (r, p) => parseMeeting(r, p, courseIds, errors), 'meetings')
  const exams = parseAll(readList(raw, 'exams', errors), (r, p) => parseExam(r, p, courseIds, errors), 'exams')
  const assignments = parseAll(readList(raw, 'assignments', errors, MAX_USER_ITEMS), (r, p) => parseAssignment(r, p, courseIds, errors), 'assignments')
  const personalEvents = parseAll(readList(raw, 'personalEvents', errors, MAX_USER_ITEMS), (r, p) => parsePersonalEvent(r, p, errors), 'personalEvents')
  const exceptions = parseAll(readList(raw, 'exceptions', errors), (r, p) => parseException(r, p, courseIds, errors), 'exceptions')
  const extraClasses = parseAll(readList(raw, 'extraClasses', errors), (r, p) => parseExtraClass(r, p, courseIds, errors), 'extraClasses')
  const breaks = parseAll(readList(raw, 'breaks', errors), (r, p) => parseBreak(r, p, errors), 'breaks')
  const calendarClasses = parseAll(readList(raw, 'calendarClasses', errors), (r, p) => parseCalendarClass(r, p, courseIds, errors), 'calendarClasses')
  checkUniqueIds(extraClasses, 'extraClasses', errors)
  checkUniqueIds(courses, 'courses', errors)
  checkUniqueIds(exams, 'exams', errors)
  checkUniqueIds(assignments, 'assignments', errors)
  checkUniqueIds(personalEvents, 'personalEvents', errors)

  if (errors.length > 0 || !semester || typeof isSample !== 'boolean') {
    return { ok: false, errors: errors.length > 0 ? errors : ['input: invalid data'] }
  }
  // Preferences never reject a file: each bad value just falls back to its default.
  const preferences = sanitizePreferences(raw.preferences)
  return { ok: true, data: { schemaVersion: 2, preferences, isSample, semester, courses, meetings, exams, assignments, personalEvents, exceptions, extraClasses, breaks, ...(calendarClasses.length > 0 && { calendarClasses }) } }
}
