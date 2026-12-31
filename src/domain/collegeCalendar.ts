// Finds the assignments inside the college's own calendar file and puts them into the student's data.
// In that calendar an assignment is an event whose title is the course (and the lecturer), whose text says
// "תאריך אחרון להגשת עבודה: <name>", and whose END is the deadline (09:00 is shown as 07:00-09:00).
//
// An assignment is recognised by its course and name, not by the calendar's own id. So the same assignment is never added twice,
// also when it was typed by hand or came from another source, and a postponed deadline updates it instead of adding a copy.
// Pure: no clock, no storage, no network. The phone and the server's background check both use it.
import { nextCourseColor, suggestCourseCode, suggestCourseId } from './courseDefaults'
import type { IcsEvent } from './icsImport'
import { MAX_TEXT_LENGTH, MAX_USER_ITEMS } from './limits'
import { checkCourse } from './timetableRules'
import type { AppData, Assignment, Course } from './types'

export interface CollegeAssignment {
  /** Course and name in a plain form: the same for every reading of the same assignment. Without a name, course and deadline. */
  key: string
  course: string
  title: string
  /** Local time, "YYYY-MM-DDTHH:mm:00". */
  due: string
  /** The calendar gave no readable name: `title` is a general one, and the deadline tells it apart. */
  nameless?: true
}

