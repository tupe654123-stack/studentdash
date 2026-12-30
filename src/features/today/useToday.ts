// Everything the Today screen needs, derived from the stored data and the clock.
// Nothing here is stored: it is recomputed each time `now` or the data changes.
import { useAppData } from '../../data/store'
import { useNow } from '../../hooks/useNow'
import { dueDate, URGENT_DAYS } from '../../domain/assignments'
import { meetingsForDate, nextClass } from '../../domain/schedule'
import { atTime, calendarDaysBetween, minutesUntil, parseLocalDate, startOfDay } from '../../domain/time'
import type { ClassMeeting, Course } from '../../domain/types'
import { nearestUpcoming } from '../../domain/upcoming'
import { formatDateHeading, formatDaysLeft, formatMinutes, weekdayName } from '../../ui/format'

export interface TodayRow {
  meeting: ClassMeeting
  course: Course
}

export interface UpcomingStrip {
  kind: 'exam' | 'assignment'
  /** The id of the exam or the assignment. */
  id: string
  title: string
  courseName: string
  color: string
  /** Due today or tomorrow. */
  urgent: boolean
  /** "בעוד 7 ימים", "מחר", ... */
  daysLabel: string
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
  upcoming: UpcomingStrip | null
}

/** "בעוד 42 דקות" today, "מחר" tomorrow, the weekday within a week, and the full date beyond that. */
function describeWhen(startsAt: Date, now: Date): string {
  const days = calendarDaysBetween(now, startsAt)
  if (days === 0) return `בעוד ${formatMinutes(minutesUntil(startsAt, now))}`
  if (days === 1) return 'מחר'
  // A class weeks away (before the semester starts) must not be described by weekday alone.
  if (days >= 7) return formatDateHeading(startsAt)
  return weekdayName(startsAt)
}

export function useToday(): TodayView {
  const { data } = useAppData()
  const now = useNow()
  const courseById = new Map(data.courses.map((course) => [course.id, course]))

  const classesToday = meetingsForDate(data, now)
  const rows = classesToday
    .filter((meeting) => atTime(startOfDay(now), meeting.end) > now)
    .flatMap((meeting) => {
      const course = courseById.get(meeting.courseId)
      return course ? [{ meeting, course }] : []
    })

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
    upcoming: buildStrip(data, courseById, now),
  }
}

function buildStrip(
  data: Parameters<typeof nearestUpcoming>[0],
  courseById: Map<string, Course>,
  now: Date,
): UpcomingStrip | null {
  const nearest = nearestUpcoming(data, now)
  if (!nearest) return null

  if (nearest.kind === 'exam') {
    const course = courseById.get(nearest.exam.courseId)
    if (!course) return null
    const at = atTime(parseLocalDate(nearest.exam.date), nearest.exam.start ?? '00:00')
    const days = calendarDaysBetween(now, at)
    return {
      kind: 'exam',
      id: nearest.exam.id,
      title: `מבחן ${course.name}`,
      courseName: course.name,
      color: course.color,
      urgent: days <= URGENT_DAYS,
      daysLabel: formatDaysLeft(days),
      to: '/exams',
    }
  }

  const course = courseById.get(nearest.assignment.courseId)
  if (!course) return null
  const days = calendarDaysBetween(now, dueDate(nearest.assignment))
  return {
    kind: 'assignment',
    id: nearest.assignment.id,
    title: nearest.assignment.title,
    courseName: course.name,
    color: course.color,
    urgent: days <= URGENT_DAYS,
    daysLabel: formatDaysLeft(days),
    to: '/tasks',
  }
}
