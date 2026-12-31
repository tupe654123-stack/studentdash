// Turns the app's data into an iCalendar (.ics) file that the iPhone Calendar app (and Google Calendar) can import.
// Pure: nothing here reads the clock; the time of export is passed in.
//   - every class becomes ONE weekly repeating event until the end of the semester; dates that are cancelled, moved or
//     inside a break are left out of it (EXDATE), a moved class is added once with its new place,
//   - every makeup class becomes its own one-time event,
//   - every exam becomes an event (all-day when the exam has no start time),
//   - every open assignment becomes an event at its due time,
//   - every personal event the user added becomes an event (all day when it has no start time).
// Times are written as local ("floating") times, so they stay 10:00 whatever the phone's time zone setting says.
import { parseLocalDate } from './time'
import { isTaughtIn } from './terms'
import type { AppData, Assignment, ClassException, ClassMeeting, Course, Exam, ExtraClass, PersonalEvent } from './types'

const LINE_BREAK = '\r\n'
const MAX_LINE_BYTES = 75
const encoder = new TextEncoder()

/** Escapes the characters that have a meaning inside an iCalendar text value. */
function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Folds a line to at most 75 bytes per line (UTF-8, never inside a character); continuation lines start with a space. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= MAX_LINE_BYTES) return line
  const parts: string[] = []
  let current = ''
  let currentBytes = 0
  for (const character of line) {
    const bytes = encoder.encode(character).length
    const limit = parts.length === 0 ? MAX_LINE_BYTES : MAX_LINE_BYTES - 1 // the leading space counts
    if (currentBytes + bytes > limit) {
      parts.push(parts.length === 0 ? current : ` ${current}`)
      current = ''
      currentBytes = 0
    }
    current += character
    currentBytes += bytes
  }
  parts.push(parts.length === 0 ? current : ` ${current}`)
  return parts.join(LINE_BREAK)
}

const two = (value: number): string => String(value).padStart(2, '0')

