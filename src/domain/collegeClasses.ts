// Finds the classes inside the college's own calendar file and puts their dates into the student's data.
// The file lists every class on its own date. A class is recognised by repeating: the same title on the same weekday and hour
// on two dates or more. Once a course has such classes, its single ones (a makeup class) count too. The college also writes
// "סוג מפגש" (kind of meeting) on every class: in a file that has it, only those events are classes.
//
// The dates are kept in their own list (AppData.calendarClasses), next to the weekly timetable and never inside it, so nothing the
// student entered is changed. domain/schedule.ts decides which of the two is shown on a date.
// Pure: no clock, no storage, no network.
import { applyCollegeAssignments, collegeAssignments, collegeDeadline, courseName, createCourse, emptied, findCourse, LECTURER, plain, type CollegeAssignment } from './collegeCalendar'
import type { IcsEvent } from './icsImport'
import { MAX_LIST_ITEMS, MAX_TEXT_LENGTH } from './limits'
import type { AppData, CalendarClass, Course } from './types'

export interface CollegeClass {
  course: string
  /** "YYYY-MM-DD" */
  date: string
  start: string
  end: string
  room?: string
}

/** Everything the app takes from one reading of the college calendar. */
export interface CollegeCalendar {
  assignments: CollegeAssignment[]
  classes: CollegeClass[]
}

const CLASS_MARK = /סוג מפגש/
const CANCELLED = /\((?:בוטל|מבוטל|לא מתקיים)\)/
/** "כיתת מחשבים-422 (B) בניין B- קמפוס": the room's number and its building's letter are what the student needs. */
const COLLEGE_ROOM = /-\s*(\d+)\s*\(([A-Z])\)/
const EXAM = /(?<!\p{L})(?:ב?בחינה|ב?מבחן|בחינת|מועד [אבג])(?!\p{L})/u
/** Longer than this is not one class (a holiday written from morning to night). */
const MAX_CLASS_HOURS = 8
/** Classes this many days back are kept, so today is always inside the dates the calendar covers. */
const DAYS_BACK = 14

const hours = (time: string): number => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60
const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay()

function roomOf(event: IcsEvent): string | undefined {
  const [, number, building] = COLLEGE_ROOM.exec(event.location ?? '') ?? []
  return number ? `${number} (${building})` : event.location?.replace(/^\s*(?:חדר|כיתה)\s+/, '').trim().slice(0, MAX_TEXT_LENGTH)
}

function mayBeClass(event: IcsEvent): boolean {
  if (event.start === undefined || event.end === undefined || event.repeats) return false
  const length = hours(event.end) - hours(event.start)
  return length > 0 && length <= MAX_CLASS_HOURS && !CANCELLED.test(event.description ?? '') && !EXAM.test(event.summary) && !EXAM.test(event.description ?? '') && collegeDeadline(event) === undefined
}

/**
 * The events that are classes. A calendar that is not certainly the college's also holds a weekly gym hour, so there pass
 * `courses`: only a title with a lecturer, or one of these courses, counts.
 */
export function classEvents(events: readonly IcsEvent[], courses?: readonly Course[]): Set<IcsEvent> {
  const marked = events.some((event) => CLASS_MARK.test(event.description ?? ''))
  const candidates = events
    .filter((event) => mayBeClass(event) && (!marked || CLASS_MARK.test(event.description ?? '')) && (courses === undefined || LECTURER.test(event.summary) || findCourse(courses, courseName(event)) !== undefined))
    .map((event) => ({ event, course: plain(courseName(event)) }))
    .filter(({ course }) => course !== '')
  const datesBySlot = new Map<string, Set<string>>()
  for (const { event, course } of candidates) {
    const slot = `${course}|${weekdayOf(event.date)}|${event.start}`
    datesBySlot.set(slot, (datesBySlot.get(slot) ?? new Set()).add(event.date))
  }
  const taught = new Set([...datesBySlot].filter(([, dates]) => dates.size > 1).map(([slot]) => slot.split('|')[0]!))
  return new Set(candidates.filter(({ course }) => taught.has(course)).map(({ event }) => event))
}

/** The given class events as classes, each date and hour once. */
export function toClasses(events: Iterable<IcsEvent>): CollegeClass[] {
  const found = new Map<string, CollegeClass>()
  for (const event of events) {
    const course = courseName(event)
    const room = roomOf(event)
    found.set(`${plain(course)}|${event.date}|${event.start}`, { course, date: event.date, start: event.start!, end: event.end!, ...(room && { room }) })
  }
  return [...found.values()]
}

export function readCollegeCalendar(events: readonly IcsEvent[]): CollegeCalendar {
  return { assignments: collegeAssignments(events), classes: toClasses(classEvents(events)) }
}

/** The student may call a course by another name. It is still the same one if its weekly classes are at the same hours most of the time. */
function courseAtSameHours(data: AppData, classes: readonly CollegeClass[]): string | undefined {
  const votes = new Map<string, number>()
  for (const item of classes) {
    if (item.date < data.semester.start || item.date > data.semester.end) continue // another semester's timetable proves nothing
    const meeting = data.meetings.find((candidate) => candidate.weekday === weekdayOf(item.date) && candidate.start < item.end && item.start < candidate.end)
    if (meeting) votes.set(meeting.courseId, (votes.get(meeting.courseId) ?? 0) + 1)
  }
  const [best] = [...votes].sort((a, b) => b[1] - a[1])
  return best && best[1] > 1 && best[1] * 2 > classes.length ? best[0] : undefined
}

function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

export interface CollegeSyncResult {
  data: AppData
  /** Assignments. */
  added: number
  updated: number
  /** Classes from today on that the app now knows from the calendar. */
  classes: number
}

/**
 * Puts one reading of the calendar into the data. `now` is the local "YYYY-MM-DDTHH:mm".
 * The calendar's classes replace the ones of the previous reading, so a moved or cancelled class is right. A reading without any
 * class changes no class: a calendar that breaks never empties the timetable.
 */
export function applyCollegeCalendar(data: AppData, found: CollegeCalendar, now: string): CollegeSyncResult {
  const today = now.slice(0, 10)
  const classes = found.classes
    .filter((item) => item.date >= daysBefore(today, DAYS_BACK))
    .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))
    .slice(0, MAX_LIST_ITEMS)
  const courseIds = new Map<string, string>()
  let working = data
  if (classes.some((item) => item.date >= today)) {
    if (data.isSample) working = { ...emptied(data), semester: { start: classes[0]!.date, end: classes.at(-1)!.date } }
    for (const item of classes) {
      const name = plain(item.course)
      if (courseIds.has(name)) continue
      let id = findCourse(working.courses, item.course)?.id ?? courseAtSameHours(working, classes.filter((other) => plain(other.course) === name))
      if (id === undefined) {
        const created = createCourse(working, item.course)
        if (!created) continue
        working = { ...working, courses: [...working.courses, created] }
        id = created.id
      }
      courseIds.set(name, id)
    }
    const next = classes.flatMap(({ course, ...rest }): CalendarClass[] => {
      const courseId = courseIds.get(plain(course))
      return courseId === undefined ? [] : [{ courseId, ...rest }]
    })
    if (JSON.stringify(next) !== JSON.stringify(working.calendarClasses ?? [])) working = { ...working, calendarClasses: next }
  }
  const result = applyCollegeAssignments(working, found.assignments, now, courseIds)
  return { ...result, classes: classes.filter((item) => item.date >= today).length }
}
