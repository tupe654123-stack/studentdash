import type { Assignment } from '../../domain/types'

/**
 * A line for an open row that the college calendar shows as submitted. The other way round is not said: the calendar keeps writing
 * "can be submitted" also after a submission, so it proves nothing about an assignment that is marked here.
 */
export function collegeNote(assignment: Assignment): string | undefined {
  return !assignment.done && assignment.college === 'submitted' ? 'לפי יומן המכללה כבר הוגשה' : undefined
}