/** "20261026" */
function dateStamp(date: Date): string {
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`
}

/** "20261026T090000" for a local day and an "HH:mm" time. */
function localDateTime(date: Date, hhmm: string): string {
  return `${dateStamp(date)}T${hhmm.replace(':', '')}00`
}

/** "2026-11-23T23:59:00" -> "20261123T235900" */
function isoToLocal(iso: string): string {
  return iso.replace(/[-:]/g, '').slice(0, 15)
}

function utcStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function placeText(room: string | undefined, building: string | undefined): string | undefined {
  const parts = [room ? `כיתה ${room}` : '', building ? `בניין ${building}` : ''].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : undefined
}

/** The reminder used when the user did not choose one: one day before. */
const DEFAULT_REMIND_MINUTES = 24 * 60

/** "-P2D", "-PT3H", "-PT45M": how long before the event the reminder fires. */
function triggerBefore(minutes: number): string {
  if (minutes % (24 * 60) === 0) return `-P${minutes / (24 * 60)}D`
  if (minutes % 60 === 0) return `-PT${minutes / 60}H`
  return `-PT${minutes}M`
}

function alarm(minutes: number): string[] {
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:תזכורת', `TRIGGER:${triggerBefore(minutes)}`, 'END:VALARM']
}

/** `remindMinutes`: undefined = no reminder; 0 = no reminder; otherwise minutes before. */
function event(stamp: string, uid: string, properties: string[], remindMinutes?: number): string[] {
  const reminder = remindMinutes !== undefined && remindMinutes > 0 ? alarm(remindMinutes) : []
  return ['BEGIN:VEVENT', `UID:${uid}@studentdash`, `DTSTAMP:${stamp}`, ...properties, ...reminder, 'END:VEVENT']
}

/** The first day on or after the semester start that falls on the meeting's weekday. */
function firstLesson(start: Date, weekday: number): Date {
  const shift = (weekday - start.getDay() + 7) % 7
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + shift)
}

/** "2026-11-16" for a local day (the same form the data uses for dates). */
function isoDate(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** The repeating class's own dates (ISO) that must not happen: cancelled, moved, or inside a break. Sorted, no duplicates. */
function leftOutDates(data: AppData, meeting: ClassMeeting, first: Date, semesterEnd: Date): string[] {
  const left = new Set(
    data.exceptions.filter((item) => isSameClass(item, meeting)).map((item) => item.date),
  )
  if (data.breaks.length > 0) {
    for (let day = first; day <= semesterEnd; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7)) {
      const iso = isoDate(day)
      if (data.breaks.some((item) => item.from <= iso && iso <= item.to)) left.add(iso)
    }
  }
  return [...left].sort()
}

function isSameClass(item: ClassException, meeting: ClassMeeting): boolean {
  return item.courseId === meeting.courseId && item.weekday === meeting.weekday && item.start === meeting.start
}

function classEvent(stamp: string, data: AppData, meeting: ClassMeeting, course: Course, semesterStart: Date, semesterEnd: Date): string[] {
  const first = firstLesson(semesterStart, meeting.weekday)
  if (first > semesterEnd) return []
  const location = placeText(meeting.room, meeting.building)
  const leftOut = leftOutDates(data, meeting, first, semesterEnd)
  return event(stamp, `class-${meeting.courseId}-${meeting.weekday}-${meeting.start.replace(':', '')}`, [
    `SUMMARY:${escapeText(course.name)}`,
    `DTSTART:${localDateTime(first, meeting.start)}`,
    `DTEND:${localDateTime(first, meeting.end)}`,
    `RRULE:FREQ=WEEKLY;UNTIL=${dateStamp(semesterEnd)}T235959`,
    ...(leftOut.length > 0 ? [`EXDATE:${leftOut.map((iso) => localDateTime(parseLocalDate(iso), meeting.start)).join(',')}`] : []),
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    `DESCRIPTION:${escapeText(course.code)}`,
  ])
}

/** A class moved to another room (or building) on one date: its own one-time event. */
function movedClassEvents(stamp: string, data: AppData, courseById: Map<string, Course>): string[] {
  const lines: string[] = []
  for (const change of data.exceptions) {
    if (change.kind !== 'changed') continue
    const meeting = data.meetings.find((item) => isSameClass(change, item))
    const course = courseById.get(change.courseId)
    if (!meeting || !course) continue
    const day = parseLocalDate(change.date)
    const location = placeText(change.room ?? meeting.room, change.building ?? meeting.building)
    lines.push(
      ...event(stamp, `moved-${change.courseId}-${change.weekday}-${change.start.replace(':', '')}-${change.date}`, [
        `SUMMARY:${escapeText(course.name)}`,
        `DTSTART:${localDateTime(day, meeting.start)}`,
        `DTEND:${localDateTime(day, meeting.end)}`,
        ...(location ? [`LOCATION:${escapeText(location)}`] : []),
        `DESCRIPTION:${escapeText(course.code)}`,
      ]),
    )
  }
  return lines
}

function extraClassEvent(stamp: string, extra: ExtraClass, course: Course): string[] {
  const day = parseLocalDate(extra.date)
  const location = placeText(extra.room, extra.building)
  return event(stamp, `extra-${extra.id}`, [
    `SUMMARY:${escapeText(course.name)}`,
    `DTSTART:${localDateTime(day, extra.start)}`,
    `DTEND:${localDateTime(day, extra.end)}`,
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    `DESCRIPTION:${escapeText(course.code)}`,
  ])
}

function examEvent(stamp: string, exam: Exam, course: Course): string[] {
  const moed = exam.moed ? ` (מועד ${exam.moed === 'A' ? 'א׳' : 'ב׳'})` : ''
  const location = placeText(exam.room, exam.building)
  const day = parseLocalDate(exam.date)
  // The length of an exam is not in the data, so a timed exam has no end (it is not invented); no time = all day.
  const when = exam.start
    ? [`DTSTART:${localDateTime(day, exam.start)}`]
    : [`DTSTART;VALUE=DATE:${dateStamp(day)}`, `DTEND;VALUE=DATE:${dateStamp(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))}`]
  return event(
    stamp,
    `exam-${exam.id}`,
    [`SUMMARY:${escapeText(`מבחן: ${course.name}${moed}`)}`, ...when, ...(location ? [`LOCATION:${escapeText(location)}`] : [])],
    DEFAULT_REMIND_MINUTES,
  )
}

function personalEvent(stamp: string, item: PersonalEvent): string[] {
  const day = parseLocalDate(item.date)
  const when = item.start
    ? [`DTSTART:${localDateTime(day, item.start)}`, ...(item.end ? [`DTEND:${localDateTime(day, item.end)}`] : [])]
    : [`DTSTART;VALUE=DATE:${dateStamp(day)}`, `DTEND;VALUE=DATE:${dateStamp(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))}`]
  return event(stamp, `event-${item.id}`, [`SUMMARY:${escapeText(item.title)}`, ...when, ...(item.note ? [`DESCRIPTION:${escapeText(item.note)}`] : [])])
}

/** The whole calendar file as text (CRLF line endings, lines folded to 75 bytes). */
export function buildCalendarIcs(data: AppData, now: Date): string {
  const stamp = utcStamp(now)
  const courseById = new Map(data.courses.map((course) => [course.id, course]))
  const semesterStart = parseLocalDate(data.semester.start)
  const semesterEnd = parseLocalDate(data.semester.end)
  const body: string[] = []

  for (const meeting of data.meetings) {
    const course = courseById.get(meeting.courseId)
    if (course && isTaughtIn(data.semester, course)) body.push(...classEvent(stamp, data, meeting, course, semesterStart, semesterEnd))
  }
  body.push(...movedClassEvents(stamp, data, courseById))
  for (const extra of data.extraClasses) {
    const course = courseById.get(extra.courseId)
    if (course) body.push(...extraClassEvent(stamp, extra, course))
  }
  for (const exam of data.exams) {
    const course = courseById.get(exam.courseId)
    if (course) body.push(...examEvent(stamp, exam, course))
  }
  for (const assignment of data.assignments) {
    const course = courseById.get(assignment.courseId)
    if (!course || assignment.done) continue
    const link = assignment.url ?? assignment.pdfUrl
    body.push(
      ...event(
        stamp,
        `assignment-${assignment.id}`,
        [
          `SUMMARY:${escapeText(`הגשה: ${assignment.title}`)}`,
          `DTSTART:${isoToLocal(assignment.due)}`,
          `DESCRIPTION:${escapeText(course.code)}`,
          ...(link ? [`URL:${link}`] : []),
        ],
        assignment.remindMinutes ?? DEFAULT_REMIND_MINUTES,
      ),
    )
  }

  for (const item of data.personalEvents) body.push(...personalEvent(stamp, item))

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniDash//HE',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:UniDash',
    'X-WR-TIMEZONE:Asia/Jerusalem',
    ...body,
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join(LINE_BREAK) + LINE_BREAK
}

/** A calendar file with just one assignment (with its reminder), for the "add to calendar" button on a task. */
export function buildAssignmentIcs(data: AppData, assignment: Assignment, now: Date): string {
  return buildCalendarIcs({ ...data, meetings: [], exceptions: [], extraClasses: [], breaks: [], exams: [], personalEvents: [], assignments: [{ ...assignment, done: false }] }, now)
}
