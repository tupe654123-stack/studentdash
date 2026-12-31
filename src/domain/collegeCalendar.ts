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
  /** The calendar shows that this student already submitted it. */
  submitted?: true
}

const MARKER = /תאריך אחרון להגשת (?:עבודה|מטלה)[^\S\n]*:[^\S\n]*([^\n]+)/
/** Says that an event is a deadline, also when no name can be read from it. */
const DEADLINE = /(?:תאריך|מועד) אחרון להגש|ניתן להגיש את (?:המטלה|העבודה)/
const NAMELESS_TITLE = 'מטלה להגשה'
/** The course of an assignment whose event does not say which course it belongs to. */
export const UNKNOWN_COURSE = 'קורס לא ידוע'
/** What the calendar writes after the name, on the same line: "תרגיל 2.מועד אחרון להגשה עבר", or a mark its own site failed to fill: "תרגיל 2.{{Name}}". */
const STATUS = /[\s.]*(?:ניתן להגיש את המטלה|מועד אחרון להגשה עבר|\{\{).*$/
/** A submitted assignment has a reference number, under a mark the college's site leaves unfilled, and later a grade. Neither number is kept. */
const SUBMITTED = /(?:\{\{ReferenceNumber\}\}|אסמכתא)\s*:\s*\d|הציון\s*:\s*\d/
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
  const submitted = SUBMITTED.test(event.description ?? '') && { submitted: true as const }
  if (!title || plain(title) === '') return { key: `${plain(course)}|?${due}`, course, title: NAMELESS_TITLE, due, nameless: true, ...submitted }
  return { key: keyFor(course, title), course, title, due, ...submitted }
}

/**
 * Every assignment of the calendar. Two of one course with the same name and different deadlines may be two assignments, so both
 * are kept: the later one under the usual key, and the earlier one under a key with its deadline.
 */
export function collegeAssignments(events: readonly IcsEvent[]): CollegeAssignment[] {
  const byKey = new Map<string, CollegeAssignment>()
  const latestFirst = events.flatMap((event) => collegeDeadline(event) ?? []).sort((a, b) => b.due.localeCompare(a.due))
  for (const item of latestFirst) {
    const same = byKey.get(item.key)
    if (!same) byKey.set(item.key, item)
    else if (same.due !== item.due) byKey.set(`${item.key}|${item.due}`, { ...item, key: `${item.key}|${item.due}` })
  }
  return [...byKey.values()].reverse()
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
  /** Not in the app, and not added because the deadline has passed. */
  past: number
  /** Should have been added, but the app could not take them (a full list). */
  missed: number
}

/** A name like "תרגיל 1" is used again. A done assignment from another source with a deadline this far away is another one. */
const SAME_NAME_DAYS = 14
const daysApart = (a: string, b: string): number => Math.abs(Date.parse(`${a.slice(0, 10)}T00:00:00Z`) - Date.parse(`${b.slice(0, 10)}T00:00:00Z`)) / 86_400_000

const idFor = (item: CollegeAssignment): string => `a-cal-${hash(item.key)}`

/**
 * Adds the assignments that are not in the data yet and moves deadlines that changed. `now` is the local "YYYY-MM-DDTHH:mm".
 *   - "done", the reminder and the course the student chose are never touched. What the calendar says about a submission is kept
 *     beside them (`college`), so the screen can show when the two do not agree.
 *   - An assignment that is new here but already past is left out, so connecting does not bring back the whole semester.
 *   - An assignment that is no longer in the calendar stays: a calendar that breaks or shrinks never deletes anything.
 *   - An assignment without a name is matched by course and deadline, so postponing it adds a second one.
 *   - `courseIds` holds the courses already recognised another way, by plain name (see collegeClasses.ts).
 *   - A course the student does not have yet is created, so no assignment is lost. Sample data is replaced.
 */
export function applyCollegeAssignments(data: AppData, found: readonly CollegeAssignment[], now: string, courseIds: ReadonlyMap<string, string> = new Map()): CalendarSyncResult {
  if (data.isSample) {
    const upcoming = found.filter((item) => isAhead(item, now))
    const past = found.length - upcoming.length
    if (upcoming.length === 0) return { data, added: 0, updated: 0, past, missed: 0 }
    return { ...applyCollegeAssignments(emptied(data), upcoming, now), past }
  }

  let working = data
  let added = 0
  let updated = 0
  let past = 0
  let missed = 0
  // An assignment stands for one item of the calendar only.
  const taken = new Set(found.map(idFor))
  for (const item of found) {
    const id = idFor(item)
    const ahead = isAhead(item, now)
    const college = item.submitted ? 'submitted' : undefined
    const knownId = courseIds.get(plain(item.course))
    const course = working.courses.find((candidate) => candidate.id === knownId) ?? findCourse(working.courses, item.course)
    const isSame = (assignment: Assignment): boolean => {
      if (assignment.courseId !== course?.id || taken.has(assignment.id)) return false
      if (item.nameless) return assignment.due === item.due
      return plain(assignment.title) === plain(item.title) && !(assignment.done && ahead && daysApart(assignment.due, item.due) > SAME_NAME_DAYS)
    }
    const existing = working.assignments.find((assignment) => assignment.id === id) ?? working.assignments.find(isSame)
    if (existing) {
      taken.add(existing.id)
      if (existing.due === item.due && existing.college === college) continue
      const { college: _before, ...kept } = existing
      const next: Assignment = { ...kept, due: item.due, ...(college && { college }) }
      working = { ...working, assignments: working.assignments.map((assignment) => (assignment === existing ? next : assignment)) }
      if (existing.due !== item.due) updated += 1
      continue
    }
    if (!ahead) {
      past += 1
      continue
    }
    let courseId = course?.id
    if (working.assignments.length >= MAX_USER_ITEMS) {
      missed += 1
      continue
    }
    if (courseId === undefined) {
      const created = createCourse(working, item.course)
      if (!created) {
        missed += 1
        continue
      }
      working = { ...working, courses: [...working.courses, created] }
      courseId = created.id
    }
    const assignment: Assignment = { id, courseId, title: item.title, due: item.due, done: false, source: 'ical', ...(college && { college }) }
    working = { ...working, assignments: [...working.assignments, assignment] }
    added += 1
  }
  return { data: working, added, updated, past, missed }
}
