// Turns the weekly timetable into concrete dates. Pure: `now` is always passed in.
// Besides the repeating weekly classes it knows the one-time changes: a class cancelled or moved to another room on one date,
// extra (makeup) classes, and breaks (holidays) in which the repeating classes do not happen.
import { meetingKey } from './timetableRules'
import { isTaughtIn, termOfDate, type TermId } from './terms'
import { atTime, parseLocalDate, startOfDay } from './time'
import type { AppData, CalendarClass, ClassMeeting } from './types'

type Timetable = Pick<AppData, 'meetings' | 'semester'> & Partial<Pick<AppData, 'exceptions' | 'extraClasses' | 'breaks' | 'calendarClasses' | 'courses'>>

export interface NextClass {
  meeting: ClassMeeting
  /** The exact moment this meeting starts. */
  startsAt: Date
}

// A break can be weeks long, so the search for the next class goes as far as a whole semester (and a bit more) ahead.
const DAYS_TO_SEARCH = 400

const two = (value: number): string => String(value).padStart(2, '0')

/** "2026-11-16" for a local calendar day. */
export function isoDate(day: Date): string {
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`
}

/**
 * Meetings that happen on `date`, in time order. Semester start and end days count.
 * Repeating classes are skipped inside a break, and a cancelled one is skipped on its date; a moved one comes back with its
 * new room and/or building. Extra classes of that date are added (they ignore the semester and the breaks).
 * A repeating class of a course from another semester is skipped too (`courses` tells).
 * Between a course's first and last class in the college calendar, the calendar's dates replace its repeating classes.
 */
export function meetingsForDate(timetable: Timetable, date: Date): ClassMeeting[] {
  const day = startOfDay(date)
  const iso = isoDate(day)
  const semesterStart = parseLocalDate(timetable.semester.start)
  const semesterEnd = parseLocalDate(timetable.semester.end)
  const inSemester = day >= semesterStart && day <= semesterEnd
  const inBreak = (timetable.breaks ?? []).some((period) => period.from <= iso && iso <= period.to)

  const covered = coursesInCalendar(timetable, iso)
  const courseOf = (meeting: ClassMeeting) => timetable.courses?.find((course) => course.id === meeting.courseId)
  const regular = inSemester && !inBreak ? timetable.meetings.filter((meeting) => meeting.weekday === day.getDay() && !covered.has(meeting.courseId) && isTaughtIn(timetable.semester, courseOf(meeting))).flatMap((meeting) => applyChange(timetable, meeting, iso)) : []
  const fromCalendar = (timetable.calendarClasses ?? [])
    .filter((item) => item.date === iso)
    .flatMap((item) => {
      const weekday = day.getDay() as ClassMeeting['weekday']
      const { courseId, start, end, room } = item
      // Same place as every week, unless the calendar names one. A change the student made for this date still counts.
      const weekly = timetable.meetings.find((meeting) => meetingKey(meeting) === meetingKey({ courseId, weekday, start }))
      const place = room !== undefined ? { room } : { ...(weekly?.room !== undefined && { room: weekly.room }), ...(weekly?.building !== undefined && { building: weekly.building }) }
      return applyChange(timetable, { courseId, weekday, start, end, ...place }, iso)
    })
  const extras = (timetable.extraClasses ?? [])
    .filter((extra) => extra.date === iso && !fromCalendar.some((item) => item.courseId === extra.courseId && item.start === extra.start))
    .map((extra): ClassMeeting => ({
      courseId: extra.courseId,
      weekday: day.getDay() as ClassMeeting['weekday'],
      start: extra.start,
      end: extra.end,
      ...(extra.room !== undefined && { room: extra.room }),
      ...(extra.building !== undefined && { building: extra.building }),
    }))
  return [...regular, ...fromCalendar, ...extras].sort((a, b) => a.start.localeCompare(b.start))
}

/**
 * The week of one semester as the college calendar shows it: every class held at the same day and hour on two dates or more.
 * For courses without weekly classes of their own.
 */
export function weeklyFromCalendar(calendarClasses: readonly CalendarClass[], term: TermId): ClassMeeting[] {
  const found = new Map<string, { meeting: ClassMeeting; count: number }>()
  for (const { courseId, date, start, end, room } of calendarClasses) {
    if (termOfDate(date) !== term) continue
    const weekday = parseLocalDate(date).getDay() as ClassMeeting['weekday']
    const key = meetingKey({ courseId, weekday, start })
    const known = found.get(key)
    if (known) {
      known.count += 1
      known.meeting.room ??= room
    } else {
      found.set(key, { meeting: { courseId, weekday, start, end, ...(room !== undefined && { room }) }, count: 1 })
    }
  }
  return [...found.values()].filter(({ count }) => count > 1).map(({ meeting }) => meeting)
}

/** The courses whose classes on `iso` are known from the college calendar, also when the answer is "none that day". */
function coursesInCalendar(timetable: Timetable, iso: string): Set<string> {
  const started = new Set<string>()
  const covered = new Set<string>()
  for (const { courseId, date } of timetable.calendarClasses ?? []) if (date <= iso) started.add(courseId)
  for (const { courseId, date } of timetable.calendarClasses ?? []) if (date >= iso && started.has(courseId)) covered.add(courseId)
  return covered
}

/** The class as it is on `iso`: nothing when cancelled, with the new place when moved, or unchanged. */
function applyChange(timetable: Timetable, meeting: ClassMeeting, iso: string): ClassMeeting[] {
  const change = (timetable.exceptions ?? []).find((exception) => exception.date === iso && meetingKey(exception) === meetingKey(meeting))
  if (!change) return [meeting]
  if (change.kind === 'cancelled') return []
  return [{ ...meeting, ...(change.room !== undefined && { room: change.room }), ...(change.building !== undefined && { building: change.building }) }]
}

/**
 * The first meeting that starts strictly after `now`, or null if the semester has none left.
 * A class that is already in progress is not "next": the one after it is.
 */
export function nextClass(timetable: Timetable, now: Date): NextClass | null {
  const semesterStart = parseLocalDate(timetable.semester.start)
  const today = startOfDay(now)
  const firstDay = today < semesterStart ? semesterStart : today

  for (let offset = 0; offset < DAYS_TO_SEARCH; offset++) {
    const day = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + offset)
    for (const meeting of meetingsForDate(timetable, day)) {
      const startsAt = atTime(day, meeting.start)
      if (startsAt > now) return { meeting, startsAt }
    }
  }
  return null
}

/**
 * The dates ("YYYY-MM-DD", soonest first) on which this weekly class is still planned: from today to the end of the semester,
 * without breaks. A class of today counts until it ends. One-time changes are ignored, so a cancelled date can be picked again.
 */
export function remainingDates(timetable: Timetable, meeting: ClassMeeting, now: Date): string[] {
  const plain: Timetable = { semester: timetable.semester, meetings: [meeting], breaks: timetable.breaks, courses: timetable.courses }
  const today = startOfDay(now)
  const semesterStart = parseLocalDate(timetable.semester.start)
  const semesterEnd = parseLocalDate(timetable.semester.end)
  const firstDay = today < semesterStart ? semesterStart : today
  const dates: string[] = []
  for (let offset = 0; ; offset++) {
    const day = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + offset)
    if (day > semesterEnd) return dates
    if (meetingsForDate(plain, day).length > 0 && atTime(day, meeting.end) > now) dates.push(isoDate(day))
  }
}
