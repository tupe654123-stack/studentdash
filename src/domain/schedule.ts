// Turns the weekly timetable into concrete dates. Pure: `now` is always passed in.
// Besides the repeating weekly classes it knows the one-time changes: a class cancelled or moved to another room on one date,
// extra (makeup) classes, and breaks (holidays) in which the repeating classes do not happen.
import { meetingKey } from './timetableRules'
import { atTime, parseLocalDate, startOfDay } from './time'
import type { AppData, ClassMeeting } from './types'

type Timetable = Pick<AppData, 'meetings' | 'semester'> & Partial<Pick<AppData, 'exceptions' | 'extraClasses' | 'breaks'>>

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
 */
export function meetingsForDate(timetable: Timetable, date: Date): ClassMeeting[] {
  const day = startOfDay(date)
  const iso = isoDate(day)
  const semesterStart = parseLocalDate(timetable.semester.start)
  const semesterEnd = parseLocalDate(timetable.semester.end)
  const inSemester = day >= semesterStart && day <= semesterEnd
  const inBreak = (timetable.breaks ?? []).some((period) => period.from <= iso && iso <= period.to)

  const regular = inSemester && !inBreak ? timetable.meetings.filter((meeting) => meeting.weekday === day.getDay()).flatMap((meeting) => applyChange(timetable, meeting, iso)) : []
  const extras = (timetable.extraClasses ?? [])
    .filter((extra) => extra.date === iso)
    .map((extra): ClassMeeting => ({
      courseId: extra.courseId,
      weekday: day.getDay() as ClassMeeting['weekday'],
      start: extra.start,
      end: extra.end,
      ...(extra.room !== undefined && { room: extra.room }),
      ...(extra.building !== undefined && { building: extra.building }),
    }))
  return [...regular, ...extras].sort((a, b) => a.start.localeCompare(b.start))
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
  const plain: Timetable = { semester: timetable.semester, meetings: [meeting], breaks: timetable.breaks }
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
