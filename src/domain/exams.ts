import { calendarDaysBetween, parseLocalDate, startOfDay } from './time'
import type { Exam } from './types'

/** Sort key: date, then start time. A missing start time sorts first ("00:00"). */
function sortKey(exam: Exam): string {
  return `${exam.date} ${exam.start ?? '00:00'}`
}

/** Exams dated today or later, soonest first. Returns a new array. */
export function upcomingExams(exams: Exam[], now: Date): Exam[] {
  const today = startOfDay(now)
  return exams
    .filter((exam) => parseLocalDate(exam.date) >= today)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
}

/** Exams dated before today, the most recent first. Returns a new array. */
export function pastExams(exams: Exam[], now: Date): Exam[] {
  const today = startOfDay(now)
  return exams
    .filter((exam) => parseLocalDate(exam.date) < today)
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
}

/** Calendar days until the exam: 0 = today, 1 = tomorrow. */
export function examDaysLeft(exam: Exam, now: Date): number {
  return calendarDaysBetween(now, parseLocalDate(exam.date))
}
