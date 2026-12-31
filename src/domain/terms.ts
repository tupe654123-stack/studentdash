// Which semester everything belongs to, so each one can be shown by itself. Nobody has to tag anything: a course belongs to the
// semester in which it has classes, and an exam or an assignment belongs to its course's semester, not to its own date (a second
// sitting of semester A is held after semester B has begun). Pure: `today` is always passed in.
import type { AppData, Assignment, Course, Exam, Semester } from './types'

export const TERM_PARTS = ['a', 'b', 'summer'] as const
export type TermPart = (typeof TERM_PARTS)[number]
export const TERM_LABELS: Readonly<Record<TermPart, string>> = { a: 'סמסטר א׳', b: 'סמסטר ב׳', summer: 'סמסטר קיץ' }

/** The year in which the academic year ends, and the semester: "2027-a", "2027-b", "2027-summer". Sorts by time as plain text. */
export type TermId = string

export const TERM_ID = new RegExp(`^\\d{4}-(${TERM_PARTS.join('|')})$`)

/** The first day ("MM-DD") whose classes belong to each semester. Set in the middle of the breaks between semesters. */
const FIRST_DAY: Readonly<Record<TermPart, string>> = { b: '02-15', summer: '07-15', a: '09-16' }
/** The day on which a semester becomes the current one, unless its classes start earlier. */
const USUAL_START: Readonly<Record<TermPart, string>> = { a: '10-01', b: '03-01', summer: '07-15' }
/** A semester with a smaller part of the course's classes than this is a single makeup class, not a second semester. */
const REAL_PART = 0.25
/** Exams and last assignments come after the classes, by about this many days. */
const EXAM_LAG = 60
const ASSIGNMENT_LAG = 14

const daysBefore = (iso: string, days: number): string => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

/** The semester of a class held on this date ("YYYY-MM-DD"). */
export function termOfDate(iso: string): TermId {
  const year = Number(iso.slice(0, 4))
  const day = iso.slice(5, 10)
  if (day >= FIRST_DAY.a) return `${year + 1}-a`
  if (day >= FIRST_DAY.summer) return `${year}-summer`
  return day >= FIRST_DAY.b ? `${year}-b` : `${year}-a`
}

/** The semesters of a course with classes on these dates: one, or more for a course of the whole year. */
export function termsOfDates(dates: readonly string[]): TermId[] {
  const counts = new Map<TermId, number>()
  for (const date of dates) counts.set(termOfDate(date), (counts.get(termOfDate(date)) ?? 0) + 1)
  return [...counts].filter(([, count]) => count >= dates.length * REAL_PART).map(([term]) => term).sort()
}

/** The semesters inside the dates of the weekly timetable: one, or more when it covers the whole year. */
export function termsOfSemester(semester: Semester): TermId[] {
  const found = new Set([termOfDate(semester.start)])
  // The last days may already be exams, so they do not count as another semester.
  const last = daysBefore(semester.end, ASSIGNMENT_LAG)
  for (let date = semester.start; date <= last; date = daysBefore(date, -7)) found.add(termOfDate(date))
  return [...found].sort()
}

/** The semesters of a course. What the college calendar said comes first; a course typed by hand is placed by what it has. */
export function termsOfCourse(data: AppData, course: Course): TermId[] {
  if (course.terms?.length) return course.terms
  const classes = (data.calendarClasses ?? []).filter((item) => item.courseId === course.id)
  if (classes.length > 0) return termsOfDates(classes.map((item) => item.date))
  if (!data.meetings.some((meeting) => meeting.courseId === course.id)) {
    const dates = [
      ...data.exams.filter((exam) => exam.courseId === course.id).map((exam) => daysBefore(exam.date, EXAM_LAG)),
      ...data.assignments.filter((assignment) => assignment.courseId === course.id).map((assignment) => daysBefore(assignment.due, ASSIGNMENT_LAG)),
    ].sort()
    if (dates.length > 0) return [termOfDate(dates[0]!)]
  }
  return termsOfSemester(data.semester)
}

/** Whether the weekly classes of a course are part of the semester whose dates are set. */
export function isTaughtIn(semester: Semester, course: Course | undefined): boolean {
  return !course?.terms?.length || termsOfSemester(semester).some((term) => course.terms!.includes(term))
}

/**
 * What a new reading of the calendar changes in the course's saved semesters. They are saved because old classes leave the
 * calendar. `firstTerm` is the first semester the reading covers: what was known about earlier ones stays.
 */
export function mergeTerms(known: readonly TermId[] | undefined, found: readonly TermId[], firstTerm: TermId): TermId[] {
  return [...new Set([...(known ?? []).filter((term) => term < firstTerm), ...found])].sort()
}

/** The semester we are in: from its first class until the first class of the next one, so also during its exams. */
function currentTerm(data: AppData, terms: readonly TermId[], today: string): TermId {
  const dates = [data.semester.start, ...(data.calendarClasses ?? []).map((item) => item.date)]
  const started = terms.filter((term) => {
    const [year, part] = [Number(term.slice(0, 4)), term.slice(5) as TermPart]
    const usual = `${part === 'a' ? year - 1 : year}-${USUAL_START[part]}`
    return usual <= today || dates.some((date) => date <= today && termOfDate(date) === term)
  })
  return started.at(-1) ?? terms[0]!
}

export interface TermView {
  /** Every semester that has a course, by time. */
  terms: TermId[]
  current: TermId
  /** The one on screen. */
  shown: TermId
  label: (term: TermId) => string
  /** The courses of the semester on screen. */
  courses: Course[]
  coursesOf: (term: TermId) => Course[]
  termOfExam: (exam: Exam) => TermId
  termOfAssignment: (assignment: Assignment) => TermId
  /** An exam of the semester on screen. The current one also keeps what is still ahead from earlier semesters. */
  showsExam: (exam: Exam) => boolean
}

/** The data split into semesters. `wanted` is the semester the student asked to see; without a real one it is the current one. */
export function termView(data: AppData, today: string, wanted?: string | null): TermView {
  const byCourse = new Map(data.courses.map((course) => [course.id, termsOfCourse(data, course)]))
  const found = [...new Set([...byCourse.values()].flat())].sort()
  const terms = found.length > 0 ? found : termsOfSemester(data.semester)
  const current = currentTerm(data, terms, today)
  const shown = terms.find((term) => term === wanted) ?? current

  /** A course of the whole year has exams and assignments in each part: there the date decides. */
  const termOf = (courseId: string, date: string, lag: number): TermId => {
    const own = byCourse.get(courseId) ?? [current]
    const byDate = termOfDate(daysBefore(date, lag))
    return own.filter((term) => term <= byDate).at(-1) ?? own[0]!
  }
  const termOfExam = (exam: Exam): TermId => termOf(exam.courseId, exam.date, EXAM_LAG)
  const coursesOf = (term: TermId): Course[] => data.courses.filter((course) => byCourse.get(course.id)!.includes(term))
  return {
    terms,
    current,
    shown,
    label: (term) => {
      const part = term.slice(5) as TermPart
      const repeats = terms.some((other) => other !== term && other.endsWith(`-${part}`))
      return repeats ? `${TERM_LABELS[part]} ${term.slice(0, 4)}` : TERM_LABELS[part]
    },
    courses: coursesOf(shown),
    coursesOf,
    termOfExam,
    termOfAssignment: (assignment) => termOf(assignment.courseId, assignment.due, ASSIGNMENT_LAG),
    showsExam: (exam) => {
      const term = termOfExam(exam)
      return term === shown || (shown === current && term < current && exam.date >= today)
    },
  }
}