const MARKER = /תאריך אחרון להגשת (?:עבודה|מטלה)[^\S\n]*:[^\S\n]*([^\n]+)/
/** Says that an event is a deadline, also when no name can be read from it. */
const DEADLINE = /(?:תאריך|מועד) אחרון להגש|ניתן להגיש את (?:המטלה|העבודה)/
const NAMELESS_TITLE = 'מטלה להגשה'
/** The course of an assignment whose event does not say which course it belongs to. */
export const UNKNOWN_COURSE = 'קורס לא ידוע'
/** What the calendar writes after the name, on the same line: "תרגיל 2.מועד אחרון להגשה עבר", or a mark its own site failed to fill: "תרגיל 2.{{Name}}". */
const STATUS = /[\s.]*(?:ניתן להגיש את המטלה|מועד אחרון להגשה עבר|\{\{).*$/
/** A lecturer's title starts the part of the event title that is not the course. */
export const LECTURER = /\s(?:ד["״”'׳]+ר|פרופ["״”'׳]*|פרופסור|מר|גב["״”'׳]*|גברת|עו["״”'׳]+ד|רו["״”'׳]+ח)\s.*$/
const DEFAULT_DUE_TIME = '23:59'

/** Letters and digits only, single spaces, lower case: "חשבון ב'" and "חשבון  ב" are the same name. */
export function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/['"׳״’”]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const keyFor = (course: string, title: string): string => `${plain(course)}|${plain(title)}`

/** The event's title without the lecturer. */
export function courseName(event: IcsEvent): string {
  const beforeMarker = event.summary.split(DEADLINE)[0]!.trim()
  const text = beforeMarker || (event.description ?? '').split('\n').find((line) => line.trim() !== '' && !DEADLINE.test(line)) || ''
  return text.replace(LECTURER, '').replace(/^\d+\s+/, '').replace(/[\s,:-]+$/, '').trim().slice(0, MAX_TEXT_LENGTH)
}

/** The assignment an event of the college calendar stands for, or undefined for a class, an exam or anything else. */
export function collegeDeadline(event: IcsEvent): CollegeAssignment | undefined {
  const named = MARKER.exec(event.summary) ?? MARKER.exec(event.description ?? '')
  if (!named && !DEADLINE.test(event.summary) && !DEADLINE.test(event.description ?? '')) return undefined
  // The course and the deadline matter most, so a missing name never drops an assignment.
  const title = named?.[1]?.replace(STATUS, '').trim().slice(0, MAX_TEXT_LENGTH)
  const course = courseName(event) || UNKNOWN_COURSE
  const due = `${event.endsAt ?? `${event.date}T${event.start ?? DEFAULT_DUE_TIME}`}:00`
  if (!title || plain(title) === '') return { key: `${plain(course)}|?${due}`, course, title: NAMELESS_TITLE, due, nameless: true }
  return { key: keyFor(course, title), course, title, due }
}

/** Every assignment of the calendar, once each. If one appears twice, the later deadline counts. */
export function collegeAssignments(events: readonly IcsEvent[]): CollegeAssignment[] {
  const byKey = new Map<string, CollegeAssignment>()
  for (const event of events) {
    const found = collegeDeadline(event)
    if (!found) continue
    const earlier = byKey.get(found.key)
    if (!earlier || earlier.due < found.due) byKey.set(found.key, found)
  }
  return [...byKey.values()]
}

/** The student's course with this name; otherwise the longest course name that the college's text starts with. */
export function findCourse(courses: readonly Course[], name: string): Course | undefined {
  const wanted = plain(name)
  const exact = courses.find((course) => plain(course.name) === wanted)
  if (exact) return exact
  return courses
    .filter((course) => plain(course.name) !== '' && wanted.startsWith(`${plain(course.name)} `))
    .sort((a, b) => plain(b.name).length - plain(a.name).length)[0]
}

/** "כיתת מחשבים-422 (B) בניין B- קמפוס": the room's number and its building's letter are what the student needs. */
const COLLEGE_ROOM = /-\s*(\d+)\s*\(([A-Z])\)/
const NO_ROOM = /^\s*(?:טרם נקבע|$)/

/** The room of a class or an exam, or undefined while the college has not decided. */
export function roomOf(event: IcsEvent): string | undefined {
  if (NO_ROOM.test(event.location ?? '')) return undefined
  const [, number, building] = COLLEGE_ROOM.exec(event.location ?? '') ?? []
  return number ? `${number} (${building})` : event.location?.replace(/^\s*(?:חדר|כיתה)\s+/, '').trim().slice(0, MAX_TEXT_LENGTH)
}

/** FNV-1a, 32 bits: a short stable id (not security). */
export function hash(text: string): string {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193)
  return (value >>> 0).toString(36)
}

const isAhead = (assignment: CollegeAssignment, now: string): boolean => assignment.due > now

/** The data without the sample, ready for real content. */
export function emptied(data: AppData): AppData {
  return { ...data, isSample: false, courses: [], meetings: [], exams: [], assignments: [], personalEvents: [], exceptions: [], extraClasses: [], breaks: [] }
}

/** A new course with this name, or undefined when the app cannot accept it. */
export function createCourse(data: AppData, name: string): Course | undefined {
  const code = suggestCourseCode(name, data.courses.map((course) => course.code))
  const course: Course = { id: suggestCourseId(code, data.courses.map((existing) => existing.id)), code, name, color: nextCourseColor(data.courses) }
  return checkCourse(data, course).length === 0 ? course : undefined
}

export interface CalendarSyncResult {
  data: AppData
  added: number
  updated: number
}

/**
 * Adds the assignments that are not in the data yet and moves deadlines that changed. `now` is the local "YYYY-MM-DDTHH:mm".
 *   - "done", the reminder and the course the student chose are never touched: they belong to this student only.
 *   - An assignment that is new here but already past is left out, so connecting does not bring back the whole semester.
 *   - An assignment that is no longer in the calendar stays: a calendar that breaks or shrinks never deletes anything.
 *   - An assignment without a name is matched by course and deadline, so postponing it adds a second one.
 *   - `courseIds` holds the courses already recognised another way, by plain name (see collegeClasses.ts).
 *   - A course the student does not have yet is created, so no assignment is lost. Sample data is replaced.
 */
export function applyCollegeAssignments(data: AppData, found: readonly CollegeAssignment[], now: string, courseIds: ReadonlyMap<string, string> = new Map()): CalendarSyncResult {
  const unchanged = { data, added: 0, updated: 0 }
  if (data.isSample) {
    const upcoming = found.filter((item) => isAhead(item, now))
    if (upcoming.length === 0) return unchanged
    return applyCollegeAssignments(emptied(data), upcoming, now)
  }

  let working = data
  let added = 0
  let updated = 0
  for (const item of found) {
    const id = `a-cal-${hash(item.key)}`
    const knownId = courseIds.get(plain(item.course))
    const course = working.courses.find((candidate) => candidate.id === knownId) ?? findCourse(working.courses, item.course)
    const existing =
      working.assignments.find((assignment) => assignment.id === id) ??
      working.assignments.find(
        (assignment) => assignment.courseId === course?.id && (item.nameless ? assignment.due === item.due : plain(assignment.title) === plain(item.title)),
      )
    if (existing) {
      if (existing.due === item.due) continue
      working = { ...working, assignments: working.assignments.map((assignment) => (assignment === existing ? { ...assignment, due: item.due } : assignment)) }
      updated += 1
      continue
    }
    if (!isAhead(item, now) || working.assignments.length >= MAX_USER_ITEMS) continue
    let courseId = course?.id
    if (courseId === undefined) {
      const created = createCourse(working, item.course)
      if (!created) continue
      working = { ...working, courses: [...working.courses, created] }
      courseId = created.id
    }
    const assignment: Assignment = { id, courseId, title: item.title, due: item.due, done: false, source: 'ical' }
    working = { ...working, assignments: [...working.assignments, assignment] }
    added += 1
  }
  return working === data ? unchanged : { data: working, added, updated }
}
