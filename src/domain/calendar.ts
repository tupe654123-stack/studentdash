// Turns the app's data into an iCalendar (.ics) file that the iPhone Calendar app (and Google Calendar) can import.
// Pure: nothing here reads the clock; the time of export is passed in.
//   - every class becomes ONE weekly repeating event until the end of the semester,
//   - every exam becomes an event (all-day when the exam has no start time),
//   - every open assignment becomes an event at its due time,
//   - every personal event the user added becomes an event (all day when it has no start time).
// Times are written as local ("floating") times, so they stay 10:00 whatever the phone's time zone setting says.
import { parseLocalDate } from './time'
import type { AppData, Assignment, ClassMeeting, Course, Exam, PersonalEvent } from './types'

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

function classEvent(stamp: string, meeting: ClassMeeting, course: Course, semesterStart: Date, semesterEnd: Date): string[] {
  const first = firstLesson(semesterStart, meeting.weekday)
  if (first > semesterEnd) return []
  const location = placeText(meeting.room, meeting.building)
  return event(stamp, `class-${meeting.courseId}-${meeting.weekday}-${meeting.start.replace(':', '')}`, [
    `SUMMARY:${escapeText(course.name)}`,
    `DTSTART:${localDateTime(first, meeting.start)}`,
    `DTEND:${localDateTime(first, meeting.end)}`,
    `RRULE:FREQ=WEEKLY;UNTIL=${dateStamp(semesterEnd)}T235959`,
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
    if (course) body.push(...classEvent(stamp, meeting, course, semesterStart, semesterEnd))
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
  return buildCalendarIcs({ ...data, meetings: [], exams: [], personalEvents: [], assignments: [{ ...assignment, done: false }] }, now)
}
