// Turns the weekly timetable into concrete dates. Pure: `now` is always passed in.
import { atTime, parseLocalDate, startOfDay } from './time'
import type { AppData, ClassMeeting } from './types'

type Timetable = Pick<AppData, 'meetings' | 'semester'>

export interface NextClass {
  meeting: ClassMeeting
  /** The exact moment this meeting starts. */
  startsAt: Date
}

// A weekly timetable repeats every 7 days, so a week of lookahead is always enough.
const DAYS_TO_SEARCH = 8

/** Meetings that happen on `date`, in time order. Semester start and end days count. */
export function meetingsForDate(timetable: Timetable, date: Date): ClassMeeting[] {
  const day = startOfDay(date)
  const semesterStart = parseLocalDate(timetable.semester.start)
  const semesterEnd = parseLocalDate(timetable.semester.end)
  if (day < semesterStart || day > semesterEnd) return []

  return timetable.meetings
    .filter((meeting) => meeting.weekday === day.getDay())
    .sort((a, b) => a.start.localeCompare(b.start))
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
