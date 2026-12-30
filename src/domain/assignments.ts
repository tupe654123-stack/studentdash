import type { Assignment } from './types'

/** From this many days or fewer, something due is shown as urgent. */
export const URGENT_DAYS = 1

/** The due moment of an assignment. "2026-11-23T23:59:00" (no zone) is read as local time. */
export function dueDate(assignment: Assignment): Date {
  return new Date(assignment.due)
}

/** Open and past its due time. Done assignments are never overdue. */
export function isOverdue(assignment: Assignment, now: Date): boolean {
  return !assignment.done && dueDate(assignment) < now
}

/**
 * Open assignments first by due date (so overdue ones come first), then done
 * ones by due date. Returns a new array and leaves the input untouched.
 */
export function sortAssignments(list: Assignment[]): Assignment[] {
  return [...list].sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due))
}
