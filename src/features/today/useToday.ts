// Everything the Today screen needs, derived from the stored data and the clock.
// Nothing here is stored: it is recomputed each time `now` or the data changes.
import { useAppData } from '../../data/store'
import { useNow } from '../../hooks/useNow'
import { dueDate, URGENT_DAYS } from '../../domain/assignments'
import { meetingsForDate, nextClass } from '../../domain/schedule'
import { atTime, calendarDaysBetween, minutesUntil, parseLocalDate, startOfDay } from '../../domain/time'
import type { ClassMeeting, Course } from '../../domain/types'
import { comingUp, type Upcoming } from '../../domain/upcoming'
import { formatDateHeading, formatMinutes, weekdayName } from '../../ui/format'

export interface TodayRow {
  meeting: ClassMeeting
  course: Course
}

/** One line under "coming up" on the home screen. */
export interface ComingItem {
  kind: 'exam' | 'assignment'
  /** The id of the exam or the assignment. */
  id: string
  title: string
  /** The quiet line under the title: the course of an assignment, the date of an exam. */
  sub: string
  /** Marked as submitted a moment ago. */
  done: boolean
  color: string
  /** Due today or tomorrow. */
  urgent: boolean
  /** "בעוד 7 ימים", "מחר", ... */
  days: number
  /** Where tapping the strip goes. */
  to: '/exams' | '/tasks'
}

export interface TodayView {
  dateLabel: string
  /** How many classes today in total (including ones already over). */
  classesToday: number
  /** Classes today that have not ended yet, in time order. */
  rows: TodayRow[]
  /** `minutesAway` is set when the class is later today (the screen counts it up); otherwise null. */
  next: { meeting: ClassMeeting; course: Course; whenLabel: string; minutesAway: number | null } | null
  /** The whole day of the next class, when today has no classes left. */
  nextDay: { title: string; rows: TodayRow[] } | null
}

/** "בעוד 42 דקות" today, otherwise the name of the day. */
function describeWhen(startsAt: Date, now: Date): string {
  const days = calendarDaysBetween(now, startsAt)
  if (days === 0) return `בעוד ${formatMinutes(minutesUntil(startsAt, now))}`
  return describeDay(startsAt, now)
}

/** The name of a coming day: "מחר", the weekday within a week, and the full date beyond that. */
function describeDay(day: Date, now: Date): string {
  const days = calendarDaysBetween(now, day)
  if (days === 1) return 'מחר'
  // A class weeks away (before the semester starts) must not be described by weekday alone.
  if (days >= 7) return formatDateHeading(day)
  return weekdayName(day)
}

export function useToday(): TodayView {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))

  const classesToday = meetingsForDate(data, now)
  const withCourse = (meeting: ClassMeeting): TodayRow[] => {
    const course = courseById.get(meeting.courseId)
    return course ? [{ meeting, course }] : []
  }
  const rows = classesToday.filter((meeting) => atTime(startOfDay(now), meeting.end) > now).flatMap(withCourse)

  const nextResult = nextClass(data, now)
  const nextCourse = nextResult ? courseById.get(nextResult.meeting.courseId) : undefined
  const next =
    nextResult && nextCourse
      ? {
          meeting: nextResult.meeting,
          course: nextCourse,
          whenLabel: describeWhen(nextResult.startsAt, now),
          minutesAway: calendarDaysBetween(now, nextResult.startsAt) === 0 ? minutesUntil(nextResult.startsAt, now) : null,
        }
      : null

  return {
    dateLabel: formatDateHeading(now),
    classesToday: classesToday.length,
    rows,
    next,
    nextDay:
      rows.length === 0 && nextResult
        ? { title: describeDay(nextResult.startsAt, now), rows: meetingsForDate(data, nextResult.startsAt).flatMap(withCourse) }
        : null,
  }
}

/** What is coming up, for the home screen. `held`: assignments marked a moment ago, which keep their place. */
export function useComingUp(held: readonly string[]): ComingItem[] {
  const { data } = useAppData()
  const now = useNow()
  return comingUp(data, now, held).flatMap((item) => {
    const course = data.courses.find(({ id }) => id === (item.kind === 'exam' ? item.exam : item.assignment).courseId)
    return course ? [describeItem(item, course, now)] : []
  })
}

function describeItem(item: Upcoming, course: Course, now: Date): ComingItem {
  if (item.kind === 'exam') {
    const day = parseLocalDate(item.exam.date)
    const days = calendarDaysBetween(now, day)
    return {
      kind: 'exam',
      id: item.exam.id,
      title: `מבחן ${course.name}`,
      sub: formatDateHeading(day),
      done: false,
      color: course.color,
      urgent: days <= URGENT_DAYS,
      days,
      to: '/exams',
    }
  }
  const { id, title, done } = item.assignment
  const days = calendarDaysBetween(now, dueDate(item.assignment))
  return { kind: 'assignment', id, title, sub: course.name, done, color: course.color, urgent: days <= URGENT_DAYS, days, to: '/tasks' }
}
