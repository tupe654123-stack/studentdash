// Turns the events of a calendar file into the review rows shown on screen, and the chosen rows into app actions.
import type { Action } from '../../data/reducer'
import { collegeDeadline, UNKNOWN_COURSE, type CollegeAssignment } from '../../domain/collegeCalendar'
import { collegeExam, examTitle, type CollegeExam } from '../../domain/collegeExams'
import { guessKind, type IcsEvent } from '../../domain/icsImport'
import { MAX_USER_ITEMS } from '../../domain/limits'
import { applyCollegeCalendar, calendarCourses, classEvents, toClasses, type CollegeClass, type CollegeSyncResult } from '../../domain/collegeClasses'
import { startOfDay } from '../../domain/time'
import type { AppData, Assignment, PersonalEvent } from '../../domain/types'

export type RowKind = 'assignment' | 'event'

export interface ReviewRow {
  event: IcsEvent
  /** Before today: not ticked, and listed last. */
  past: boolean
  selected: boolean
  kind: RowKind
  courseId: string
  /** Set for an assignment of the college calendar: it brings its own course, so there is nothing to choose. */
  college?: CollegeAssignment
  /** Set for an exam of the college calendar whose course was recognised. */
  exam?: CollegeExam & { course: string }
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

/** Takes the classes out of the file, so they are offered as one line and not as a row for every date. */
export function splitClasses(events: IcsEvent[], data: AppData): { classes: CollegeClass[]; others: IcsEvent[] } {
  const found = classEvents(events, data.isSample ? [] : data.courses)
  return { classes: toClasses(found), others: events.filter((event) => !found.has(event)) }
}

/** The groups of the review list, in the order they are shown. `index` is the row's place in `rows`. Empty groups are left out. */
export function groupRows(rows: readonly ReviewRow[], search: string): { title: string; rows: { row: ReviewRow; index: number }[] }[] {
  const wanted = search.trim().toLowerCase()
  const shown = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => wanted === '' || `${row.event.summary} ${row.college?.course ?? row.exam?.course ?? ''} ${row.event.description ?? ''} ${row.event.date}`.toLowerCase().includes(wanted))
    .sort((a, b) => `${a.row.event.date}${a.row.event.start ?? ''}`.localeCompare(`${b.row.event.date}${b.row.event.start ?? ''}`))
  return [
    { title: 'מטלות', rows: shown.filter(({ row }) => !row.past && row.kind === 'assignment') },
    { title: 'מבחנים', rows: shown.filter(({ row }) => !row.past && row.exam) },
    { title: 'אירועים', rows: shown.filter(({ row }) => !row.past && row.kind === 'event' && !row.exam) },
    { title: 'כבר עברו', rows: shown.filter(({ row }) => row.past) },
  ].filter((group) => group.rows.length > 0)
}

function asDeadlineEvent(event: IcsEvent, title: string, due: string): IcsEvent {
  const { end: _end, ...rest } = event
  return { ...rest, summary: title, date: due.slice(0, 10), start: due.slice(11, 16) }
}

/** One row per event. Events before today are not ticked; assignments need a course, so without courses everything is an event. */
export function buildRows(events: IcsEvent[], data: AppData, now: Date, classes: readonly CollegeClass[] = []): ReviewRow[] {
  const names = calendarCourses(events, classes)
  if (!data.isSample) data.courses.forEach((course) => names.add(course.name))
  const today = startOfDay(now)
  return events.map((original) => {
    // In the college's own calendar the title is the course, the assignment's name is in the text and the END is the deadline.
    // Without a course in the title it is another kind of calendar file, which keeps its own title and time.
    const college = collegeDeadline(original)
    const deadline = college?.course === UNKNOWN_COURSE ? undefined : college
    const event = deadline ? asDeadlineEvent(original, deadline.title, deadline.due) : original
    const [year, month, day] = event.date.split('-').map(Number)
    const upcoming = new Date(year, month - 1, day) >= today
    if (deadline) return { event, past: !upcoming, selected: upcoming, kind: 'assignment', courseId: '', college: deadline }
    const exam = collegeExam(original, names)
    if (exam?.course !== undefined) {
      const { course } = exam
      return { event: { ...original, summary: examTitle(exam) }, past: !upcoming, selected: upcoming, kind: 'event', courseId: '', exam: { ...exam, course } }
    }
    const kind: RowKind = data.courses.length > 0 ? guessKind(event.summary) : 'event'
    return { event, past: !upcoming, selected: upcoming, kind, courseId: guessCourse(event, data) }
  })
}

/**
 * What the college part of the list (classes, assignments and exams) does to the data, and the plan for the other rows on top of it.
 * The college part goes first: it may replace the sample data, and with it the courses the other rows point to.
 */
export function planCollegeImport(rows: ReviewRow[], classes: CollegeClass[], data: AppData, now: string): { college: CollegeSyncResult; action?: Action; plan: ImportPlan } {
  const assignments = rows.flatMap((row) => (row.selected && row.college ? [row.college] : []))
  const exams = rows.flatMap((row) => (row.selected && row.exam ? [row.exam] : []))
  const found = { assignments, classes, exams }
  const college = applyCollegeCalendar(data, found, now)
  const known = new Set(college.data.courses.map((course) => course.id))
  const others = rows.filter((row) => !row.college && !row.exam).map((row) => (known.has(row.courseId) ? row : { ...row, courseId: '' }))
  return { college, ...(assignments.length + classes.length + exams.length > 0 && { action: { type: 'syncCalendar', found, now } }), plan: planImport(others, college.data) }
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
