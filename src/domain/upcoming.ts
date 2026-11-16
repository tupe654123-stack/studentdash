import { dueDate } from './assignments'
import { upcomingExams } from './exams'
import { atTime, parseLocalDate } from './time'
import type { AppData, Assignment, Exam } from './types'

export type Upcoming =
  | { kind: 'exam'; exam: Exam }
  | { kind: 'assignment'; assignment: Assignment }

/**
 * The single nearest thing to worry about: the earliest upcoming exam or the
 * earliest open, not-yet-overdue assignment. Null when there is nothing.
 */
export function nearestUpcoming(
  data: Pick<AppData, 'exams' | 'assignments'>,
  now: Date,
): Upcoming | null {
  const candidates: Array<{ at: Date; item: Upcoming }> = [
    ...upcomingExams(data.exams, now).map((exam) => ({
      at: atTime(parseLocalDate(exam.date), exam.start ?? '00:00'),
      item: { kind: 'exam', exam } as const,
    })),
    ...data.assignments
      .filter((assignment) => !assignment.done && dueDate(assignment) >= now)
      .map((assignment) => ({
        at: dueDate(assignment),
        item: { kind: 'assignment', assignment } as const,
      })),
  ]

  if (candidates.length === 0) return null
  return candidates.reduce((earliest, next) => (next.at < earliest.at ? next : earliest)).item
}
