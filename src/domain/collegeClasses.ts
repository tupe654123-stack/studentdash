// Finds the classes inside the college's own calendar file and puts their dates into the student's data.
// The file lists every class on its own date. A class is recognised by repeating: the same title on the same weekday and hour
// on two dates or more. Once a course has such classes, its single ones (a makeup class) count too. The college also writes
// "סוג מפגש" (kind of meeting) on every class: in a file that has it, only those events are classes.
//
// The dates are kept in their own list (AppData.calendarClasses), next to the weekly timetable and never inside it, so nothing the
// student entered is changed. domain/schedule.ts decides which of the two is shown on a date.
// Pure: no clock, no storage, no network.
import { applyCollegeAssignments, collegeAssignments, collegeDeadline, courseName, courseOfEarlier, createCourse, emptied, findCourse, LECTURER, plain, roomOf, UNKNOWN_COURSE, type CollegeAssignment } from './collegeCalendar'
import { applyCollegeExams, collegeExam, type CollegeExam } from './collegeExams'
import type { IcsEvent } from './icsImport'
import { MAX_LIST_ITEMS } from './limits'
import { mergeTerms, termOfDate, termsOfDates } from './terms'
import type { AppData, CalendarClass, Course, Semester } from './types'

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
  exams: CollegeExam[]
}

const CLASS_MARK = /סוג מפגש/
const CANCELLED = /\((?:בוטל|מבוטל|לא מתקיים)\)/
const EXAM = /(?<!\p{L})(?:ב?בחינה|ב?מבחן|בחינת|מועד [אבג])(?!\p{L})/u
/** Longer than this is not one class (a holiday written from morning to night). */
const MAX_CLASS_HOURS = 8
/** Classes this many days back are kept, so today is always inside the dates the calendar covers. */
const DAYS_BACK = 14

const hours = (time: string): number => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60
const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay()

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
  const classes = toClasses(classEvents(events))
  const names = calendarCourses(events, classes)
  return { assignments: collegeAssignments(events), classes, exams: events.flatMap((event) => collegeExam(event, names) ?? []) }
}

/** The courses a calendar names in its classes and assignments. */
export function calendarCourses(events: readonly IcsEvent[], classes: readonly CollegeClass[]): Set<string> {
  const names = [...classes, ...collegeAssignments(events)].map((item) => item.course)
  return new Set(names.filter((name) => name !== UNKNOWN_COURSE))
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

/** The first and last class of the semester of the next class. The file holds the whole year. */
function datesOfFirstSemester(classes: readonly CollegeClass[], today: string): Semester {
  const term = termOfDate(classes.find((item) => item.date >= today)!.date)
  const dates = classes.map((item) => item.date).filter((date) => termOfDate(date) === term)
  return { start: dates[0]!, end: dates.at(-1)! }
}

/** Saves for each course the semesters in which this reading has classes of it, also the past ones. */
function withTerms(data: AppData, classes: readonly CollegeClass[], courseIds: ReadonlyMap<string, string>): AppData {
  if (classes.length === 0) return data
  const dates = new Map<string, string[]>()
  for (const item of classes) {
    const id = courseIds.get(plain(item.course)) ?? findCourse(data.courses, item.course)?.id
    if (id !== undefined) dates.set(id, [...(dates.get(id) ?? []), item.date])
  }
  const firstTerm = classes.map((item) => termOfDate(item.date)).sort()[0]!
  let changed = false
  const courses = data.courses.map((course) => {
    const own = dates.get(course.id)
    if (!own) return course
    const terms = mergeTerms(course.terms, termsOfDates(own), firstTerm)
    if (terms.join() === course.terms?.join()) return course
    changed = true
    return { ...course, terms }
  })
  return changed ? { ...data, courses } : data
}

export interface CollegeSyncResult {
  data: AppData
  /** Assignments. */
  added: number
  updated: number
  /** See CalendarSyncResult. */
  past: number
  missed: number
  /** Classes from today on that the app now knows from the calendar. */
  classes: number
  /** Exams added or changed. */
  exams: number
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
    if (data.isSample) working = { ...emptied(data), semester: datesOfFirstSemester(classes, today) }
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
    working = withTerms(working, found.classes, courseIds)
  }
  // All the classes of the calendar, also the past ones: an exam or a project comes after the classes of its course have ended.
  const knownCourse = (current: AppData, name: string): string | undefined =>
    current.courses.find((course) => course.id === courseIds.get(plain(name)))?.id ??
    findCourse(current.courses, name)?.id ??
    courseOfEarlier(current, found.assignments.filter((item) => plain(item.course) === plain(name))) ??
    courseAtSameHours(current, found.classes.filter((item) => plain(item.course) === plain(name)))
  for (const { course } of found.assignments) {
    const id = courseIds.has(plain(course)) ? undefined : knownCourse(working, course)
    if (id !== undefined) courseIds.set(plain(course), id)
  }
  const result = applyCollegeAssignments(working, found.assignments, now, courseIds)
  const { data: withExams, exams } = applyCollegeExams(result.data, found.exams, today, knownCourse)
  return { ...result, data: withExams, exams, classes: classes.filter((item) => item.date >= today).length }
}
