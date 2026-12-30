// Turns the events of a calendar file into the review rows shown on screen, and the chosen rows into app actions.
import type { Action } from '../../data/reducer'
import { collegeDeadline, findCourse, UNKNOWN_COURSE } from '../../domain/collegeCalendar'
import { guessKind, type IcsEvent } from '../../domain/icsImport'
import { MAX_USER_ITEMS } from '../../domain/limits'
import { startOfDay } from '../../domain/time'
import type { AppData, Assignment, PersonalEvent } from '../../domain/types'

export type RowKind = 'assignment' | 'event'

export interface ReviewRow {
  event: IcsEvent
  selected: boolean
  kind: RowKind
  courseId: string
}

/** The assignment time used when the file gives only a date. */
const DEFAULT_DUE_TIME = '23:59'

/** A stable short code for an id (so the same calendar event always gets the same id). */
function hash(text: string): string {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return (value >>> 0).toString(36)
}

export const assignmentIdFor = (uid: string): string => `a-ics-${hash(uid)}`
export const eventIdFor = (uid: string): string => `p-ics-${hash(uid)}`

/** The course named in the file (Moodle puts it in the categories), or one whose name is in the title, or the first. */
function guessCourse(event: IcsEvent, data: AppData): string {
  const named = data.courses.find((course) => event.categories.includes(course.name) || event.summary.includes(course.name))
  return (named ?? data.courses[0])?.id ?? ''
}

function asDeadlineEvent(event: IcsEvent, title: string, due: string): IcsEvent {
  const { end: _end, ...rest } = event
  return { ...rest, summary: title, date: due.slice(0, 10), start: due.slice(11, 16) }
}

/** One row per event. Events before today are not ticked; assignments need a course, so without courses everything is an event. */
export function buildRows(events: IcsEvent[], data: AppData, now: Date): ReviewRow[] {
  const today = startOfDay(now)
  return events.map((original) => {
    // In the college's own calendar the title is the course, the assignment's name is in the text and the END is the deadline.
    // Without a course in the title it is another kind of calendar file, which keeps its own title and time.
    const college = collegeDeadline(original)
    const deadline = college?.course === UNKNOWN_COURSE ? undefined : college
    const event = deadline ? asDeadlineEvent(original, deadline.title, deadline.due) : original
    const [year, month, day] = event.date.split('-').map(Number)
    const upcoming = new Date(year, month - 1, day) >= today
    const kind: RowKind = data.courses.length === 0 ? 'event' : deadline ? 'assignment' : guessKind(event.summary)
    const courseId = (deadline && findCourse(data.courses, deadline.course)?.id) ?? guessCourse(event, data)
    return { event, selected: upcoming, kind, courseId }
  })
}

export interface ImportPlan {
  actions: Action[]
  added: { assignments: number; events: number }
  updated: number
  /** New items left out because the list is full (see domain/limits.ts). */
  skippedForLimit: number
}

function assignmentFrom(row: ReviewRow): Assignment {
  const { event } = row
  return {
    id: assignmentIdFor(event.uid),
    courseId: row.courseId,
    title: event.summary,
    due: `${event.date}T${event.start ?? DEFAULT_DUE_TIME}:00`,
    done: false,
    source: 'ical',
    ...(event.url && { url: event.url }),
  }
}

function eventFrom(row: ReviewRow): PersonalEvent {
  const { event } = row
  const note = event.description ?? event.location
  return {
    id: eventIdFor(event.uid),
    title: event.summary,
    date: event.date,
    ...(event.start && { start: event.start }),
    ...(event.start && event.end && { end: event.end }),
    ...(note && { note }),
  }
}

/** Adds new items and updates the ones imported before (found by their id), keeping what the user changed, like "done". */
export function planImport(rows: ReviewRow[], data: AppData): ImportPlan {
  const plan: ImportPlan = { actions: [], added: { assignments: 0, events: 0 }, updated: 0, skippedForLimit: 0 }
  // Ids already used by this import, so two events that hash to the same id are never added twice.
  const knownAssignments = new Set(data.assignments.map((existing) => existing.id))
  const knownEvents = new Set(data.personalEvents.map((existing) => existing.id))
  for (const row of rows.filter((candidate) => candidate.selected)) {
    if (row.kind === 'assignment' && row.courseId !== '') {
      const next = assignmentFrom(row)
      if (knownAssignments.has(next.id)) {
        const { id, done: _done, source: _source, ...changes } = next
        plan.actions.push({ type: 'updateAssignment', id, changes: { ...changes, url: next.url } })
        plan.updated += 1
      } else if (data.assignments.length + plan.added.assignments >= MAX_USER_ITEMS) {
        plan.skippedForLimit += 1
      } else {
        plan.actions.push({ type: 'addAssignment', assignment: next })
        knownAssignments.add(next.id)
        plan.added.assignments += 1
      }
    } else {
      const next = eventFrom(row)
      if (knownEvents.has(next.id)) {
        const { id, ...changes } = next
        plan.actions.push({ type: 'updatePersonalEvent', id, changes: { start: undefined, end: undefined, note: undefined, ...changes } })
        plan.updated += 1
      } else if (data.personalEvents.length + plan.added.events >= MAX_USER_ITEMS) {
        plan.skippedForLimit += 1
      } else {
        plan.actions.push({ type: 'addPersonalEvent', event: next })
        knownEvents.add(next.id)
        plan.added.events += 1
      }
    }
  }
  return plan
}
