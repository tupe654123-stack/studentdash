import { dueDate } from './assignments'
import { upcomingExams } from './exams'
import { atTime, parseLocalDate } from './time'
import type { AppData, Assignment, Exam } from './types'

export type Upcoming =
  | { kind: 'exam'; exam: Exam }
  | { kind: 'assignment'; assignment: Assignment }

/** How many things the home screen looks ahead to. */
const MAX_COMING = 3

/**
 * The nearest things to prepare for, soonest first: upcoming exams and open assignments that are not overdue.
 * The nearest exam always has a place, so a pile of assignments cannot push it out of sight.
 * An assignment in `held` keeps its place although it is done (it was marked a moment ago).
 */
export function comingUp(data: Pick<AppData, 'exams' | 'assignments'>, now: Date, held: readonly string[] = []): Upcoming[] {
  const all: Array<{ at: Date; item: Upcoming }> = [
    ...upcomingExams(data.exams, now).map((exam) => ({
      at: atTime(parseLocalDate(exam.date), exam.start ?? '00:00'),
      item: { kind: 'exam', exam } as const,
    })),
    ...data.assignments
      .filter((assignment) => (!assignment.done || held.includes(assignment.id)) && dueDate(assignment) >= now)
      .map((assignment) => ({
        at: dueDate(assignment),
        item: { kind: 'assignment', assignment } as const,
      })),
  ]
  const items = all.sort((a, b) => a.at.getTime() - b.at.getTime()).map(({ item }) => item)
  const nearest = items.slice(0, MAX_COMING)
  const exam = items.find((item) => item.kind === 'exam')
  return exam && !nearest.includes(exam) ? [...nearest.slice(0, -1), exam] : nearest
}
