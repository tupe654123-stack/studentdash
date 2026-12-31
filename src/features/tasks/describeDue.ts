import { dueDate, isOverdue, URGENT_DAYS } from '../../domain/assignments'
import { calendarDaysBetween } from '../../domain/time'
import type { Assignment } from '../../domain/types'
import { formatDaysLeft } from '../../ui/format'

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

/** What to show under the title: "הוגש", "באיחור" or "מחר, 23:59". */
export function describeDue(assignment: Assignment, now: Date): { label: string; time?: string; urgent: boolean } {
  if (assignment.done) return { label: 'הוגש', urgent: false }
  if (isOverdue(assignment, now)) return { label: 'באיחור', urgent: true }
  const due = dueDate(assignment)
  const days = calendarDaysBetween(now, due)
  return {
    label: formatDaysLeft(days),
    time: `${twoDigits(due.getHours())}:${twoDigits(due.getMinutes())}`,
    urgent: days <= URGENT_DAYS,
  }
}
